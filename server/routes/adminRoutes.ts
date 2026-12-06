import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, withTransaction } from '../db/connection.ts';
import { requireAdmin, type AuthedRequest } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { getSortedLeaderboard, recalculateLeaderboards } from '../services/leaderboardService.ts';
import { createNotification, notifyAllActivePlayers } from '../services/notificationService.ts';
import { saveBase64ImageUpload } from '../services/uploadService.ts';
import {
  disconnectWhatsappBot,
  getWhatsappBotStatus,
  listJoinedWhatsappGroups,
  requestWhatsappBotPairing,
  resolveAndJoinGroupFromInvite,
  sendWhatsappBotText,
  sendWhatsappGroupUpdate,
} from '../services/whatsappBotService.ts';
import {
  getWhatsappGroupConfig,
  postAnnouncementToGroup,
  postDisputeResolutionToGroup,
  postFixtureStatusUpdateToGroup,
  postFixtureToGroup,
  postGeneratedFixturesSummaryToGroup,
  postHallOfFameToGroup,
  postOfficialResultToGroup,
  postTournamentCreatedToGroup,
  postTournamentStatusUpdateToGroup,
  saveWhatsappGroupConfig,
} from '../services/whatsappGroupService.ts';
import { generateOtpCode, hashToken, sanitizeText } from '../utils/crypto.ts';

export const adminRouter = Router();

// Strictly enforce Administrator RBAC on every single route in this router
adminRouter.use(requireAdmin);

// 1. Overview Dashboard
adminRouter.get('/overview', (_req, res) => {
  const db = getDb();
  const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

  const metrics = {
    totalPlayers: count(`SELECT COUNT(*) AS c FROM player_profiles`),
    verifiedPlayers: count(`SELECT COUNT(*) AS c FROM player_profiles WHERE is_verified = 1`),
    suspendedPlayers: count(`SELECT COUNT(*) AS c FROM users WHERE role = 'player' AND status IN ('suspended', 'banned')`),
    activeTournaments: count(`SELECT COUNT(*) AS c FROM tournaments WHERE status IN ('in_progress', 'registration_open')`),
    upcomingTournaments: count(`SELECT COUNT(*) AS c FROM tournaments WHERE status = 'upcoming'`),
    completedTournaments: count(`SELECT COUNT(*) AS c FROM tournaments WHERE status = 'completed'`),
    pendingRegistrations: count(`SELECT COUNT(*) AS c FROM tournament_registrations WHERE status = 'pending'`),
    scheduledMatches: count(`SELECT COUNT(*) AS c FROM fixtures WHERE status IN ('scheduled', 'live', 'awaiting_result')`),
    pendingSubmissions: count(`SELECT COUNT(*) AS c FROM result_submissions WHERE status = 'pending'`),
    disputedMatches: count(`SELECT COUNT(*) AS c FROM disputes WHERE status IN ('pending', 'under_investigation', 'more_evidence_requested')`),
    completedMatches: count(`SELECT COUNT(*) AS c FROM fixtures WHERE status = 'completed'`),
  };

  const recentActivity = db
    .prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 15`)
    .all();

  const matchesByStatus = db
    .prepare(`SELECT status, COUNT(*) AS count FROM fixtures GROUP BY status`)
    .all();

  res.json({ metrics, recentActivity, matchesByStatus });
});

// 2. Player Administration
adminRouter.get('/players', (req, res) => {
  const db = getDb();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const country = typeof req.query.country === 'string' ? req.query.country.trim() : '';

  let sql = `
    SELECT pp.id AS player_id, pp.user_id, pp.whatsapp_username, pp.whatsapp_number,
           pp.gaming_username, pp.country, pp.favourite_club, pp.avatar_url,
           pp.is_verified, pp.rules_version_accepted, pp.created_at, u.status AS account_status
    FROM player_profiles pp
    JOIN users u ON u.id = pp.user_id
    WHERE 1=1
  `;
  const params: Array<string> = [];
  if (search) {
    sql += ` AND (LOWER(pp.gaming_username) LIKE ? OR LOWER(pp.whatsapp_username) LIKE ? OR pp.whatsapp_number LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (country) {
    sql += ` AND pp.country = ?`;
    params.push(country);
  }
  sql += ` ORDER BY pp.created_at DESC`;

  const players = db.prepare(sql).all(...params);
  res.json({ players });
});

adminRouter.patch('/players/:id/status', (req: AuthedRequest, res) => {
  const playerId = Number(req.params.id);
  const action = sanitizeText(req.body?.action, 40);
  const reason = sanitizeText(req.body?.reason, 300) || 'Administrative account moderation';

  const db = getDb();
  const player = db
    .prepare('SELECT id, user_id, gaming_username FROM player_profiles WHERE id = ?')
    .get(playerId) as { id: number; user_id: number; gaming_username: string } | undefined;
  if (!player) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }

  if (action === 'verify') {
    db.prepare(`UPDATE player_profiles SET is_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(playerId);
    createNotification({
      userId: player.user_id,
      category: 'account',
      title: 'Account Verified',
      message: 'Your NEXTGEN ESPORTS account has been officially verified.',
      linkView: 'dashboard',
    });
  } else if (action === 'suspend') {
    db.prepare(`UPDATE users SET status = 'suspended', updated_at = datetime('now') WHERE id = ?`).run(player.user_id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(player.user_id);
  } else if (action === 'ban') {
    db.prepare(`UPDATE users SET status = 'banned', updated_at = datetime('now') WHERE id = ?`).run(player.user_id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(player.user_id);
  } else if (action === 'restore') {
    db.prepare(`UPDATE users SET status = 'active', updated_at = datetime('now') WHERE id = ?`).run(player.user_id);
    createNotification({
      userId: player.user_id,
      category: 'account',
      title: 'Account Restored',
      message: 'Your NEXTGEN ESPORTS account access has been restored.',
      linkView: 'dashboard',
    });
  } else {
    res.status(400).json({ error: 'Invalid player status action.' });
    return;
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: `PLAYER_${action.toUpperCase()}`,
    affectedTable: 'player_profiles',
    affectedRecordId: playerId,
    reason,
    ipAddress: req.ip || '',
  });

  res.json({ message: `Player ${player.gaming_username} updated (${action}).` });
});

adminRouter.patch('/players/:id', (req: AuthedRequest, res) => {
  const playerId = Number(req.params.id);
  const whatsappUsername = sanitizeText(req.body?.whatsappUsername, 50);
  const country = sanitizeText(req.body?.country, 60);
  const favouriteClub = sanitizeText(req.body?.favouriteClub, 80);

  const db = getDb();
  const player = db.prepare('SELECT id, gaming_username FROM player_profiles WHERE id = ?').get(playerId) as any;
  if (!player) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }

  db.prepare(`
    UPDATE player_profiles
    SET whatsapp_username = COALESCE(NULLIF(?, ''), whatsapp_username),
        country = COALESCE(NULLIF(?, ''), country),
        favourite_club = COALESCE(NULLIF(?, ''), favourite_club),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(whatsappUsername, country, favouriteClub, playerId);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'ADMIN_EDITED_PLAYER_PROFILE',
    affectedTable: 'player_profiles',
    affectedRecordId: playerId,
    reason: 'Administrator updated permitted player profile fields',
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Player details updated.' });
});

adminRouter.post('/players/:id/reset-password', async (req: AuthedRequest, res) => {
  const playerId = Number(req.params.id);
  const db = getDb();
  const player = db
    .prepare('SELECT user_id, gaming_username, whatsapp_number FROM player_profiles WHERE id = ?')
    .get(playerId) as { user_id: number; gaming_username: string; whatsapp_number: string } | undefined;
  if (!player) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  db.prepare(`INSERT INTO password_reset_tokens (user_id, code_hash, expires_at) VALUES (?, ?, ?)`).run(
    player.user_id,
    hashToken(code),
    expiresAt
  );

  const botDelivery = await sendWhatsappBotText(
    player.whatsapp_number,
    `NEXTGEN ESPORTS Password Recovery Code: ${code}\n\nValid for 30 minutes. Use this code on the Reset Password page. Do not share it with anyone.`
  );

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'ADMIN_ISSUED_PASSWORD_RECOVERY',
    affectedTable: 'password_reset_tokens',
    affectedRecordId: playerId,
    reason: `Issued recovery code for ${player.gaming_username}${botDelivery.sent ? ' [sent via WhatsApp Bot]' : ''}`,
    ipAddress: req.ip || '',
  });

  res.json({
    recoveryCode: code,
    deliveredViaBot: botDelivery.sent,
    whatsappNumber: player.whatsapp_number,
    expiresAt,
    message: botDelivery.sent
      ? `One-time 6-digit recovery code ${code} generated and sent via WhatsApp Bot to ${player.whatsapp_number}.`
      : `One-time 6-digit recovery code generated for ${player.gaming_username}. Share securely via official WhatsApp.`,
  });
});

adminRouter.post('/players/:id/verification-code', async (req: AuthedRequest, res) => {
  const playerId = Number(req.params.id);
  const db = getDb();
  const player = db
    .prepare('SELECT id, gaming_username, whatsapp_number FROM player_profiles WHERE id = ?')
    .get(playerId) as { id: number; gaming_username: string; whatsapp_number: string } | undefined;
  if (!player) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }

  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const botDelivery = await sendWhatsappBotText(
    player.whatsapp_number,
    `NEXTGEN ESPORTS Verification Code: ${code}\n\nValid for 15 minutes. Do not share this code with anyone.`
  );

  db.prepare(`
    INSERT INTO account_verifications (player_id, provider, code_hash, status, expires_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(player.id, botDelivery.sent ? 'whatsapp_bot' : 'admin_manual', hashToken(code), expiresAt);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'ADMIN_ISSUED_WHATSAPP_OTP',
    affectedTable: 'account_verifications',
    affectedRecordId: player.id,
    reason: `Issued WhatsApp verification OTP for ${player.gaming_username} (${player.whatsapp_number})${botDelivery.sent ? ' [sent via WhatsApp Bot]' : ''}`,
    ipAddress: req.ip || '',
  });

  res.json({
    verificationCode: code,
    whatsappNumber: player.whatsapp_number,
    deliveredViaBot: botDelivery.sent,
    expiresAt,
    message: botDelivery.sent
      ? `6-digit code ${code} generated and sent via WhatsApp Bot to ${player.whatsapp_number}.`
      : `6-digit WhatsApp verification code generated for ${player.gaming_username} (${player.whatsapp_number}).`,
  });
});

// 3. Tournament Administration
adminRouter.get('/tournaments', (_req, res) => {
  const db = getDb();
  const tournaments = db
    .prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM tournament_participants tp WHERE tp.tournament_id = t.id) AS participant_count,
        (SELECT COUNT(*) FROM tournament_registrations tr WHERE tr.tournament_id = t.id AND tr.status = 'pending') AS pending_registrations
      FROM tournaments t
      ORDER BY t.id DESC
    `)
    .all();
  res.json({ tournaments });
});

adminRouter.post('/tournaments', (req: AuthedRequest, res) => {
  const name = sanitizeText(req.body?.name, 120);
  const description = sanitizeText(req.body?.description, 2000);
  const bannerDataUrl = typeof req.body?.bannerDataUrl === 'string' ? req.body.bannerDataUrl : '';
  let bannerUrl = sanitizeText(req.body?.bannerUrl, 300) || '/src/assets/images/banner_champions_league_1796588484269.jpg';
  if (bannerDataUrl.trim()) {
    try {
      bannerUrl = saveBase64ImageUpload(bannerDataUrl, 'tournament');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid tournament banner image upload.' });
      return;
    }
  }
  const format = sanitizeText(req.body?.format, 30);
  const status = sanitizeText(req.body?.status, 30) || 'upcoming';
  const registrationStart = sanitizeText(req.body?.registrationStart, 30);
  const registrationEnd = sanitizeText(req.body?.registrationEnd, 30);
  const startDate = sanitizeText(req.body?.startDate, 30);
  const maxPlayers = Number(req.body?.maxPlayers || 32);
  const matchRules = sanitizeText(req.body?.matchRules, 1000);
  const entryRequirements = sanitizeText(req.body?.entryRequirements, 500);
  const scheduleNotes = sanitizeText(req.body?.scheduleNotes, 500);
  const qualificationRules = sanitizeText(req.body?.qualificationRules, 500);
  const prizeInfo = sanitizeText(req.body?.prizeInfo, 300);
  const winPoints = Number(req.body?.winPoints ?? 3);
  const drawPoints = Number(req.body?.drawPoints ?? 1);
  const lossPoints = Number(req.body?.lossPoints ?? 0);

  if (!name || !description || !['knockout', 'league', 'group_stage', 'custom'].includes(format)) {
    res.status(400).json({ error: 'Valid tournament name, description, and format are required.' });
    return;
  }

  const db = getDb();
  const info = db
    .prepare(`
      INSERT INTO tournaments (
        name, description, banner_url, format, status,
        registration_start, registration_end, start_date, max_players,
        match_rules, entry_requirements, schedule_notes, qualification_rules, prize_info,
        win_points, draw_points, loss_points, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name,
      description,
      bannerUrl,
      format,
      status,
      registrationStart || '2026-12-06',
      registrationEnd || '2026-12-20',
      startDate || '2026-12-22',
      maxPlayers,
      matchRules || 'Standard 10-minute Dream Team matches.',
      entryRequirements || 'Registered NEXTGEN ESPORTS account.',
      scheduleNotes || 'Fixtures published in Match Centre.',
      qualificationRules || 'Standard bracket advancement.',
      prizeInfo,
      winPoints,
      drawPoints,
      lossPoints,
      req.auth!.userId
    );
  const tId = Number(info.lastInsertRowid);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'TOURNAMENT_CREATED',
    affectedTable: 'tournaments',
    affectedRecordId: tId,
    reason: `Created ${name} (${format}, ${status})`,
    ipAddress: req.ip || '',
  });

  if (status === 'registration_open' || status === 'upcoming') {
    notifyAllActivePlayers(
      'tournament',
      'New Tournament Announced',
      `${name} has been published. Check tournament details and entry requirements.`,
      'tournament',
      tId,
      `t_new_${tId}`
    );
    void postTournamentCreatedToGroup(tId);
  }

  res.status(201).json({ tournamentId: tId, message: 'Tournament created successfully.' });
});

adminRouter.patch('/tournaments/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Tournament not found.' });
    return;
  }

  const name = sanitizeText(req.body?.name, 120) || existing.name;
  const description = sanitizeText(req.body?.description, 2000) || existing.description;
  const bannerDataUrl = typeof req.body?.bannerDataUrl === 'string' ? req.body.bannerDataUrl : '';
  let bannerUrl = sanitizeText(req.body?.bannerUrl, 300) || existing.banner_url;
  if (bannerDataUrl.trim()) {
    try {
      bannerUrl = saveBase64ImageUpload(bannerDataUrl, 'tournament');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid tournament banner image upload.' });
      return;
    }
  }
  const format = sanitizeText(req.body?.format, 30) || existing.format;
  const status = sanitizeText(req.body?.status, 30) || existing.status;
  const maxPlayers = req.body?.maxPlayers !== undefined ? Number(req.body.maxPlayers) : existing.max_players;
  const winPoints = req.body?.winPoints !== undefined ? Number(req.body.winPoints) : existing.win_points;
  const drawPoints = req.body?.drawPoints !== undefined ? Number(req.body.drawPoints) : existing.draw_points;
  const lossPoints = req.body?.lossPoints !== undefined ? Number(req.body.lossPoints) : existing.loss_points;
  const prizeInfo = req.body?.prizeInfo !== undefined ? sanitizeText(req.body.prizeInfo, 300) : existing.prize_info;
  const registrationEnd = req.body?.registrationEnd ? sanitizeText(req.body.registrationEnd, 30) : existing.registration_end;

  withTransaction((tx) => {
    tx.prepare(`
      UPDATE tournaments
      SET name = ?, description = ?, banner_url = ?, format = ?, status = ?, max_players = ?,
          win_points = ?, draw_points = ?, loss_points = ?, prize_info = ?,
          registration_end = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name, description, bannerUrl, format, status, maxPlayers, winPoints, drawPoints, lossPoints, prizeInfo, registrationEnd, id);
  });

  recalculateLeaderboards(id);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'TOURNAMENT_UPDATED',
    affectedTable: 'tournaments',
    affectedRecordId: id,
    reason: `Status: ${status}, Format: ${format}`,
    ipAddress: req.ip || '',
  });

  if (status !== existing.status) {
    void postTournamentStatusUpdateToGroup(id, status);
  }

  res.json({ bannerUrl, message: 'Tournament updated successfully.' });
});

// Auto-generate round-robin or knockout fixtures for a tournament
adminRouter.post('/tournaments/:id/generate-fixtures', (req: AuthedRequest, res) => {
  const tournamentId = Number(req.params.id);
  const startDate = sanitizeText(req.body?.startDate, 30) || '2026-12-22';
  const stage = sanitizeText(req.body?.stage, 60) || 'Round 1';

  const db = getDb();
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournamentId) as any;
  if (!tournament) {
    res.status(404).json({ error: 'Tournament not found.' });
    return;
  }

  const participants = db
    .prepare(`
      SELECT tp.player_id, pp.user_id, pp.gaming_username
      FROM tournament_participants tp
      JOIN player_profiles pp ON pp.id = tp.player_id
      WHERE tp.tournament_id = ?
      ORDER BY tp.seed ASC, tp.id ASC
    `)
    .all(tournamentId) as Array<{ player_id: number; user_id: number; gaming_username: string }>;

  if (participants.length < 2) {
    res.status(400).json({ error: 'At least 2 approved participants are required to generate fixtures.' });
    return;
  }

  const pairs: Array<[typeof participants[0], typeof participants[0]]> = [];
  if (tournament.format === 'league') {
    for (let i = 0; i < participants.length; i++) {
      for (let j = i + 1; j < participants.length; j++) {
        pairs.push([participants[i], participants[j]]);
      }
    }
  } else {
    for (let i = 0; i + 1 < participants.length; i += 2) {
      pairs.push([participants[i], participants[i + 1]]);
    }
  }

  let createdCount = 0;
  withTransaction((tx) => {
    const insertStmt = tx.prepare(`
      INSERT INTO fixtures (tournament_id, home_player_id, away_player_id, stage, scheduled_date, scheduled_time, status, created_by)
      VALUES (?, ?, ?, ?, ?, '19:00 UTC', 'scheduled', ?)
    `);
    for (const [home, away] of pairs) {
      insertStmt.run(tournamentId, home.player_id, away.player_id, stage, startDate, req.auth!.userId);
      createdCount += 1;
    }
  });

  for (const [home, away] of pairs) {
    createNotification({
      userId: home.user_id,
      category: 'fixture',
      title: 'New Fixture Scheduled',
      message: `New fixture available. Check your upcoming match vs ${away.gaming_username} in ${tournament.name}.`,
      linkView: 'fixtures',
    });
    createNotification({
      userId: away.user_id,
      category: 'fixture',
      title: 'New Fixture Scheduled',
      message: `New fixture available. Check your upcoming match vs ${home.gaming_username} in ${tournament.name}.`,
      linkView: 'fixtures',
    });
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'FIXTURES_GENERATED',
    affectedTable: 'fixtures',
    affectedRecordId: tournamentId,
    reason: `Generated ${createdCount} fixtures for ${tournament.name}`,
    ipAddress: req.ip || '',
  });

  void postGeneratedFixturesSummaryToGroup(tournament.name, stage, startDate, createdCount);

  res.status(201).json({ createdCount, message: `Generated ${createdCount} official fixtures.` });
});

// Assign Group / Qualification Status to Tournament Participant
adminRouter.post('/tournaments/:id/assign-groups', (req: AuthedRequest, res) => {
  const tournamentId = Number(req.params.id);
  const playerId = Number(req.body?.playerId);
  const groupName = sanitizeText(req.body?.groupName, 40);
  const qualificationStatus = sanitizeText(req.body?.qualificationStatus, 20) || 'active';

  const db = getDb();
  db.prepare(`
    UPDATE tournament_participants
    SET group_name = ?, qualification_status = ?
    WHERE tournament_id = ? AND player_id = ?
  `).run(groupName, qualificationStatus, tournamentId, playerId);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'PARTICIPANT_GROUP_UPDATED',
    affectedTable: 'tournament_participants',
    affectedRecordId: `${tournamentId}:${playerId}`,
    reason: `Group: ${groupName}, Status: ${qualificationStatus}`,
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Participant group and qualification updated.' });
});

// 4. Tournament Registrations Approval
adminRouter.get('/registrations', (_req, res) => {
  const db = getDb();
  const registrations = db
    .prepare(`
      SELECT tr.*, t.name AS tournament_name, t.max_players,
             pp.gaming_username, pp.whatsapp_username, pp.whatsapp_number, pp.country, pp.is_verified
      FROM tournament_registrations tr
      JOIN tournaments t ON t.id = tr.tournament_id
      JOIN player_profiles pp ON pp.id = tr.player_id
      ORDER BY CASE tr.status WHEN 'pending' THEN 0 ELSE 1 END, tr.created_at DESC
    `)
    .all();
  res.json({ registrations });
});

adminRouter.patch('/registrations/:id', (req: AuthedRequest, res) => {
  const regId = Number(req.params.id);
  const decision = sanitizeText(req.body?.decision, 20); // approve | reject | remove
  const reviewNotes = sanitizeText(req.body?.reviewNotes, 300);

  const db = getDb();
  const reg = db
    .prepare(`
      SELECT tr.*, pp.user_id, pp.gaming_username, t.name AS tournament_name
      FROM tournament_registrations tr
      JOIN player_profiles pp ON pp.id = tr.player_id
      JOIN tournaments t ON t.id = tr.tournament_id
      WHERE tr.id = ?
    `)
    .get(regId) as any;

  if (!reg) {
    res.status(404).json({ error: 'Registration record not found.' });
    return;
  }

  if (decision === 'approve') {
    withTransaction((tx) => {
      tx.prepare(`
        UPDATE tournament_registrations
        SET status = 'approved', reviewed_by = ?, review_notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(req.auth!.userId, reviewNotes, regId);

      tx.prepare(`
        INSERT OR IGNORE INTO tournament_participants (tournament_id, player_id, group_name, qualification_status)
        VALUES (?, ?, 'Main Pool', 'active')
      `).run(reg.tournament_id, reg.player_id);
    });
    recalculateLeaderboards(reg.tournament_id);

    createNotification({
      userId: reg.user_id,
      category: 'tournament',
      title: 'Tournament Registration Approved',
      message: `You're in! Your tournament registration has been approved for ${reg.tournament_name}.`,
      linkView: 'tournament',
      linkId: reg.tournament_id,
    });
  } else if (decision === 'reject' || decision === 'remove') {
    withTransaction((tx) => {
      tx.prepare(`
        UPDATE tournament_registrations
        SET status = 'rejected', reviewed_by = ?, review_notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(req.auth!.userId, reviewNotes, regId);

      tx.prepare(`DELETE FROM tournament_participants WHERE tournament_id = ? AND player_id = ?`).run(
        reg.tournament_id,
        reg.player_id
      );
    });
    recalculateLeaderboards(reg.tournament_id);

    createNotification({
      userId: reg.user_id,
      category: 'tournament',
      title: decision === 'remove' ? 'Removed From Tournament' : 'Registration Declined',
      message: reviewNotes || `Your entry status for ${reg.tournament_name} was updated by administration.`,
      linkView: 'tournament',
      linkId: reg.tournament_id,
    });
  } else {
    res.status(400).json({ error: 'Invalid decision. Use approve, reject, or remove.' });
    return;
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: `REGISTRATION_${decision.toUpperCase()}`,
    affectedTable: 'tournament_registrations',
    affectedRecordId: regId,
    reason: reviewNotes || `${decision} ${reg.gaming_username} for ${reg.tournament_name}`,
    ipAddress: req.ip || '',
  });

  res.json({ message: `Registration ${decision}d successfully.` });
});

// 5. Fixture Management
adminRouter.get('/fixtures', (_req, res) => {
  const db = getDb();
  const fixtures = db
    .prepare(`
      SELECT f.*, t.name AS tournament_name,
             hp.gaming_username AS home_username, hp.avatar_url AS home_avatar,
             ap.gaming_username AS away_username, ap.avatar_url AS away_avatar,
             omr.home_score AS official_home_score, omr.away_score AS official_away_score, omr.is_walkover
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      LEFT JOIN official_match_results omr ON omr.fixture_id = f.id
      ORDER BY f.id DESC
    `)
    .all();
  res.json({ fixtures });
});

adminRouter.post('/fixtures', (req: AuthedRequest, res) => {
  const tournamentId = Number(req.body?.tournamentId);
  const homePlayerId = Number(req.body?.homePlayerId);
  const awayPlayerId = Number(req.body?.awayPlayerId);
  const stage = sanitizeText(req.body?.stage, 60) || 'Matchday';
  const groupName = sanitizeText(req.body?.groupName, 40);
  const scheduledDate = sanitizeText(req.body?.scheduledDate, 30);
  const scheduledTime = sanitizeText(req.body?.scheduledTime, 30) || '19:00 UTC';

  if (!tournamentId || !homePlayerId || !awayPlayerId || homePlayerId === awayPlayerId || !scheduledDate) {
    res.status(400).json({ error: 'Valid tournament, two distinct players, and date are required.' });
    return;
  }

  const db = getDb();
  const home = db.prepare('SELECT user_id, gaming_username FROM player_profiles WHERE id = ?').get(homePlayerId) as any;
  const away = db.prepare('SELECT user_id, gaming_username FROM player_profiles WHERE id = ?').get(awayPlayerId) as any;
  const tourney = db.prepare('SELECT name FROM tournaments WHERE id = ?').get(tournamentId) as any;

  if (!home || !away || !tourney) {
    res.status(404).json({ error: 'Tournament or player not found.' });
    return;
  }

  const info = db
    .prepare(`
      INSERT INTO fixtures (tournament_id, home_player_id, away_player_id, stage, group_name, scheduled_date, scheduled_time, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?)
    `)
    .run(tournamentId, homePlayerId, awayPlayerId, stage, groupName, scheduledDate, scheduledTime, req.auth!.userId);
  const fixtureId = Number(info.lastInsertRowid);

  createNotification({
    userId: home.user_id,
    category: 'fixture',
    title: 'New Fixture Available',
    message: `New fixture available. Check your upcoming match vs ${away.gaming_username} (${scheduledDate}).`,
    linkView: 'fixtures',
    linkId: fixtureId,
  });
  createNotification({
    userId: away.user_id,
    category: 'fixture',
    title: 'New Fixture Available',
    message: `New fixture available. Check your upcoming match vs ${home.gaming_username} (${scheduledDate}).`,
    linkView: 'fixtures',
    linkId: fixtureId,
  });

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'FIXTURE_CREATED',
    affectedTable: 'fixtures',
    affectedRecordId: fixtureId,
    reason: `${home.gaming_username} vs ${away.gaming_username} (${tourney.name})`,
    ipAddress: req.ip || '',
  });

  void postFixtureToGroup(fixtureId);

  res.status(201).json({ fixtureId, message: 'Official fixture created.' });
});

adminRouter.patch('/fixtures/:id', (req: AuthedRequest, res) => {
  const fixtureId = Number(req.params.id);
  const db = getDb();
  const fixture = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(fixtureId) as any;
  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }

  const status = sanitizeText(req.body?.status, 30) || fixture.status;
  const scheduledDate = sanitizeText(req.body?.scheduledDate, 30) || fixture.scheduled_date;
  const scheduledTime = sanitizeText(req.body?.scheduledTime, 30) || fixture.scheduled_time;
  const stage = sanitizeText(req.body?.stage, 60) || fixture.stage;
  const reason = sanitizeText(req.body?.reason, 300);

  db.prepare(`
    UPDATE fixtures
    SET status = ?, scheduled_date = ?, scheduled_time = ?, stage = ?, rescheduled_reason = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, scheduledDate, scheduledTime, stage, reason || fixture.rescheduled_reason, fixtureId);

  if (status === 'cancelled' || status === 'postponed' || scheduledDate !== fixture.scheduled_date) {
    const players = db
      .prepare('SELECT user_id FROM player_profiles WHERE id IN (?, ?)')
      .all(fixture.home_player_id, fixture.away_player_id) as { user_id: number }[];
    for (const p of players) {
      createNotification({
        userId: p.user_id,
        category: 'fixture',
        title: `Fixture ${status === 'cancelled' ? 'Cancelled' : 'Updated'}`,
        message: `Your match schedule was updated to ${scheduledDate} ${scheduledTime} (${status}).`,
        linkView: 'fixtures',
        linkId: fixtureId,
      });
    }
    void postFixtureStatusUpdateToGroup(fixtureId, status, scheduledDate, scheduledTime, reason);
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'FIXTURE_UPDATED',
    affectedTable: 'fixtures',
    affectedRecordId: fixtureId,
    reason: reason || `Status: ${status}, Schedule: ${scheduledDate} ${scheduledTime}`,
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Fixture updated.' });
});

// 6. Match Result Submissions Review (Side-by-side comparison)
adminRouter.get('/submissions', (_req, res) => {
  const db = getDb();
  const submissions = db
    .prepare(`
      SELECT rs.*, t.name AS tournament_name, f.tournament_id, f.stage, f.status AS fixture_status,
             hp.id AS home_player_id, hp.gaming_username AS home_username,
             ap.id AS away_player_id, ap.gaming_username AS away_username,
             sp.gaming_username AS submitted_by_username
      FROM result_submissions rs
      JOIN fixtures f ON f.id = rs.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      JOIN player_profiles sp ON sp.id = rs.submitted_by_player_id
      ORDER BY CASE rs.status WHEN 'pending' THEN 0 ELSE 1 END, rs.created_at DESC
    `)
    .all();
  res.json({ submissions });
});

adminRouter.post('/submissions/:id/review', (req: AuthedRequest, res) => {
  const submissionId = Number(req.params.id);
  const decision = sanitizeText(req.body?.decision, 30); // approve | reject | request_evidence
  const reviewNotes = sanitizeText(req.body?.reviewNotes, 400);
  const overrideHome = req.body?.homeScore !== undefined ? Number(req.body.homeScore) : null;
  const overrideAway = req.body?.awayScore !== undefined ? Number(req.body.awayScore) : null;

  const db = getDb();
  const sub = db
    .prepare(`
      SELECT rs.*, f.tournament_id, f.home_player_id, f.away_player_id,
             hp.user_id AS home_user_id, ap.user_id AS away_user_id, sp.user_id AS submitter_user_id
      FROM result_submissions rs
      JOIN fixtures f ON f.id = rs.fixture_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      JOIN player_profiles sp ON sp.id = rs.submitted_by_player_id
      WHERE rs.id = ?
    `)
    .get(submissionId) as any;

  if (!sub) {
    res.status(404).json({ error: 'Submission not found.' });
    return;
  }

  if (decision === 'approve') {
    const finalHome = overrideHome !== null && Number.isInteger(overrideHome) ? overrideHome : sub.home_score;
    const finalAway = overrideAway !== null && Number.isInteger(overrideAway) ? overrideAway : sub.away_score;
    const winnerId = finalHome > finalAway ? sub.home_player_id : finalAway > finalHome ? sub.away_player_id : null;

    withTransaction((tx) => {
      const prevOfficial = tx
        .prepare('SELECT home_score, away_score FROM official_match_results WHERE fixture_id = ?')
        .get(sub.fixture_id) as { home_score: number; away_score: number } | undefined;

      tx.prepare(`
        UPDATE result_submissions
        SET status = 'approved', reviewed_by = ?, review_notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(req.auth!.userId, reviewNotes, submissionId);

      // Mark any other pending submissions for this fixture as reviewed
      tx.prepare(`
        UPDATE result_submissions
        SET status = 'approved', reviewed_by = ?, updated_at = datetime('now')
        WHERE fixture_id = ? AND status = 'pending' AND id != ? AND home_score = ? AND away_score = ?
      `).run(req.auth!.userId, sub.fixture_id, submissionId, finalHome, finalAway);

      tx.prepare(`
        INSERT INTO official_match_results (fixture_id, home_score, away_score, winner_player_id, is_walkover, approved_by_admin_id)
        VALUES (?, ?, ?, ?, 0, ?)
        ON CONFLICT(fixture_id) DO UPDATE SET
          home_score = excluded.home_score,
          away_score = excluded.away_score,
          winner_player_id = excluded.winner_player_id,
          approved_by_admin_id = excluded.approved_by_admin_id,
          updated_at = datetime('now')
      `).run(sub.fixture_id, finalHome, finalAway, winnerId, req.auth!.userId);

      tx.prepare(`UPDATE fixtures SET status = 'completed', updated_at = datetime('now') WHERE id = ?`).run(sub.fixture_id);

      tx.prepare(`
        INSERT INTO score_audit_trail (
          fixture_id, admin_user_id, admin_identifier, previous_home_score, previous_away_score,
          new_home_score, new_away_score, action_type, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sub.fixture_id,
        req.auth!.userId,
        req.auth!.adminIdentifier!,
        prevOfficial?.home_score ?? null,
        prevOfficial?.away_score ?? null,
        finalHome,
        finalAway,
        prevOfficial ? 'update' : 'approve_submission',
        reviewNotes || `Approved submission #${submissionId}`
      );
    });

    recalculateLeaderboards(sub.tournament_id);

    for (const uId of [sub.home_user_id, sub.away_user_id]) {
      createNotification({
        userId: uId,
        category: 'result_approved',
        title: 'Match Result Approved',
        message: 'Match result approved. Your statistics have been updated.',
        linkView: 'results',
        linkId: sub.fixture_id,
      });
    }

    recordAuditLog({
      actorUserId: req.auth!.userId,
      actorIdentifier: req.auth!.adminIdentifier!,
      actorRole: 'administrator',
      action: 'RESULT_SUBMISSION_APPROVED',
      affectedTable: 'official_match_results',
      affectedRecordId: sub.fixture_id,
      reason: reviewNotes || `Approved ${finalHome}-${finalAway}`,
      ipAddress: req.ip || '',
    });

    void postOfficialResultToGroup(sub.fixture_id);

    res.json({ message: 'Match result approved and official standings updated.' });
    return;
  }

  if (decision === 'reject' || decision === 'request_evidence') {
    const nextStatus = decision === 'reject' ? 'rejected' : 'more_evidence_requested';
    withTransaction((tx) => {
      tx.prepare(`
        UPDATE result_submissions
        SET status = ?, reviewed_by = ?, review_notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(nextStatus, req.auth!.userId, reviewNotes, submissionId);

      tx.prepare(`
        UPDATE fixtures SET status = 'under_review', updated_at = datetime('now')
        WHERE id = ? AND status != 'completed'
      `).run(sub.fixture_id);
    });

    createNotification({
      userId: sub.submitter_user_id,
      category: 'result_rejected',
      title: decision === 'reject' ? 'Match Result Rejected' : 'Additional Evidence Requested',
      message:
        decision === 'reject'
          ? `Your submitted match result was rejected. Check the review details.${reviewNotes ? ` (${reviewNotes})` : ''}`
          : `Administrator requested additional match evidence.${reviewNotes ? ` (${reviewNotes})` : ''}`,
      linkView: 'dashboard',
      linkId: sub.fixture_id,
    });

    recordAuditLog({
      actorUserId: req.auth!.userId,
      actorIdentifier: req.auth!.adminIdentifier!,
      actorRole: 'administrator',
      action: decision === 'reject' ? 'RESULT_SUBMISSION_REJECTED' : 'EVIDENCE_REQUESTED',
      affectedTable: 'result_submissions',
      affectedRecordId: submissionId,
      reason: reviewNotes || 'Review action',
      ipAddress: req.ip || '',
    });

    res.json({ message: 'Submission status updated.' });
    return;
  }

  res.status(400).json({ error: 'Invalid review decision.' });
});

// 7. Direct Official Score Management (ONLY ADMIN)
adminRouter.post('/scores/:fixtureId', (req: AuthedRequest, res) => {
  const fixtureId = Number(req.params.fixtureId);
  const homeScore = Number(req.body?.homeScore);
  const awayScore = Number(req.body?.awayScore);
  const isWalkover = req.body?.isWalkover ? 1 : 0;
  const reason = sanitizeText(req.body?.reason, 400);

  if (!Number.isInteger(fixtureId) || fixtureId <= 0) {
    res.status(400).json({ error: 'Invalid fixture ID.' });
    return;
  }
  if (!Number.isInteger(homeScore) || homeScore < 0 || homeScore > 99 || !Number.isInteger(awayScore) || awayScore < 0 || awayScore > 99) {
    res.status(400).json({ error: 'Valid scores (0-99) are required.' });
    return;
  }
  if (!reason || reason.length < 3) {
    res.status(400).json({ error: 'An explicit audit reason is required for every official score entry or edit.' });
    return;
  }

  const db = getDb();
  const fixture = db
    .prepare(`
      SELECT f.*, hp.user_id AS home_user_id, ap.user_id AS away_user_id
      FROM fixtures f
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.id = ?
    `)
    .get(fixtureId) as any;

  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }

  const winnerId = homeScore > awayScore ? fixture.home_player_id : awayScore > homeScore ? fixture.away_player_id : null;

  withTransaction((tx) => {
    const prev = tx
      .prepare('SELECT home_score, away_score FROM official_match_results WHERE fixture_id = ?')
      .get(fixtureId) as { home_score: number; away_score: number } | undefined;

    tx.prepare(`
      INSERT INTO official_match_results (fixture_id, home_score, away_score, winner_player_id, is_walkover, approved_by_admin_id)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(fixture_id) DO UPDATE SET
        home_score = excluded.home_score,
        away_score = excluded.away_score,
        winner_player_id = excluded.winner_player_id,
        is_walkover = excluded.is_walkover,
        approved_by_admin_id = excluded.approved_by_admin_id,
        updated_at = datetime('now')
    `).run(fixtureId, homeScore, awayScore, winnerId, isWalkover, req.auth!.userId);

    tx.prepare(`UPDATE fixtures SET status = 'completed', updated_at = datetime('now') WHERE id = ?`).run(fixtureId);

    tx.prepare(`
      INSERT INTO score_audit_trail (
        fixture_id, admin_user_id, admin_identifier, previous_home_score, previous_away_score,
        new_home_score, new_away_score, action_type, reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      fixtureId,
      req.auth!.userId,
      req.auth!.adminIdentifier!,
      prev?.home_score ?? null,
      prev?.away_score ?? null,
      homeScore,
      awayScore,
      prev ? 'edit' : 'create',
      reason
    );
  });

  recalculateLeaderboards(fixture.tournament_id);

  for (const uId of [fixture.home_user_id, fixture.away_user_id]) {
    createNotification({
      userId: uId,
      category: 'result_approved',
      title: 'Official Score Recorded',
      message: `Official match score updated (${homeScore} - ${awayScore}). Standings have been recalculated.`,
      linkView: 'results',
      linkId: fixtureId,
    });
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'OFFICIAL_SCORE_SAVED',
    affectedTable: 'official_match_results',
    affectedRecordId: fixtureId,
    reason,
    metadata: { homeScore, awayScore, isWalkover },
    ipAddress: req.ip || '',
  });

  void postOfficialResultToGroup(fixtureId);

  res.json({ message: 'Official match score saved and leaderboards recalculated.' });
});

adminRouter.post('/scores/:fixtureId/reopen', (req: AuthedRequest, res) => {
  const fixtureId = Number(req.params.fixtureId);
  const reason = sanitizeText(req.body?.reason, 300) || 'Match reopened by administrator';
  const db = getDb();
  const fixture = db.prepare('SELECT tournament_id FROM fixtures WHERE id = ?').get(fixtureId) as { tournament_id: number } | undefined;
  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }

  withTransaction((tx) => {
    const prev = tx.prepare('SELECT home_score, away_score FROM official_match_results WHERE fixture_id = ?').get(fixtureId) as
      | { home_score: number; away_score: number }
      | undefined;
    tx.prepare(`UPDATE fixtures SET status = 'under_review', updated_at = datetime('now') WHERE id = ?`).run(fixtureId);
    if (prev) {
      tx.prepare(`
        INSERT INTO score_audit_trail (
          fixture_id, admin_user_id, admin_identifier, previous_home_score, previous_away_score,
          new_home_score, new_away_score, action_type, reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'reopen', ?)
      `).run(fixtureId, req.auth!.userId, req.auth!.adminIdentifier!, prev.home_score, prev.away_score, prev.home_score, prev.away_score, reason);
    }
  });

  recalculateLeaderboards(fixture.tournament_id);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'MATCH_REOPENED',
    affectedTable: 'fixtures',
    affectedRecordId: fixtureId,
    reason,
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Match reopened and excluded from official standings until re-approved.' });
});

adminRouter.delete('/scores/:fixtureId', (req: AuthedRequest, res) => {
  const fixtureId = Number(req.params.fixtureId);
  const reason = sanitizeText(req.body?.reason, 300) || 'Incorrect official score record removed';
  const db = getDb();
  const fixture = db.prepare('SELECT tournament_id FROM fixtures WHERE id = ?').get(fixtureId) as { tournament_id: number } | undefined;
  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }

  withTransaction((tx) => {
    const prev = tx.prepare('SELECT home_score, away_score FROM official_match_results WHERE fixture_id = ?').get(fixtureId) as
      | { home_score: number; away_score: number }
      | undefined;
    tx.prepare('DELETE FROM official_match_results WHERE fixture_id = ?').run(fixtureId);
    tx.prepare(`UPDATE fixtures SET status = 'awaiting_result', updated_at = datetime('now') WHERE id = ?`).run(fixtureId);
    if (prev) {
      tx.prepare(`
        INSERT INTO score_audit_trail (
          fixture_id, admin_user_id, admin_identifier, previous_home_score, previous_away_score,
          new_home_score, new_away_score, action_type, reason
        ) VALUES (?, ?, ?, ?, ?, NULL, NULL, 'delete', ?)
      `).run(fixtureId, req.auth!.userId, req.auth!.adminIdentifier!, prev.home_score, prev.away_score, reason);
    }
  });

  recalculateLeaderboards(fixture.tournament_id);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'OFFICIAL_SCORE_DELETED',
    affectedTable: 'official_match_results',
    affectedRecordId: fixtureId,
    reason,
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Official score deleted and standings recalculated.' });
});

adminRouter.get('/score-audit-trail', (_req, res) => {
  const db = getDb();
  const trail = db
    .prepare(`
      SELECT sat.*, t.name AS tournament_name, f.stage,
             hp.gaming_username AS home_username, ap.gaming_username AS away_username
      FROM score_audit_trail sat
      JOIN fixtures f ON f.id = sat.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      ORDER BY sat.id DESC
      LIMIT 100
    `)
    .all();
  res.json({ trail });
});

// 8. Dispute Resolution
adminRouter.get('/disputes', (_req, res) => {
  const db = getDb();
  const disputes = db
    .prepare(`
      SELECT d.*, t.name AS tournament_name, f.stage,
             sp.gaming_username AS submitted_by_username,
             op.gaming_username AS opponent_username
      FROM disputes d
      JOIN fixtures f ON f.id = d.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles sp ON sp.id = d.submitted_by_player_id
      JOIN player_profiles op ON op.id = d.opponent_player_id
      ORDER BY CASE d.status WHEN 'pending' THEN 0 WHEN 'under_investigation' THEN 1 ELSE 2 END, d.created_at DESC
    `)
    .all();
  res.json({ disputes });
});

adminRouter.patch('/disputes/:id', (req: AuthedRequest, res) => {
  const disputeId = Number(req.params.id);
  const status = sanitizeText(req.body?.status, 40);
  const adminDecision = sanitizeText(req.body?.adminDecision, 600);
  const validStatuses = ['pending', 'under_investigation', 'more_evidence_requested', 'resolved', 'rejected'];
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Invalid dispute status.' });
    return;
  }

  const db = getDb();
  const dispute = db
    .prepare(`
      SELECT d.*, sp.user_id AS submitter_user_id, op.user_id AS opponent_user_id
      FROM disputes d
      JOIN player_profiles sp ON sp.id = d.submitted_by_player_id
      JOIN player_profiles op ON op.id = d.opponent_player_id
      WHERE d.id = ?
    `)
    .get(disputeId) as any;

  if (!dispute) {
    res.status(404).json({ error: 'Dispute not found.' });
    return;
  }

  db.prepare(`
    UPDATE disputes
    SET status = ?, admin_decision = ?, resolved_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, adminDecision, req.auth!.userId, disputeId);

  for (const uId of [dispute.submitter_user_id, dispute.opponent_user_id]) {
    createNotification({
      userId: uId,
      category: 'dispute_update',
      title: 'Match Dispute Updated',
      message: `Your match dispute has been updated (${status.replace(/_/g, ' ')}).${adminDecision ? ` Decision: ${adminDecision}` : ''}`,
      linkView: 'dashboard',
      linkId: disputeId,
    });
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'DISPUTE_UPDATED',
    affectedTable: 'disputes',
    affectedRecordId: disputeId,
    reason: `${status}: ${adminDecision}`,
    ipAddress: req.ip || '',
  });

  if (status === 'resolved' || status === 'rejected' || status === 'more_evidence_requested') {
    void postDisputeResolutionToGroup(disputeId, status, adminDecision);
  }

  res.json({ message: 'Dispute updated and players notified.' });
});

// 9. Leaderboard Management
adminRouter.post('/leaderboard/adjust', (req: AuthedRequest, res) => {
  const playerId = Number(req.body?.playerId);
  const tournamentId = req.body?.tournamentId ? Number(req.body.tournamentId) : null;
  const adjustment = Number(req.body?.adjustment);
  const reason = sanitizeText(req.body?.reason, 300);

  if (!Number.isInteger(playerId) || !Number.isInteger(adjustment) || !reason) {
    res.status(400).json({ error: 'Player ID, integer point adjustment, and reason are required.' });
    return;
  }

  const scopeKey = tournamentId ? `tournament:${tournamentId}` : 'global';
  const db = getDb();
  db.prepare(`
    INSERT INTO leaderboard_entries (scope_key, tournament_id, player_id, manual_adjustment, adjustment_reason, updated_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(scope_key, player_id) DO UPDATE SET
      manual_adjustment = excluded.manual_adjustment,
      adjustment_reason = excluded.adjustment_reason,
      updated_at = datetime('now')
  `).run(scopeKey, tournamentId, playerId, adjustment, reason);

  recalculateLeaderboards(tournamentId);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'LEADERBOARD_ADJUSTMENT',
    affectedTable: 'leaderboard_entries',
    affectedRecordId: `${scopeKey}:${playerId}`,
    reason: `Adjustment ${adjustment >= 0 ? `+${adjustment}` : adjustment}: ${reason}`,
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Leaderboard adjustment applied.', leaderboard: getSortedLeaderboard(tournamentId) });
});

// 10. Hall of Fame & Achievements
adminRouter.post('/hall-of-fame', (req: AuthedRequest, res) => {
  const tournamentId = req.body?.tournamentId ? Number(req.body.tournamentId) : null;
  const tournamentName = sanitizeText(req.body?.tournamentName, 120);
  const seasonLabel = sanitizeText(req.body?.seasonLabel, 60);
  const championPlayerId = Number(req.body?.championPlayerId);
  const runnerUpPlayerId = req.body?.runnerUpPlayerId ? Number(req.body.runnerUpPlayerId) : null;
  const trophyTitle = sanitizeText(req.body?.trophyTitle, 120);
  const recordNotes = sanitizeText(req.body?.recordNotes, 500);
  const finalScore = sanitizeText(req.body?.finalScore, 30);

  if (!tournamentName || !seasonLabel || !championPlayerId || !trophyTitle) {
    res.status(400).json({ error: 'Tournament name, season, champion, and trophy title are required.' });
    return;
  }

  const db = getDb();
  const champ = db.prepare('SELECT user_id, gaming_username FROM player_profiles WHERE id = ?').get(championPlayerId) as any;
  if (!champ) {
    res.status(404).json({ error: 'Champion player not found.' });
    return;
  }

  const info = withTransaction((tx) => {
    const hRes = tx
      .prepare(`
        INSERT INTO hall_of_fame (
          tournament_id, tournament_name, season_label, champion_player_id, runner_up_player_id,
          trophy_title, record_notes, final_score, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        tournamentId,
        tournamentName,
        seasonLabel,
        championPlayerId,
        runnerUpPlayerId,
        trophyTitle,
        recordNotes,
        finalScore,
        req.auth!.userId
      );

    tx.prepare(`
      INSERT INTO achievements (player_id, title, description, badge_type, tournament_id, awarded_by)
      VALUES (?, ?, ?, 'trophy', ?, ?)
    `).run(championPlayerId, trophyTitle, `Champion of ${tournamentName} (${seasonLabel})`, tournamentId, req.auth!.userId);

    return Number(hRes.lastInsertRowid);
  });

  createNotification({
    userId: champ.user_id,
    category: 'achievement',
    title: 'Hall of Fame Induction',
    message: `Congratulations! You have been inducted into the NEXTGEN ESPORTS Hall of Fame (${trophyTitle}).`,
    linkView: 'hall-of-fame',
    linkId: info,
  });

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'HALL_OF_FAME_ADDED',
    affectedTable: 'hall_of_fame',
    affectedRecordId: info,
    reason: `${champ.gaming_username} crowned in ${tournamentName}`,
    ipAddress: req.ip || '',
  });

  void postHallOfFameToGroup(info);

  res.status(201).json({ id: info, message: 'Hall of Fame entry recorded.' });
});

adminRouter.delete('/hall-of-fame/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM hall_of_fame WHERE id = ?').run(id);
  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'HALL_OF_FAME_REMOVED',
    affectedTable: 'hall_of_fame',
    affectedRecordId: id,
    reason: 'Administrator removed Hall of Fame entry',
    ipAddress: req.ip || '',
  });
  res.json({ message: 'Entry removed.' });
});

// 11. Announcements & Notices
adminRouter.post('/announcements', (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 150);
  const content = sanitizeText(req.body?.content, 2000);
  const category = sanitizeText(req.body?.category, 30) || 'announcement';
  const isPinned = req.body?.isPinned ? 1 : 0;

  if (!title || !content || !['announcement', 'news', 'notice', 'banner'].includes(category)) {
    res.status(400).json({ error: 'Valid announcement title, content, and category are required.' });
    return;
  }

  const db = getDb();
  const info = db
    .prepare(`INSERT INTO announcements (title, content, category, is_pinned, published_by) VALUES (?, ?, ?, ?, ?)`)
    .run(title, content, category, isPinned, req.auth!.userId);
  const aId = Number(info.lastInsertRowid);

  notifyAllActivePlayers('announcement', title, content.slice(0, 180), 'home', aId, `ann_${aId}`);

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'ANNOUNCEMENT_PUBLISHED',
    affectedTable: 'announcements',
    affectedRecordId: aId,
    reason: title,
    ipAddress: req.ip || '',
  });

  void postAnnouncementToGroup(title, content, category);

  res.status(201).json({ id: aId, message: 'Announcement published.' });
});

adminRouter.delete('/announcements/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const db = getDb();
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  res.json({ message: 'Announcement deleted.' });
});

// 12. Admin Notification Broadcast
adminRouter.post('/notifications/broadcast', (req: AuthedRequest, res) => {
  const title = sanitizeText(req.body?.title, 120);
  const message = sanitizeText(req.body?.message, 500);
  const targetPlayerId = req.body?.playerId ? Number(req.body.playerId) : null;

  if (!title || !message) {
    res.status(400).json({ error: 'Title and message are required.' });
    return;
  }

  const db = getDb();
  if (targetPlayerId) {
    const p = db.prepare('SELECT user_id FROM player_profiles WHERE id = ?').get(targetPlayerId) as { user_id: number } | undefined;
    if (!p) {
      res.status(404).json({ error: 'Target player not found.' });
      return;
    }
    createNotification({
      userId: p.user_id,
      category: 'admin_notice',
      title,
      message,
      linkView: 'notifications',
    });
  } else {
    notifyAllActivePlayers('admin_notice', title, message, 'notifications', null, `admin_broadcast_${Date.now()}`);
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'ADMIN_NOTIFICATION_SENT',
    affectedTable: 'notifications',
    affectedRecordId: targetPlayerId ?? 'all',
    reason: title,
    ipAddress: req.ip || '',
  });

  res.status(201).json({ message: 'Notification dispatched.' });
});

// 13. Tournament Rules Management
adminRouter.post('/rules', (req: AuthedRequest, res) => {
  const version = sanitizeText(req.body?.version, 20);
  const title = sanitizeText(req.body?.title, 150) || 'Official NEXTGEN ESPORTS Rules';
  const tournamentId = req.body?.tournamentId ? Number(req.body.tournamentId) : null;
  const rulesList = Array.isArray(req.body?.rules)
    ? req.body.rules.map((r: unknown) => sanitizeText(r, 400)).filter(Boolean)
    : [];

  if (!version || rulesList.length === 0) {
    res.status(400).json({ error: 'Rules version label and at least one rule are required.' });
    return;
  }

  const db = getDb();
  try {
    withTransaction((tx) => {
      tx.prepare(`
        INSERT INTO tournament_rules (version, tournament_id, title, content_json, is_published, published_by)
        VALUES (?, ?, ?, ?, 1, ?)
      `).run(version, tournamentId, title, JSON.stringify(rulesList), req.auth!.userId);

      if (!tournamentId) {
        tx.prepare(`
          INSERT INTO system_settings (key, value, updated_at) VALUES ('active_rules_version', ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
        `).run(version);
      }
    });
  } catch {
    res.status(409).json({ error: `Rules version "${version}" already exists.` });
    return;
  }

  notifyAllActivePlayers(
    'admin_notice',
    'Tournament Rules Updated',
    `Official rules ${version} have been published. Please review them in the Rules section.`,
    'rules',
    null,
    `rules_${version}`
  );

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'RULES_PUBLISHED',
    affectedTable: 'tournament_rules',
    affectedRecordId: version,
    reason: title,
    ipAddress: req.ip || '',
  });

  res.status(201).json({ message: `Rules ${version} published.` });
});

// 14. Website Settings
adminRouter.get('/settings', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM system_settings').all() as { key: string; value: string }[];
  const settings: Record<string, string> = {};
  for (const r of rows) settings[r.key] = r.value;
  res.json({ settings });
});

adminRouter.patch('/settings', (req: AuthedRequest, res) => {
  const allowedKeys = [
    'site_name',
    'slogan',
    'contact_whatsapp',
    'contact_email',
    'hero_headline',
    'hero_subheadline',
    'whatsapp_group_url',
  ];
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  for (const k of allowedKeys) {
    if (typeof req.body?.[k] === 'string') {
      stmt.run(k, sanitizeText(req.body[k], 300));
    }
  }

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'WEBSITE_SETTINGS_UPDATED',
    affectedTable: 'system_settings',
    affectedRecordId: 'global',
    reason: 'Updated website branding/contact configuration',
    ipAddress: req.ip || '',
  });

  res.json({ message: 'Website settings saved.' });
});

// 15. Optional Two-Factor Authentication Configuration
adminRouter.post('/security/2fa/setup', (req: AuthedRequest, res) => {
  const secretHex = crypto.randomBytes(20).toString('hex');
  const db = getDb();
  db.prepare('UPDATE administrator_accounts SET two_factor_secret = ? WHERE user_id = ?').run(secretHex, req.auth!.userId);
  res.json({
    secretHex,
    message: 'Use this hex secret in a TOTP authenticator or verify to activate 2FA.',
  });
});

adminRouter.post('/security/2fa/toggle', (req: AuthedRequest, res) => {
  const enabled = req.body?.enabled ? 1 : 0;
  const db = getDb();
  db.prepare('UPDATE administrator_accounts SET two_factor_enabled = ? WHERE user_id = ?').run(enabled, req.auth!.userId);
  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: enabled ? 'ADMIN_2FA_ENABLED' : 'ADMIN_2FA_DISABLED',
    affectedTable: 'administrator_accounts',
    affectedRecordId: req.auth!.adminIdentifier!,
    reason: 'Administrator security setting updated',
    ipAddress: req.ip || '',
  });
  res.json({ twoFactorEnabled: Boolean(enabled) });
});

// 16. Activity Logs
adminRouter.get('/audit-logs', (_req, res) => {
  const db = getDb();
  const logs = db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200`).all();
  res.json({ logs });
});

// 17. Node.js WhatsApp Pairing-Code Bot Management
adminRouter.get('/whatsapp-bot/status', (_req, res) => {
  res.json({ bot: getWhatsappBotStatus() });
});

adminRouter.post('/whatsapp-bot/pair', async (req: AuthedRequest, res) => {
  const phoneNumber = sanitizeText(req.body?.phoneNumber, 30) || req.auth!.adminIdentifier!;
  try {
    const bot = await requestWhatsappBotPairing(phoneNumber);
    recordAuditLog({
      actorUserId: req.auth!.userId,
      actorIdentifier: req.auth!.adminIdentifier!,
      actorRole: 'administrator',
      action: 'WHATSAPP_BOT_PAIRING_GENERATED',
      affectedTable: 'system_settings',
      affectedRecordId: 'whatsapp_bot',
      reason: `Generated pairing code for ${bot.pairingPhone}`,
      ipAddress: req.ip || '',
    });
    res.json({
      bot,
      message: `Pairing code ${bot.pairingCode} generated. Enter it in WhatsApp > Linked Devices > Link with phone number instead.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to generate WhatsApp pairing code.' });
  }
});

adminRouter.post('/whatsapp-bot/test', async (req: AuthedRequest, res) => {
  const phoneNumber = sanitizeText(req.body?.phoneNumber, 30);
  const message =
    sanitizeText(req.body?.message, 300) ||
    'NEXTGEN ESPORTS WhatsApp Bot test message: Automated verification delivery is active.';
  if (!phoneNumber) {
    res.status(400).json({ error: 'Recipient WhatsApp phone number is required.' });
    return;
  }
  const result = await sendWhatsappBotText(phoneNumber, message);
  if (!result.sent) {
    res.status(400).json({ error: result.reason || 'Failed to send test WhatsApp message.' });
    return;
  }
  res.json({ message: `Test message delivered via WhatsApp Bot to ${phoneNumber}.` });
});

adminRouter.post('/whatsapp-bot/disconnect', async (req: AuthedRequest, res) => {
  const bot = await disconnectWhatsappBot();
  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'WHATSAPP_BOT_DISCONNECTED',
    affectedTable: 'system_settings',
    affectedRecordId: 'whatsapp_bot',
    reason: 'Administrator disconnected and unlinked WhatsApp Bot session',
    ipAddress: req.ip || '',
  });
  res.json({ bot, message: 'WhatsApp Bot disconnected and unlinked.' });
});

adminRouter.get('/whatsapp-bot/groups', async (_req, res) => {
  const config = getWhatsappGroupConfig();
  let groups: Array<{ jid: string; subject: string; participantCount: number }> = [];
  if (getWhatsappBotStatus().status === 'connected') {
    try {
      groups = await listJoinedWhatsappGroups();
    } catch {
      groups = [];
    }
  }
  res.json({ config, groups });
});

adminRouter.post('/whatsapp-bot/group', async (req: AuthedRequest, res) => {
  const inviteUrl = typeof req.body?.inviteUrl === 'string' ? req.body.inviteUrl.trim() : '';
  let groupJid = sanitizeText(req.body?.groupJid, 80);
  let groupName = sanitizeText(req.body?.groupName, 120);

  if (inviteUrl && !groupJid) {
    try {
      const resolved = await resolveAndJoinGroupFromInvite(inviteUrl);
      groupJid = resolved.jid;
      groupName = resolved.subject;
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to resolve WhatsApp group invite link.' });
      return;
    }
  }

  if (groupJid && !groupJid.endsWith('@g.us')) {
    res.status(400).json({ error: 'Invalid WhatsApp group JID (must end with @g.us).' });
    return;
  }

  const updated = saveWhatsappGroupConfig({
    ...(groupJid ? { groupJid } : {}),
    ...(groupName ? { groupName } : {}),
    ...(inviteUrl ? { inviteUrl } : {}),
    ...(typeof req.body?.autoResults === 'boolean' ? { autoResults: req.body.autoResults } : {}),
    ...(typeof req.body?.autoApprovals === 'boolean' ? { autoApprovals: req.body.autoApprovals } : {}),
    ...(typeof req.body?.autoDisputes === 'boolean' ? { autoDisputes: req.body.autoDisputes } : {}),
    ...(typeof req.body?.autoFixtures === 'boolean' ? { autoFixtures: req.body.autoFixtures } : {}),
    ...(typeof req.body?.autoAnnouncements === 'boolean'
      ? { autoAnnouncements: req.body.autoAnnouncements }
      : {}),
  });

  recordAuditLog({
    actorUserId: req.auth!.userId,
    actorIdentifier: req.auth!.adminIdentifier!,
    actorRole: 'administrator',
    action: 'WHATSAPP_GROUP_CONFIG_UPDATED',
    affectedTable: 'system_settings',
    affectedRecordId: updated.groupJid || 'whatsapp_group',
    reason: `Configured WhatsApp Group updates (${updated.groupName || updated.groupJid || 'preferences only'})`,
    ipAddress: req.ip || '',
  });

  res.json({
    config: updated,
    message: updated.groupJid
      ? `WhatsApp group updates linked to ${updated.groupName || updated.groupJid}.`
      : 'WhatsApp group update settings saved.',
  });
});

adminRouter.post('/whatsapp-bot/group/test', async (_req, res) => {
  const config = getWhatsappGroupConfig();
  if (!config.groupJid) {
    res.status(400).json({ error: 'Select or link a target WhatsApp group first.' });
    return;
  }
  const result = await sendWhatsappGroupUpdate({
    groupJid: config.groupJid,
    text: `🤖 *NEXTGEN ESPORTS BOT CONNECTED*\nOfficial match result screenshots, player contacts, fixtures, and tournament updates will post directly here!`,
  });
  if (!result.sent) {
    res.status(400).json({ error: result.reason || 'Failed to send test message to WhatsApp group.' });
    return;
  }
  res.json({ message: `Test update posted to ${config.groupName || config.groupJid}.` });
});
