import path from 'node:path';
import { getDb } from '../db/connection.ts';
import { createNotification } from './notificationService.ts';
import { resolveSafeUploadPath } from './uploadService.ts';
import {
  getWhatsappBotStatus,
  normalizeWhatsappDigits,
  onWhatsappBotConnected,
  resolveAndJoinGroupFromInvite,
  sendWhatsappGroupUpdate,
} from './whatsappBotService.ts';

export interface WhatsappGroupConfig {
  groupJid: string;
  groupName: string;
  inviteUrl: string;
  autoResults: boolean;
  autoApprovals: boolean;
  autoDisputes: boolean;
  autoFixtures: boolean;
  autoAnnouncements: boolean;
}

function getSetting(key: string, fallback = ''): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

function setSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, value);
}

export function getWhatsappGroupConfig(): WhatsappGroupConfig {
  return {
    groupJid: getSetting('whatsapp_group_jid', ''),
    groupName: getSetting('whatsapp_group_name', ''),
    inviteUrl: getSetting(
      'whatsapp_group_url',
      'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2'
    ),
    autoResults: getSetting('whatsapp_group_auto_results', '1') !== '0',
    autoApprovals: getSetting('whatsapp_group_auto_approvals', '1') !== '0',
    autoDisputes: getSetting('whatsapp_group_auto_disputes', '1') !== '0',
    autoFixtures: getSetting('whatsapp_group_auto_fixtures', '1') !== '0',
    autoAnnouncements: getSetting('whatsapp_group_auto_announcements', '1') !== '0',
  };
}

export function saveWhatsappGroupConfig(partial: Partial<WhatsappGroupConfig>): WhatsappGroupConfig {
  if (typeof partial.groupJid === 'string') setSetting('whatsapp_group_jid', partial.groupJid.trim());
  if (typeof partial.groupName === 'string') setSetting('whatsapp_group_name', partial.groupName.trim());
  if (typeof partial.inviteUrl === 'string' && partial.inviteUrl.trim()) {
    setSetting('whatsapp_group_url', partial.inviteUrl.trim());
  }
  if (typeof partial.autoResults === 'boolean') {
    setSetting('whatsapp_group_auto_results', partial.autoResults ? '1' : '0');
  }
  if (typeof partial.autoApprovals === 'boolean') {
    setSetting('whatsapp_group_auto_approvals', partial.autoApprovals ? '1' : '0');
  }
  if (typeof partial.autoDisputes === 'boolean') {
    setSetting('whatsapp_group_auto_disputes', partial.autoDisputes ? '1' : '0');
  }
  if (typeof partial.autoFixtures === 'boolean') {
    setSetting('whatsapp_group_auto_fixtures', partial.autoFixtures ? '1' : '0');
  }
  if (typeof partial.autoAnnouncements === 'boolean') {
    setSetting('whatsapp_group_auto_announcements', partial.autoAnnouncements ? '1' : '0');
  }
  return getWhatsappGroupConfig();
}

export async function autoLinkConfiguredWhatsappGroup(): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (cfg.groupJid && cfg.groupJid.endsWith('@g.us')) return;
  if (!cfg.inviteUrl) return;

  try {
    const resolved = await resolveAndJoinGroupFromInvite(cfg.inviteUrl);
    saveWhatsappGroupConfig({ groupJid: resolved.jid, groupName: resolved.subject });
    console.log(`NEXTGEN WhatsApp Bot linked target group: ${resolved.subject} (${resolved.jid})`);
  } catch {
    // Admin can select or link the group manually in Admin Dashboard
  }
}

onWhatsappBotConnected(() => {
  void autoLinkConfiguredWhatsappGroup();
});

function resolveUploadDiskPath(evidenceUrl?: string | null): string | null {
  if (!evidenceUrl || !evidenceUrl.startsWith('/api/uploads/')) return null;
  return resolveSafeUploadPath(path.basename(evidenceUrl));
}

function formatMentionTag(phone: string): string {
  const digits = normalizeWhatsappDigits(phone);
  return digits ? `@${digits}` : phone;
}

export async function postResultSubmissionToGroup(submissionId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoResults) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT rs.id, rs.home_score, rs.away_score, rs.evidence_url, rs.comments, rs.submitted_by_player_id,
             t.name AS tournament_name, f.stage,
             hp.id AS home_id, hp.gaming_username AS home_gaming, hp.whatsapp_username AS home_wa_name, hp.whatsapp_number AS home_phone,
             ap.id AS away_id, ap.gaming_username AS away_gaming, ap.whatsapp_username AS away_wa_name, ap.whatsapp_number AS away_phone
      FROM result_submissions rs
      JOIN fixtures f ON f.id = rs.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE rs.id = ?
    `)
    .get(submissionId) as any;

  if (!row) return;

  const submitterIsHome = Number(row.submitted_by_player_id) === Number(row.home_id);
  const sender = submitterIsHome
    ? { gaming: row.home_gaming, waName: row.home_wa_name, phone: row.home_phone }
    : { gaming: row.away_gaming, waName: row.away_wa_name, phone: row.away_phone };
  const opponent = submitterIsHome
    ? { gaming: row.away_gaming, waName: row.away_wa_name, phone: row.away_phone }
    : { gaming: row.home_gaming, waName: row.home_wa_name, phone: row.home_phone };

  const lines = [
    `📸 *NEW MATCH RESULT UPLOADED*`,
    `🏆 Tournament: *${row.tournament_name}*`,
    `⚔️ Stage: ${row.stage || 'Matchday'}`,
    `📊 Score Submitted: *${row.home_gaming} ${row.home_score} - ${row.away_score} ${row.away_gaming}*`,
    ``,
    `👤 Sender: *${sender.gaming}* (${sender.waName}) · ${formatMentionTag(sender.phone)} (${sender.phone})`,
    `🆚 Opponent: *${opponent.gaming}* (${opponent.waName}) · ${formatMentionTag(opponent.phone)} (${opponent.phone})`,
  ];

  if (row.comments) {
    lines.push(`📝 Notes: ${row.comments}`);
  }
  lines.push(`⏳ Status: *Waiting for Admin Approval*`);

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    imagePath: resolveUploadDiskPath(row.evidence_url),
    mentionPhones: [sender.phone, opponent.phone],
  });
}

export async function postOfficialResultToGroup(fixtureId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoApprovals) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT f.stage, t.name AS tournament_name,
             omr.home_score, omr.away_score, omr.is_walkover,
             hp.gaming_username AS home_gaming, hp.whatsapp_number AS home_phone,
             ap.gaming_username AS away_gaming, ap.whatsapp_number AS away_phone
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN official_match_results omr ON omr.fixture_id = f.id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.id = ?
    `)
    .get(fixtureId) as any;

  if (!row) return;

  const outcome =
    row.home_score > row.away_score
      ? `🏅 Winner: *${row.home_gaming}*`
      : row.away_score > row.home_score
      ? `🏅 Winner: *${row.away_gaming}*`
      : `🤝 Result: *Draw*`;

  const lines = [
    `✅ *OFFICIAL MATCH RESULT CONFIRMED*`,
    `🏆 Tournament: *${row.tournament_name}* (${row.stage || 'Matchday'})`,
    `⚽ Final Score: *${row.home_gaming} ${row.home_score} - ${row.away_score} ${row.away_gaming}*${row.is_walkover ? ' (Walkover)' : ''}`,
    outcome,
    `👥 Players: ${formatMentionTag(row.home_phone)} (${row.home_phone}) vs ${formatMentionTag(row.away_phone)} (${row.away_phone})`,
    `📈 Leaderboard standings have been updated.`,
  ];

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    mentionPhones: [row.home_phone, row.away_phone],
  });
}

export async function postDisputeToGroup(disputeId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoDisputes) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT d.id, d.reason, d.description, d.evidence_url,
             t.name AS tournament_name, f.stage,
             sp.gaming_username AS sender_gaming, sp.whatsapp_number AS sender_phone,
             op.gaming_username AS opponent_gaming, op.whatsapp_number AS opponent_phone
      FROM disputes d
      JOIN fixtures f ON f.id = d.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles sp ON sp.id = d.submitted_by_player_id
      JOIN player_profiles op ON op.id = d.opponent_player_id
      WHERE d.id = ?
    `)
    .get(disputeId) as any;

  if (!row) return;

  const lines = [
    `⚠️ *MATCH DISPUTE FILED (#${row.id})*`,
    `🏆 Tournament: *${row.tournament_name}* (${row.stage || 'Matchday'})`,
    `📌 Reason: *${row.reason}*`,
    `📝 Details: ${row.description}`,
    `👤 Raised By: *${row.sender_gaming}* · ${formatMentionTag(row.sender_phone)} (${row.sender_phone})`,
    `🆚 Opponent: *${row.opponent_gaming}* · ${formatMentionTag(row.opponent_phone)} (${row.opponent_phone})`,
  ];

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    imagePath: resolveUploadDiskPath(row.evidence_url),
    mentionPhones: [row.sender_phone, row.opponent_phone],
  });
}

export async function postFixtureToGroup(fixtureId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT f.stage, f.scheduled_date, f.scheduled_time, t.name AS tournament_name,
             hp.gaming_username AS home_gaming, hp.whatsapp_number AS home_phone,
             ap.gaming_username AS away_gaming, ap.whatsapp_number AS away_phone
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.id = ?
    `)
    .get(fixtureId) as any;

  if (!row) return;

  const lines = [
    `📅 *NEW OFFICIAL FIXTURE SCHEDULED*`,
    `🏆 Tournament: *${row.tournament_name}* (${row.stage || 'Matchday'})`,
    `⚽ Matchup: *${row.home_gaming}* vs *${row.away_gaming}*`,
    `🕒 Schedule: ${row.scheduled_date} · ${row.scheduled_time}`,
    `👥 Competitors: ${formatMentionTag(row.home_phone)} (${row.home_phone}) vs ${formatMentionTag(row.away_phone)} (${row.away_phone})`,
  ];

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    mentionPhones: [row.home_phone, row.away_phone],
  });
}

export async function postGeneratedFixturesSummaryToGroup(
  tournamentName: string,
  stage: string,
  scheduledDate: string,
  count: number
): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: [
      `📅 *OFFICIAL FIXTURES PUBLISHED*`,
      `🏆 Tournament: *${tournamentName}*`,
      `⚔️ Stage: ${stage} · Date: ${scheduledDate}`,
      `📊 ${count} new matches are now live in the Match Centre!`,
    ].join('\n'),
  });
}

export async function postTournamentCreatedToGroup(tournamentId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  const db = getDb();
  const t = db
    .prepare('SELECT name, format, status, start_date, max_players, prize_info FROM tournaments WHERE id = ?')
    .get(tournamentId) as any;
  if (!t) return;

  const lines = [
    `🏆 *NEW TOURNAMENT ANNOUNCED*`,
    `🎮 *${t.name}*`,
    `📋 Format: ${String(t.format).replace('_', ' ').toUpperCase()} · Max Players: ${t.max_players}`,
    `📅 Start Date: ${t.start_date}`,
  ];
  if (t.prize_info) lines.push(`🥇 Prize: ${t.prize_info}`);
  lines.push(`🚀 Register now on NEXTGEN ESPORTS!`);

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
  });
}

export async function postAnnouncementToGroup(
  title: string,
  content: string,
  category: string
): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoAnnouncements) return;

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: [
      `📢 *${category.toUpperCase()}: ${title}*`,
      ``,
      content,
    ].join('\n'),
  });
}

export async function postTournamentStatusUpdateToGroup(tournamentId: number, status: string): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  const db = getDb();
  const t = db.prepare('SELECT name, format, start_date FROM tournaments WHERE id = ?').get(tournamentId) as any;
  if (!t) return;

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: [
      `🔔 *TOURNAMENT STATUS UPDATE*`,
      `🏆 *${t.name}*`,
      `📌 Status: *${status.replace(/_/g, ' ').toUpperCase()}*`,
      `📅 Start Date: ${t.start_date}`,
    ].join('\n'),
  });
}

export async function postFixtureStatusUpdateToGroup(
  fixtureId: number,
  status: string,
  scheduledDate: string,
  scheduledTime: string,
  reason = ''
): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT t.name AS tournament_name, f.stage,
             hp.gaming_username AS home_gaming, hp.whatsapp_number AS home_phone,
             ap.gaming_username AS away_gaming, ap.whatsapp_number AS away_phone
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.id = ?
    `)
    .get(fixtureId) as any;
  if (!row) return;

  const lines = [
    `🕒 *FIXTURE SCHEDULE UPDATED*`,
    `🏆 ${row.tournament_name} (${row.stage || 'Matchday'})`,
    `⚽ *${row.home_gaming}* vs *${row.away_gaming}*`,
    `📌 Status: *${status.replace(/_/g, ' ').toUpperCase()}* · ${scheduledDate} ${scheduledTime}`,
    `👥 ${formatMentionTag(row.home_phone)} vs ${formatMentionTag(row.away_phone)}`,
  ];
  if (reason) lines.push(`📝 Reason: ${reason}`);

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    mentionPhones: [row.home_phone, row.away_phone],
  });
}

export async function postDisputeResolutionToGroup(
  disputeId: number,
  status: string,
  adminDecision = ''
): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoDisputes) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT t.name AS tournament_name, f.stage,
             sp.gaming_username AS sender_gaming, sp.whatsapp_number AS sender_phone,
             op.gaming_username AS opponent_gaming, op.whatsapp_number AS opponent_phone
      FROM disputes d
      JOIN fixtures f ON f.id = d.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles sp ON sp.id = d.submitted_by_player_id
      JOIN player_profiles op ON op.id = d.opponent_player_id
      WHERE d.id = ?
    `)
    .get(disputeId) as any;
  if (!row) return;

  const lines = [
    `⚖️ *DISPUTE #${disputeId} UPDATED*`,
    `🏆 ${row.tournament_name} (${row.stage || 'Matchday'})`,
    `📌 Status: *${status.replace(/_/g, ' ').toUpperCase()}*`,
    `👥 ${row.sender_gaming} (${formatMentionTag(row.sender_phone)}) vs ${row.opponent_gaming} (${formatMentionTag(row.opponent_phone)})`,
  ];
  if (adminDecision) lines.push(`📝 Admin Decision: ${adminDecision}`);

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    mentionPhones: [row.sender_phone, row.opponent_phone],
  });
}

export async function postHallOfFameToGroup(hofId: number): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;
  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid) return;

  const db = getDb();
  const row = db
    .prepare(`
      SELECT h.tournament_name, h.season_label, h.trophy_title, h.final_score,
             cp.gaming_username AS champion_gaming, cp.whatsapp_number AS champion_phone
      FROM hall_of_fame h
      JOIN player_profiles cp ON cp.id = h.champion_player_id
      WHERE h.id = ?
    `)
    .get(hofId) as any;
  if (!row) return;

  const lines = [
    `👑 *NEW HALL OF FAME CHAMPION CROWNED!*`,
    `🏆 *${row.tournament_name}* (${row.season_label})`,
    `🥇 Champion: *${row.champion_gaming}* · ${formatMentionTag(row.champion_phone)}`,
    `🎖️ Title: *${row.trophy_title}*`,
  ];
  if (row.final_score) lines.push(`⚽ Final Score: ${row.final_score}`);

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: lines.join('\n'),
    mentionPhones: [row.champion_phone],
  });
}

export async function runDailyWhatsappGroupDigest(): Promise<void> {
  if (getWhatsappBotStatus().status !== 'connected') return;

  const today = new Date().toISOString().slice(0, 10);
  if (getSetting('last_daily_wa_digest_date', '') === today) return;

  const db = getDb();
  const todaysFixtures = db
    .prepare(`
      SELECT f.id, f.stage, f.scheduled_time, t.name AS tournament_name,
             hp.user_id AS home_user_id, hp.gaming_username AS home_gaming, hp.whatsapp_number AS home_phone,
             ap.user_id AS away_user_id, ap.gaming_username AS away_gaming, ap.whatsapp_number AS away_phone
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.scheduled_date = ? AND f.status = 'scheduled'
      ORDER BY f.id ASC
      LIMIT 25
    `)
    .all(today) as any[];

  setSetting('last_daily_wa_digest_date', today);

  if (todaysFixtures.length === 0) return;

  // Send individual matchday WhatsApp DM reminders (deduped)
  for (const fx of todaysFixtures) {
    createNotification({
      userId: fx.home_user_id,
      category: 'match_reminder',
      title: 'Matchday Reminder',
      message: `Your ${fx.tournament_name} match vs ${fx.away_gaming} is scheduled for today (${today} · ${fx.scheduled_time}).`,
      linkView: 'fixtures',
      linkId: fx.id,
      dedupeKey: `match_reminder:${fx.id}:${fx.home_user_id}:${today}`,
    });
    createNotification({
      userId: fx.away_user_id,
      category: 'match_reminder',
      title: 'Matchday Reminder',
      message: `Your ${fx.tournament_name} match vs ${fx.home_gaming} is scheduled for today (${today} · ${fx.scheduled_time}).`,
      linkView: 'fixtures',
      linkId: fx.id,
      dedupeKey: `match_reminder:${fx.id}:${fx.away_user_id}:${today}`,
    });
  }

  const cfg = getWhatsappGroupConfig();
  if (!cfg.groupJid || !cfg.autoFixtures) return;

  const mentionPhones: string[] = [];
  const matchLines = todaysFixtures.map((fx, idx) => {
    mentionPhones.push(fx.home_phone, fx.away_phone);
    return `${idx + 1}. *${fx.home_gaming}* vs *${fx.away_gaming}* (${fx.tournament_name} · ${fx.scheduled_time})`;
  });

  await sendWhatsappGroupUpdate({
    groupJid: cfg.groupJid,
    text: [
      `⚡ *TODAY'S MATCHDAY SCHEDULE (${today})*`,
      ``,
      ...matchLines,
      ``,
      `📸 Upload your match screenshot in the Match Centre right after full-time!`,
    ].join('\n'),
    mentionPhones,
  });
}
