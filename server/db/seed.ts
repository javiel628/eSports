import { CONFIG } from '../config.ts';
import { getDb, withTransaction } from './connection.ts';
import { hashPassword } from '../utils/crypto.ts';

const INITIAL_RULES = [
  'Respect all players, administrators and officials.',
  'Cheating, exploiting glitches and unauthorized tools are prohibited.',
  'Players must use their registered gaming usernames.',
  'Players must attend matches at scheduled times.',
  'Players must communicate scheduling problems.',
  'Match results must be submitted honestly.',
  'Fake results, impersonation and fraudulent accounts are prohibited.',
  'Players must follow tournament-specific formats and deadlines.',
  'Disputes must be submitted through the official website.',
  'Administrators review evidence and make decisions under published rules.',
  'Serious or repeated violations may result in penalties or disqualification.',
];

export function seedDatabase(): void {
  const db = getDb();

  const existingAdmin = db
    .prepare('SELECT id FROM administrator_accounts WHERE admin_identifier = ?')
    .get(CONFIG.ADMIN_IDENTIFIER) as { id: number } | undefined;

  if (existingAdmin) {
    return;
  }

  withTransaction((tx) => {
    // 1. Seed essential platform system settings
    const settingsEntries: Array<[string, string]> = [
      ['site_name', 'NEXTGEN ESPORTS'],
      ['slogan', 'COMPETE. PLAY. DOMINATE.'],
      ['active_rules_version', 'v1.0'],
      ['contact_whatsapp', '+254112167030'],
      ['contact_email', 'support@nextgenesports.gg'],
      ['whatsapp_group_url', 'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2'],
      ['hero_banner_url', '/src/assets/images/hero_esports_arena_1796588483445.jpg'],
      ['hero_headline', 'International eFootball Competitive Circuit'],
      ['hero_subheadline', 'Verified brackets, administrator-certified match scores, and live global rankings.'],
    ];
    const settingStmt = tx.prepare(`INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)`);
    for (const [k, v] of settingsEntries) {
      settingStmt.run(k, v);
    }

    // 2. Seed private Administrator account (uses ADMIN_PASSWORD env or first-run claim)
    const adminPlaceholderHash = CONFIG.ADMIN_ENV_PASSWORD
      ? hashPassword(CONFIG.ADMIN_ENV_PASSWORD)
      : 'UNCLAIMED';
    const adminUserRes = tx
      .prepare(`INSERT INTO users (role, password_hash, status) VALUES ('administrator', ?, 'active')`)
      .run(adminPlaceholderHash);
    const adminUserId = Number(adminUserRes.lastInsertRowid);

    tx.prepare(`
      INSERT INTO administrator_accounts (user_id, admin_identifier, display_name, is_claimed)
      VALUES (?, ?, 'Tournament Commissioner', ?)
    `).run(adminUserId, CONFIG.ADMIN_IDENTIFIER, CONFIG.ADMIN_ENV_PASSWORD ? 1 : 0);

    // 3. Seed Initial Official Rules v1.0
    tx.prepare(`
      INSERT INTO tournament_rules (version, tournament_id, title, content_json, is_published, published_by)
      VALUES ('v1.0', NULL, 'Official NEXTGEN ESPORTS General Rules', ?, 1, ?)
    `).run(JSON.stringify(INITIAL_RULES), adminUserId);
  });
}
