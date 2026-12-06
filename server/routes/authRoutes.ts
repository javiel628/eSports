import crypto from 'node:crypto';
import { Router } from 'express';
import { CONFIG } from '../config.ts';
import { getDb, withTransaction } from '../db/connection.ts';
import { extractBearerToken, requireAuth, requirePlayer, type AuthedRequest } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { createNotification } from '../services/notificationService.ts';
import { saveBase64ImageUpload } from '../services/uploadService.ts';
import { sendWhatsappBotText } from '../services/whatsappBotService.ts';
import {
  checkRateLimit,
  clearRateLimit,
  generateOtpCode,
  generateSessionToken,
  hashPassword,
  hashToken,
  isValidWhatsappNumber,
  normalizeWhatsappNumber,
  sanitizeText,
  verifyPassword,
  whatsappDigits,
  whatsappNumberVariants,
} from '../utils/crypto.ts';

export const authRouter = Router();

function normalizeAdminId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/^\+/, '');
}

function isReservedAdminIdentifier(raw: unknown): boolean {
  const normalized = normalizeAdminId(raw);
  return normalized === CONFIG.ADMIN_IDENTIFIER;
}

function verifyTotp(secretHex: string, code: string): boolean {
  if (!secretHex || !/^\d{6}$/.test(code)) return false;
  const counter = Math.floor(Date.now() / 30000);
  for (const offset of [-1, 0, 1]) {
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter + offset));
    const hmac = crypto.createHmac('sha1', Buffer.from(secretHex, 'hex')).update(buf).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const bin =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const otp = String(bin % 1000000).padStart(6, '0');
    if (crypto.timingSafeEqual(Buffer.from(otp), Buffer.from(code))) {
      return true;
    }
  }
  return false;
}

async function dispatchWhatsappOtp(
  toNumber: string,
  code: string,
  purpose: 'verification' | 'recovery' = 'verification'
): Promise<{ provider: string; delivered: boolean; reason?: string }> {
  const label = purpose === 'recovery' ? 'Password Recovery' : 'Verification';
  const body = `NEXTGEN ESPORTS ${label} Code: ${code}\n\nValid for 15 minutes. Do not share this code with anyone.`;

  const botResult = await sendWhatsappBotText(toNumber, body);
  if (botResult.sent) {
    return { provider: 'whatsapp_bot', delivered: true };
  }

  let cloudReason = '';
  if (CONFIG.WHATSAPP_API_TOKEN && CONFIG.WHATSAPP_PHONE_NUMBER_ID) {
    try {
      const endpoint = `https://graph.facebook.com/v20.0/${encodeURIComponent(CONFIG.WHATSAPP_PHONE_NUMBER_ID)}/messages`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${CONFIG.WHATSAPP_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toNumber.replace(/^\+/, ''),
          type: 'text',
          text: { body },
        }),
      });
      if (resp.ok) {
        return { provider: 'whatsapp_cloud', delivered: true };
      }
      cloudReason = `WhatsApp Cloud API returned HTTP ${resp.status}`;
    } catch (err: any) {
      cloudReason = err?.message || 'WhatsApp Cloud API request failed';
    }
  }
  return {
    provider: 'admin_manual',
    delivered: false,
    reason: botResult.reason || cloudReason || 'WhatsApp bot is not currently connected.',
  };
}

// Player Registration (strictly NO email, NO gaming ID, NO platform field)
authRouter.post('/auth/register', async (req, res) => {
  const rl = checkRateLimit(`register:${req.ip}`, 12, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many registration attempts. Try again in ${rl.retryAfterSec}s.` });
    return;
  }

  const whatsappUsername = sanitizeText(req.body?.whatsappUsername, 50);
  const whatsappNumber = normalizeWhatsappNumber(req.body?.whatsappNumber);
  const gamingUsername = sanitizeText(req.body?.gamingUsername, 40);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  const country = sanitizeText(req.body?.country, 60);
  const favouriteClub = sanitizeText(req.body?.favouriteClub, 80);
  const acceptRules = req.body?.acceptRules === true;
  const avatarDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl : '';

  if (!whatsappUsername || whatsappUsername.length < 2) {
    res.status(400).json({ error: 'WhatsApp username is required (at least 2 characters).' });
    return;
  }
  if (!isValidWhatsappNumber(whatsappNumber)) {
    res.status(400).json({ error: 'Please enter a valid international WhatsApp number (e.g. +254712345678).' });
    return;
  }
  if (!gamingUsername || !/^[a-zA-Z0-9_.-]{3,30}$/.test(gamingUsername)) {
    res.status(400).json({ error: 'Gaming username must be 3-30 characters (letters, numbers, _, ., -).' });
    return;
  }
  if (isReservedAdminIdentifier(whatsappNumber) || isReservedAdminIdentifier(gamingUsername)) {
    res.status(403).json({
      error: 'Account 254112167030 is reserved strictly for the platform administrator. Use the Administrator Portal to sign in.',
    });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Password and confirmation password do not match.' });
    return;
  }
  if (!country) {
    res.status(400).json({ error: 'Country is required.' });
    return;
  }
  if (!favouriteClub) {
    res.status(400).json({ error: 'Favourite football club is required.' });
    return;
  }
  if (!acceptRules) {
    res.status(400).json({ error: 'You must accept the official NEXTGEN ESPORTS tournament rules and terms.' });
    return;
  }

  let avatarUrl = '';
  if (avatarDataUrl) {
    try {
      avatarUrl = saveBase64ImageUpload(avatarDataUrl, 'avatar');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid profile picture upload.' });
      return;
    }
  }

  const db = getDb();
  const existingGamer = db
    .prepare('SELECT id FROM player_profiles WHERE LOWER(gaming_username) = LOWER(?)')
    .get(gamingUsername);
  if (existingGamer) {
    res.status(409).json({ error: 'That gaming username is already registered.' });
    return;
  }

  const phoneVariants = whatsappNumberVariants(whatsappNumber);
  const phonePlaceholders = phoneVariants.length ? phoneVariants.map(() => '?').join(', ') : '?';
  const existingWa = db
    .prepare(`SELECT id FROM player_profiles WHERE LTRIM(whatsapp_number, '+') IN (${phonePlaceholders})`)
    .get(...(phoneVariants.length ? phoneVariants : ['__none__']));
  if (existingWa) {
    res.status(409).json({ error: 'That WhatsApp number is already associated with an account.' });
    return;
  }

  const rulesVersionRow = db
    .prepare(`SELECT value FROM system_settings WHERE key = 'active_rules_version'`)
    .get() as { value: string } | undefined;
  const activeRulesVersion = rulesVersionRow?.value || 'v1.0';

  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + CONFIG.SESSION_TTL_MS).toISOString();

  const created = withTransaction((tx) => {
    const uRes = tx
      .prepare(`INSERT INTO users (role, password_hash, status) VALUES ('player', ?, 'active')`)
      .run(hashPassword(password));
    const userId = Number(uRes.lastInsertRowid);

    const pRes = tx
      .prepare(`
        INSERT INTO player_profiles (
          user_id, whatsapp_username, whatsapp_number, gaming_username,
          country, favourite_club, avatar_url, is_verified,
          rules_version_accepted, accepted_terms_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, datetime('now'))
      `)
      .run(
        userId,
        whatsappUsername,
        whatsappNumber,
        gamingUsername,
        country,
        favouriteClub,
        avatarUrl,
        activeRulesVersion
      );
    const playerId = Number(pRes.lastInsertRowid);

    tx.prepare(`INSERT INTO notification_preferences (user_id) VALUES (?)`).run(userId);
    tx.prepare(`
      INSERT INTO leaderboard_entries (scope_key, tournament_id, player_id)
      VALUES ('global', NULL, ?)
    `).run(playerId);

    tx.prepare(`
      INSERT INTO sessions (token_hash, user_id, role, expires_at, ip_address, user_agent)
      VALUES (?, ?, 'player', ?, ?, ?)
    `).run(tokenHash, userId, expiresAt, req.ip || '', sanitizeText(req.headers['user-agent'], 200));

    return { userId, playerId };
  });

  const verificationCode = generateOtpCode();
  const verificationExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const delivery = await dispatchWhatsappOtp(whatsappNumber, verificationCode);

  db.prepare(`
    INSERT INTO account_verifications (player_id, provider, code_hash, status, expires_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(created.playerId, delivery.provider, hashToken(verificationCode), verificationExpiresAt);

  createNotification({
    userId: created.userId,
    category: 'account',
    title: 'Welcome to NEXTGEN ESPORTS',
    message: delivery.delivered
      ? 'Welcome to NEXTGEN ESPORTS! Enter the 6-digit verification code sent to your WhatsApp number.'
      : 'Welcome to NEXTGEN ESPORTS! Complete your WhatsApp verification under Account & Verification.',
    linkView: 'dashboard',
    dedupeKey: `welcome:${created.userId}`,
  });

  recordAuditLog({
    actorUserId: created.userId,
    actorIdentifier: gamingUsername,
    actorRole: 'player',
    action: 'PLAYER_REGISTERED',
    affectedTable: 'player_profiles',
    affectedRecordId: created.playerId,
    reason: `Accepted rules ${activeRulesVersion}`,
    ipAddress: req.ip || '',
  });

  res.status(201).json({
    token,
    role: 'player',
    expiresAt,
    verification: {
      delivered: delivery.delivered,
      provider: delivery.provider,
      reason: delivery.reason,
      whatsappNumber,
      message: delivery.delivered
        ? `A 6-digit verification code has been sent to ${whatsappNumber} on WhatsApp.`
        : `Account created, but automated WhatsApp delivery could not complete (${delivery.reason || 'bot offline'}). Enter a code under Account & Verification once the bot is connected or issued by admin.`,
    },
    user: {
      userId: created.userId,
      playerId: created.playerId,
      gamingUsername,
      whatsappUsername,
      country,
      favouriteClub,
      avatarUrl,
      isVerified: false,
      rulesVersionAccepted: activeRulesVersion,
    },
  });
});

// Player Login (or exclusive Administrator account 254112167030 routing)
authRouter.post('/auth/login', (req, res) => {
  const identifier = sanitizeText(req.body?.identifier, 60);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!identifier || !password) {
    res.status(400).json({ error: 'Gaming username or WhatsApp number and password are required.' });
    return;
  }

  // If signing in with the exclusive administrator account 254112167030, authenticate strictly as administrator
  if (isReservedAdminIdentifier(identifier)) {
    const adminRlKey = `admin_login:${req.ip}`;
    const adminRl = checkRateLimit(adminRlKey, 8, 15 * 60 * 1000);
    if (!adminRl.allowed) {
      res.status(429).json({ error: `Administrator login rate limited. Retry in ${adminRl.retryAfterSec}s.` });
      return;
    }

    const db = getDb();
    const adminRow = db
      .prepare(`
        SELECT aa.id AS admin_id, aa.user_id, aa.admin_identifier, aa.display_name,
               aa.two_factor_enabled, aa.is_claimed, u.password_hash, u.status
        FROM administrator_accounts aa
        JOIN users u ON u.id = aa.user_id
        WHERE aa.admin_identifier = ?
      `)
      .get(CONFIG.ADMIN_IDENTIFIER) as
      | {
          admin_id: number;
          user_id: number;
          admin_identifier: string;
          display_name: string;
          two_factor_enabled: number;
          is_claimed: number;
          password_hash: string;
          status: string;
        }
      | undefined;

    if (!adminRow || adminRow.status !== 'active') {
      res.status(403).json({ error: 'Administrator access disabled.' });
      return;
    }

    const envConfigured = CONFIG.ADMIN_ENV_PASSWORD.length >= 8;
    if (!envConfigured && adminRow.is_claimed !== 1) {
      res.json({
        role: 'admin_setup_required',
        adminIdentifier: CONFIG.ADMIN_IDENTIFIER,
        message: 'Complete one-time administrator password setup for 254112167030.',
      });
      return;
    }

    let passwordValid = false;
    if (envConfigured) {
      const a = Buffer.from(password);
      const b = Buffer.from(CONFIG.ADMIN_ENV_PASSWORD);
      passwordValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      passwordValid = verifyPassword(password, adminRow.password_hash);
    }

    if (!passwordValid) {
      recordAuditLog({
        actorUserId: adminRow.user_id,
        actorIdentifier: CONFIG.ADMIN_IDENTIFIER,
        actorRole: 'administrator',
        action: 'FAILED_ADMIN_LOGIN',
        affectedTable: 'administrator_accounts',
        reason: 'Incorrect password on login form',
        ipAddress: req.ip || '',
      });
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    if (adminRow.two_factor_enabled === 1) {
      res.json({
        role: 'admin_2fa_required',
        adminIdentifier: CONFIG.ADMIN_IDENTIFIER,
      });
      return;
    }

    clearRateLimit(adminRlKey);

    const token = generateSessionToken();
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + CONFIG.ADMIN_SESSION_TTL_MS).toISOString();

    withTransaction((tx) => {
      tx.prepare(`
        INSERT INTO sessions (token_hash, user_id, role, expires_at, ip_address, user_agent)
        VALUES (?, ?, 'administrator', ?, ?, ?)
      `).run(tokenHash, adminRow.user_id, expiresAt, req.ip || '', sanitizeText(req.headers['user-agent'], 200));

      tx.prepare(`
        UPDATE administrator_accounts SET last_login_at = datetime('now'), last_login_ip = ? WHERE id = ?
      `).run(req.ip || '', adminRow.admin_id);
    });

    recordAuditLog({
      actorUserId: adminRow.user_id,
      actorIdentifier: CONFIG.ADMIN_IDENTIFIER,
      actorRole: 'administrator',
      action: 'ADMIN_LOGIN',
      affectedTable: 'administrator_accounts',
      affectedRecordId: adminRow.admin_id,
      reason: 'Authenticated administrator session started',
      ipAddress: req.ip || '',
    });

    res.json({
      token,
      role: 'administrator',
      expiresAt,
      admin: {
        userId: adminRow.user_id,
        adminIdentifier: adminRow.admin_identifier,
        displayName: adminRow.display_name,
        twoFactorEnabled: false,
      },
    });
    return;
  }

  const rlKey = `player_login:${req.ip}:${identifier.toLowerCase()}`;
  const rl = checkRateLimit(rlKey, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many login attempts. Please wait ${rl.retryAfterSec} seconds.` });
    return;
  }

  const db = getDb();
  const loginVariants = whatsappNumberVariants(identifier);
  const loginPhonePlaceholders = loginVariants.length ? loginVariants.map(() => '?').join(', ') : '?';
  const row = db
    .prepare(`
      SELECT u.id AS user_id, u.password_hash, u.status, u.role,
             pp.id AS player_id, pp.gaming_username, pp.whatsapp_username,
             pp.country, pp.favourite_club, pp.avatar_url, pp.is_verified, pp.rules_version_accepted
      FROM player_profiles pp
      JOIN users u ON u.id = pp.user_id
      WHERE LOWER(pp.gaming_username) = LOWER(?)
         OR LTRIM(pp.whatsapp_number, '+') IN (${loginPhonePlaceholders})
    `)
    .get(identifier, ...(loginVariants.length ? loginVariants : ['__none__'])) as
    | {
        user_id: number;
        password_hash: string;
        status: 'active' | 'suspended' | 'banned';
        role: 'player';
        player_id: number;
        gaming_username: string;
        whatsapp_username: string;
        country: string;
        favourite_club: string;
        avatar_url: string;
        is_verified: number;
        rules_version_accepted: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  if (row.status === 'banned') {
    res.status(403).json({ error: 'This account has been permanently banned for rule violations.' });
    return;
  }
  if (row.status === 'suspended') {
    res.status(403).json({ error: 'This account is currently suspended. Contact the administrator.' });
    return;
  }

  clearRateLimit(rlKey);

  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + CONFIG.SESSION_TTL_MS).toISOString();

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, role, expires_at, ip_address, user_agent)
    VALUES (?, ?, 'player', ?, ?, ?)
  `).run(tokenHash, row.user_id, expiresAt, req.ip || '', sanitizeText(req.headers['user-agent'], 200));

  res.json({
    token,
    role: 'player',
    expiresAt,
    user: {
      userId: row.user_id,
      playerId: row.player_id,
      gamingUsername: row.gaming_username,
      whatsappUsername: row.whatsapp_username,
      country: row.country,
      favouriteClub: row.favourite_club,
      avatarUrl: row.avatar_url,
      isVerified: Boolean(row.is_verified),
      rulesVersionAccepted: row.rules_version_accepted,
    },
  });
});

// Logout
authRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  const token = extractBearerToken(req);
  if (token) {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.json({ message: 'Logged out successfully.' });
});

// Session check
authRouter.get('/auth/session', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.auth?.role === 'administrator') {
    const admin = db
      .prepare('SELECT admin_identifier, display_name, two_factor_enabled FROM administrator_accounts WHERE user_id = ?')
      .get(req.auth.userId) as { admin_identifier: string; display_name: string; two_factor_enabled: number } | undefined;
    res.json({
      role: 'administrator',
      admin: {
        userId: req.auth.userId,
        adminIdentifier: admin?.admin_identifier,
        displayName: admin?.display_name,
        twoFactorEnabled: Boolean(admin?.two_factor_enabled),
      },
    });
    return;
  }

  const p = db
    .prepare(`
      SELECT id AS player_id, user_id, gaming_username, whatsapp_username,
             country, favourite_club, avatar_url, is_verified, rules_version_accepted
      FROM player_profiles WHERE user_id = ?
    `)
    .get(req.auth!.userId) as any;
  res.json({
    role: 'player',
    user: p
      ? {
          userId: p.user_id,
          playerId: p.player_id,
          gamingUsername: p.gaming_username,
          whatsappUsername: p.whatsapp_username,
          country: p.country,
          favouriteClub: p.favourite_club,
          avatarUrl: p.avatar_url,
          isVerified: Boolean(p.is_verified),
          rulesVersionAccepted: p.rules_version_accepted,
        }
      : null,
  });
});

// Password Recovery Request
authRouter.post('/auth/recover/request', async (req, res) => {
  const rl = checkRateLimit(`recover:${req.ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many recovery requests. Try again in ${rl.retryAfterSec}s.` });
    return;
  }

  const rawPhone = sanitizeText(req.body?.whatsappNumber, 30);
  const gamingUsername = sanitizeText(req.body?.gamingUsername, 40);
  const variants = whatsappNumberVariants(rawPhone);
  const digits = whatsappDigits(rawPhone);

  if (variants.length === 0 || digits.length < 8) {
    res.status(400).json({ error: 'Please enter a valid registered WhatsApp number (e.g. 254712345678).' });
    return;
  }

  if (variants.some((v) => v === CONFIG.ADMIN_IDENTIFIER)) {
    res.status(403).json({
      error: 'Administrator account 254112167030 uses the Administrator Portal and cannot be reset via player recovery.',
    });
    return;
  }

  const db = getDb();
  const phonePlaceholders = variants.map(() => '?').join(', ');
  const query = gamingUsername
    ? `
      SELECT pp.id AS player_id, pp.user_id, pp.whatsapp_number, pp.gaming_username
      FROM player_profiles pp
      WHERE LTRIM(pp.whatsapp_number, '+') IN (${phonePlaceholders})
        AND LOWER(pp.gaming_username) = LOWER(?)
    `
    : `
      SELECT pp.id AS player_id, pp.user_id, pp.whatsapp_number, pp.gaming_username
      FROM player_profiles pp
      WHERE LTRIM(pp.whatsapp_number, '+') IN (${phonePlaceholders})
    `;
  const player = db
    .prepare(query)
    .get(...variants, ...(gamingUsername ? [gamingUsername] : [])) as
    | { player_id: number; user_id: number; whatsapp_number: string; gaming_username: string }
    | undefined;

  if (!player) {
    res.status(404).json({
      error: gamingUsername
        ? 'No player account matched that WhatsApp number and gaming username. Check your digits and username.'
        : 'No player account was found with that WhatsApp number.',
    });
    return;
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO password_reset_tokens (user_id, code_hash, expires_at)
    VALUES (?, ?, ?)
  `).run(player.user_id, hashToken(code), expiresAt);

  const delivery = await dispatchWhatsappOtp(player.whatsapp_number, code, 'recovery');

  recordAuditLog({
    actorUserId: player.user_id,
    actorIdentifier: player.gaming_username,
    actorRole: 'player',
    action: 'PASSWORD_RECOVERY_REQUESTED',
    affectedTable: 'password_reset_tokens',
    affectedRecordId: player.user_id,
    reason: delivery.delivered
      ? `Dispatched via ${delivery.provider}`
      : `Delivery failed: ${delivery.reason || 'WhatsApp bot offline'}`,
    ipAddress: req.ip || '',
  });

  res.json({
    delivered: delivery.delivered,
    provider: delivery.provider,
    reason: delivery.reason,
    whatsappNumber: player.whatsapp_number,
    message: delivery.delivered
      ? `A 6-digit recovery code has been sent to ${player.whatsapp_number} on WhatsApp.`
      : `Automated WhatsApp delivery failed (${delivery.reason || 'WhatsApp bot is disconnected'}). Ask the Tournament Administrator to connect the WhatsApp Bot or issue a manual reset code.`,
  });
});

// Password Recovery Confirm
authRouter.post('/auth/recover/confirm', (req, res) => {
  const rl = checkRateLimit(`recover_confirm:${req.ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` });
    return;
  }

  const rawPhone = sanitizeText(req.body?.whatsappNumber, 30);
  const variants = whatsappNumberVariants(rawPhone);
  const digits = whatsappDigits(rawPhone);
  const code = sanitizeText(req.body?.code, 10);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (variants.length === 0 || digits.length < 8 || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Valid WhatsApp number and 6-digit code are required.' });
    return;
  }
  if (newPassword.length < 8 || newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords must match and be at least 8 characters.' });
    return;
  }

  const db = getDb();
  const phonePlaceholders = variants.map(() => '?').join(', ');
  const player = db
    .prepare(`SELECT user_id, gaming_username FROM player_profiles WHERE LTRIM(whatsapp_number, '+') IN (${phonePlaceholders})`)
    .get(...variants) as { user_id: number; gaming_username: string } | undefined;

  if (!player) {
    res.status(400).json({ error: 'Invalid or expired recovery code.' });
    return;
  }

  const tokenRow = db
    .prepare(`
      SELECT id, code_hash, expires_at
      FROM password_reset_tokens
      WHERE user_id = ? AND used_at IS NULL
      ORDER BY id DESC LIMIT 1
    `)
    .get(player.user_id) as { id: number; code_hash: string; expires_at: string } | undefined;

  if (!tokenRow || new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    res.status(400).json({ error: 'Recovery code has expired. Request a new one.' });
    return;
  }

  const expected = Buffer.from(tokenRow.code_hash, 'hex');
  const provided = Buffer.from(hashToken(code), 'hex');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    res.status(400).json({ error: 'Invalid recovery code.' });
    return;
  }

  withTransaction((tx) => {
    tx.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(newPassword),
      player.user_id
    );
    tx.prepare(`UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?`).run(tokenRow.id);
    tx.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(player.user_id);
  });

  createNotification({
    userId: player.user_id,
    category: 'account',
    title: 'Password Updated',
    message: 'Your account password was securely reset.',
    linkView: 'dashboard',
  });

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

// WhatsApp Account Verification (for logged-in players)
authRouter.post('/auth/whatsapp-verify/request', requirePlayer, async (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const rl = checkRateLimit(`wa_verify_req:${playerId}`, 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many verification code requests. Try again in ${rl.retryAfterSec}s.` });
    return;
  }

  const db = getDb();
  const player = db
    .prepare('SELECT id, whatsapp_number, is_verified FROM player_profiles WHERE id = ?')
    .get(playerId) as { id: number; whatsapp_number: string; is_verified: number } | undefined;

  if (!player) {
    res.status(404).json({ error: 'Player profile not found.' });
    return;
  }
  if (player.is_verified) {
    res.json({ message: 'Your WhatsApp account is already verified.', alreadyVerified: true });
    return;
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const delivery = await dispatchWhatsappOtp(player.whatsapp_number, code);

  db.prepare(`
    INSERT INTO account_verifications (player_id, provider, code_hash, status, expires_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(player.id, delivery.provider, hashToken(code), expiresAt);

  res.json({
    delivered: delivery.delivered,
    reason: delivery.reason,
    whatsappNumber: player.whatsapp_number,
    message: delivery.delivered
      ? `A 6-digit verification code has been sent to ${player.whatsapp_number} on WhatsApp.`
      : `Could not send WhatsApp verification code automatically (${delivery.reason || 'bot offline'}). Enter a code once the WhatsApp Bot is connected or issued by administrator.`,
    provider: delivery.provider,
  });
});

authRouter.post('/auth/whatsapp-verify/confirm', requirePlayer, (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const rl = checkRateLimit(`wa_verify_confirm:${playerId}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Too many verification attempts. Try again in ${rl.retryAfterSec}s.` });
    return;
  }

  const code = sanitizeText(req.body?.code, 10);
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter the 6-digit verification code.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(`
      SELECT id, code_hash, expires_at
      FROM account_verifications
      WHERE player_id = ? AND status = 'pending'
      ORDER BY id DESC LIMIT 1
    `)
    .get(playerId) as { id: number; code_hash: string; expires_at: string } | undefined;

  if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
    res.status(400).json({ error: 'Verification code is invalid or expired.' });
    return;
  }

  const expected = Buffer.from(row.code_hash, 'hex');
  const provided = Buffer.from(hashToken(code), 'hex');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    res.status(400).json({ error: 'Incorrect verification code.' });
    return;
  }

  clearRateLimit(`wa_verify_confirm:${playerId}`);

  withTransaction((tx) => {
    tx.prepare(`UPDATE account_verifications SET status = 'verified', verified_at = datetime('now') WHERE id = ?`).run(row.id);
    tx.prepare(`UPDATE player_profiles SET is_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(playerId);
  });

  createNotification({
    userId: req.auth!.userId,
    category: 'account',
    title: 'Account Verified',
    message: 'Your WhatsApp account verification is complete.',
    linkView: 'dashboard',
  });

  res.json({ message: 'WhatsApp number verified successfully!', isVerified: true });
});

// Administrator First-Run Setup Status (no public admin registration; locks once claimed or env set)
authRouter.get('/admin/bootstrap-status', (_req, res) => {
  const db = getDb();
  const admin = db
    .prepare('SELECT admin_identifier, is_claimed FROM administrator_accounts WHERE admin_identifier = ?')
    .get(CONFIG.ADMIN_IDENTIFIER) as { admin_identifier: string; is_claimed: number } | undefined;

  const envConfigured = CONFIG.ADMIN_ENV_PASSWORD.length >= 8;
  const isClaimed = Boolean(admin?.is_claimed) || envConfigured;

  res.json({
    adminIdentifier: CONFIG.ADMIN_IDENTIFIER,
    needsClaim: !isClaimed,
    envConfigured,
  });
});

// One-time atomic admin password claim (locked permanently after first claim or if ADMIN_PASSWORD env is set)
authRouter.post('/admin/bootstrap', (req, res) => {
  if (CONFIG.ADMIN_ENV_PASSWORD.length >= 8) {
    res.status(403).json({ error: 'Administrator password is already configured via environment secrets.' });
    return;
  }

  const adminIdentifier = normalizeAdminId(sanitizeText(req.body?.adminIdentifier, 30));
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (adminIdentifier !== CONFIG.ADMIN_IDENTIFIER) {
    res.status(403).json({ error: 'Invalid administrator identifier.' });
    return;
  }
  if (password.length < 10) {
    res.status(400).json({ error: 'Administrator password must be at least 10 characters.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  const claimed = withTransaction((tx) => {
    const admin = tx
      .prepare('SELECT id, user_id, is_claimed FROM administrator_accounts WHERE admin_identifier = ?')
      .get(CONFIG.ADMIN_IDENTIFIER) as { id: number; user_id: number; is_claimed: number } | undefined;
    if (!admin || admin.is_claimed === 1) {
      return null;
    }
    tx.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPassword(password),
      admin.user_id
    );
    tx.prepare(`UPDATE administrator_accounts SET is_claimed = 1 WHERE id = ?`).run(admin.id);
    return admin.user_id;
  });

  if (!claimed) {
    res.status(403).json({ error: 'Administrator account has already been claimed and locked.' });
    return;
  }

  recordAuditLog({
    actorUserId: claimed,
    actorIdentifier: CONFIG.ADMIN_IDENTIFIER,
    actorRole: 'administrator',
    action: 'ADMIN_ACCOUNT_CLAIMED',
    affectedTable: 'administrator_accounts',
    affectedRecordId: CONFIG.ADMIN_IDENTIFIER,
    reason: 'Initial administrator password configured',
    ipAddress: req.ip || '',
  });

  res.status(201).json({ message: 'Administrator credentials initialized. Please sign in.' });
});

// Private Administrator Login
authRouter.post('/admin/login', (req, res) => {
  const adminIdentifier = normalizeAdminId(sanitizeText(req.body?.adminIdentifier, 30));
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const totpCode = sanitizeText(req.body?.totpCode, 10);

  const rlKey = `admin_login:${req.ip}`;
  const rl = checkRateLimit(rlKey, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.status(429).json({ error: `Administrator login rate limited. Retry in ${rl.retryAfterSec}s.` });
    return;
  }

  if (adminIdentifier !== CONFIG.ADMIN_IDENTIFIER) {
    recordAuditLog({
      actorIdentifier: adminIdentifier || 'unknown',
      actorRole: 'system',
      action: 'FAILED_ADMIN_LOGIN',
      affectedTable: 'administrator_accounts',
      reason: 'Unrecognized administrator identifier',
      ipAddress: req.ip || '',
    });
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const db = getDb();
  const adminRow = db
    .prepare(`
      SELECT aa.id AS admin_id, aa.user_id, aa.admin_identifier, aa.display_name,
             aa.two_factor_enabled, aa.two_factor_secret, aa.is_claimed, u.password_hash, u.status
      FROM administrator_accounts aa
      JOIN users u ON u.id = aa.user_id
      WHERE aa.admin_identifier = ?
    `)
    .get(CONFIG.ADMIN_IDENTIFIER) as
    | {
        admin_id: number;
        user_id: number;
        admin_identifier: string;
        display_name: string;
        two_factor_enabled: number;
        two_factor_secret: string;
        is_claimed: number;
        password_hash: string;
        status: string;
      }
    | undefined;

  if (!adminRow || adminRow.status !== 'active') {
    res.status(403).json({ error: 'Administrator access disabled.' });
    return;
  }

  let passwordValid = false;
  if (CONFIG.ADMIN_ENV_PASSWORD.length >= 8) {
    const a = Buffer.from(password);
    const b = Buffer.from(CONFIG.ADMIN_ENV_PASSWORD);
    passwordValid = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else if (adminRow.is_claimed === 1) {
    passwordValid = verifyPassword(password, adminRow.password_hash);
  } else {
    res.status(403).json({ error: 'Administrator password not initialized yet. Complete first-run setup.' });
    return;
  }

  if (!passwordValid) {
    recordAuditLog({
      actorUserId: adminRow.user_id,
      actorIdentifier: CONFIG.ADMIN_IDENTIFIER,
      actorRole: 'administrator',
      action: 'FAILED_ADMIN_LOGIN',
      affectedTable: 'administrator_accounts',
      reason: 'Incorrect password',
      ipAddress: req.ip || '',
    });
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  if (adminRow.two_factor_enabled === 1) {
    if (!totpCode) {
      res.status(200).json({ requiresTwoFactor: true });
      return;
    }
    if (!verifyTotp(adminRow.two_factor_secret, totpCode)) {
      res.status(401).json({ error: 'Invalid two-factor authentication code.' });
      return;
    }
  }

  clearRateLimit(rlKey);

  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + CONFIG.ADMIN_SESSION_TTL_MS).toISOString();

  withTransaction((tx) => {
    tx.prepare(`
      INSERT INTO sessions (token_hash, user_id, role, expires_at, ip_address, user_agent)
      VALUES (?, ?, 'administrator', ?, ?, ?)
    `).run(tokenHash, adminRow.user_id, expiresAt, req.ip || '', sanitizeText(req.headers['user-agent'], 200));

    tx.prepare(`
      UPDATE administrator_accounts SET last_login_at = datetime('now'), last_login_ip = ? WHERE id = ?
    `).run(req.ip || '', adminRow.admin_id);
  });

  recordAuditLog({
    actorUserId: adminRow.user_id,
    actorIdentifier: CONFIG.ADMIN_IDENTIFIER,
    actorRole: 'administrator',
    action: 'ADMIN_LOGIN',
    affectedTable: 'administrator_accounts',
    affectedRecordId: adminRow.admin_id,
    reason: 'Authenticated administrator session started',
    ipAddress: req.ip || '',
  });

  res.json({
    token,
    role: 'administrator',
    expiresAt,
    admin: {
      userId: adminRow.user_id,
      adminIdentifier: adminRow.admin_identifier,
      displayName: adminRow.display_name,
      twoFactorEnabled: Boolean(adminRow.two_factor_enabled),
    },
  });
});
