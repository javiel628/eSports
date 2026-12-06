import { Router } from 'express';
import { getDb, withTransaction } from '../db/connection.ts';
import { requirePlayer, type AuthedRequest } from '../middleware/auth.ts';
import { recordAuditLog } from '../services/auditService.ts';
import { getSortedLeaderboard } from '../services/leaderboardService.ts';
import { createNotification } from '../services/notificationService.ts';
import { saveBase64ImageUpload } from '../services/uploadService.ts';
import { postDisputeToGroup, postResultSubmissionToGroup } from '../services/whatsappGroupService.ts';
import { sanitizeText } from '../utils/crypto.ts';

export const playerRouter = Router();

playerRouter.use(requirePlayer);

// Personal Player Dashboard
playerRouter.get('/dashboard', (req: AuthedRequest, res) => {
  const db = getDb();
  const playerId = req.auth!.playerId!;
  const userId = req.auth!.userId;

  const profile = db
    .prepare(`
      SELECT id AS player_id, user_id, whatsapp_username, whatsapp_number, gaming_username,
             country, favourite_club, avatar_url, is_verified, rules_version_accepted, accepted_terms_at, created_at
      FROM player_profiles
      WHERE id = ?
    `)
    .get(playerId) as any;

  const leaderboard = getSortedLeaderboard(null);
  const rankEntry = leaderboard.find((r) => r.player_id === playerId);

  const tournamentsCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM tournament_participants WHERE player_id = ?`).get(playerId) as { c: number }
  ).c;

  const upcomingFixtures = db
    .prepare(`
      SELECT f.id, f.tournament_id, t.name AS tournament_name, f.stage, f.group_name,
             f.scheduled_date, f.scheduled_time, f.status,
             hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar,
             ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE (f.home_player_id = ? OR f.away_player_id = ?)
        AND f.status IN ('scheduled', 'live', 'awaiting_result', 'result_submitted', 'under_review', 'disputed', 'postponed')
      ORDER BY f.scheduled_date ASC, f.id ASC
    `)
    .all(playerId, playerId);

  const recentMatches = db
    .prepare(`
      SELECT f.id AS fixture_id, t.name AS tournament_name, f.stage, f.scheduled_date,
             hp.id AS home_player_id, hp.gaming_username AS home_username,
             ap.id AS away_player_id, ap.gaming_username AS away_username,
             omr.home_score, omr.away_score, omr.is_walkover, omr.approved_at
      FROM official_match_results omr
      JOIN fixtures f ON f.id = omr.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.status = 'completed' AND (f.home_player_id = ? OR f.away_player_id = ?)
      ORDER BY omr.approved_at DESC
      LIMIT 12
    `)
    .all(playerId, playerId);

  const registrations = db
    .prepare(`
      SELECT tr.id, tr.tournament_id, tr.status, tr.rules_version_accepted, tr.review_notes, tr.created_at,
             t.name AS tournament_name, t.format, t.status AS tournament_status, t.start_date
      FROM tournament_registrations tr
      JOIN tournaments t ON t.id = tr.tournament_id
      WHERE tr.player_id = ?
      ORDER BY tr.created_at DESC
    `)
    .all(playerId);

  const submissions = db
    .prepare(`
      SELECT rs.id, rs.fixture_id, rs.home_score, rs.away_score, rs.evidence_url, rs.comments,
             rs.status, rs.review_notes, rs.created_at,
             t.name AS tournament_name, f.stage,
             hp.gaming_username AS home_username, ap.gaming_username AS away_username
      FROM result_submissions rs
      JOIN fixtures f ON f.id = rs.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE rs.submitted_by_player_id = ?
      ORDER BY rs.created_at DESC
      LIMIT 20
    `)
    .all(playerId);

  const achievements = db
    .prepare(`
      SELECT a.*, t.name AS tournament_name
      FROM achievements a
      LEFT JOIN tournaments t ON t.id = a.tournament_id
      WHERE a.player_id = ?
      ORDER BY a.awarded_at DESC
    `)
    .all(playerId);

  const trophies = db
    .prepare(`
      SELECT id, tournament_name, season_label, trophy_title, final_score
      FROM hall_of_fame
      WHERE champion_player_id = ?
      ORDER BY created_at DESC
    `)
    .all(playerId);

  const unreadNotifications = (
    db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0`).get(userId) as { c: number }
  ).c;

  res.json({
    profile: {
      ...profile,
      is_verified: Boolean(profile.is_verified),
    },
    stats: {
      rank: rankEntry?.position ?? null,
      tournamentsEntered: tournamentsCount,
      matchesPlayed: rankEntry?.matches_played ?? 0,
      wins: rankEntry?.wins ?? 0,
      draws: rankEntry?.draws ?? 0,
      losses: rankEntry?.losses ?? 0,
      points: rankEntry?.total_points ?? 0,
      goalsScored: rankEntry?.goals_scored ?? 0,
      goalsConceded: rankEntry?.goals_conceded ?? 0,
    },
    upcomingFixtures,
    recentMatches,
    registrations,
    submissions,
    achievements,
    trophies,
    unreadNotifications,
  });
});

// Edit Permitted Profile Info ONLY (cannot edit scores, points, verification, or role)
playerRouter.patch('/profile', (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const userId = req.auth!.userId;

  // Reject attempts to inject privileged fields
  const forbiddenKeys = ['points', 'wins', 'losses', 'role', 'is_verified', 'isVerified', 'status', 'rank'];
  for (const key of forbiddenKeys) {
    if (key in (req.body || {})) {
      res.status(403).json({ error: `Modifying "${key}" is strictly forbidden.` });
      return;
    }
  }

  const whatsappUsername = sanitizeText(req.body?.whatsappUsername, 50);
  const country = sanitizeText(req.body?.country, 60);
  const favouriteClub = sanitizeText(req.body?.favouriteClub, 80);
  const avatarDataUrl = typeof req.body?.avatarDataUrl === 'string' ? req.body.avatarDataUrl : '';

  if (!whatsappUsername || whatsappUsername.length < 2) {
    res.status(400).json({ error: 'WhatsApp username must be at least 2 characters.' });
    return;
  }
  if (!country || !favouriteClub) {
    res.status(400).json({ error: 'Country and favourite football club are required.' });
    return;
  }

  const db = getDb();
  const current = db.prepare('SELECT avatar_url FROM player_profiles WHERE id = ?').get(playerId) as { avatar_url: string };
  let avatarUrl = current?.avatar_url || '';

  if (avatarDataUrl) {
    try {
      avatarUrl = saveBase64ImageUpload(avatarDataUrl, 'avatar');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid avatar upload.' });
      return;
    }
  }

  db.prepare(`
    UPDATE player_profiles
    SET whatsapp_username = ?, country = ?, favourite_club = ?, avatar_url = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(whatsappUsername, country, favouriteClub, avatarUrl, playerId);

  recordAuditLog({
    actorUserId: userId,
    actorIdentifier: req.auth!.gamingUsername || String(playerId),
    actorRole: 'player',
    action: 'PLAYER_PROFILE_UPDATED',
    affectedTable: 'player_profiles',
    affectedRecordId: playerId,
    reason: 'Player updated permitted profile fields',
    ipAddress: req.ip || '',
  });

  res.json({
    message: 'Profile updated successfully.',
    profile: { whatsappUsername, country, favouriteClub, avatarUrl },
  });
});

// Register for a Tournament
playerRouter.post('/tournaments/:id/register', (req: AuthedRequest, res) => {
  const tournamentId = Number(req.params.id);
  const playerId = req.auth!.playerId!;
  const userId = req.auth!.userId;
  const acceptRules = req.body?.acceptRules === true;

  if (!Number.isInteger(tournamentId) || tournamentId <= 0) {
    res.status(400).json({ error: 'Invalid tournament ID.' });
    return;
  }
  if (!acceptRules) {
    res.status(400).json({ error: 'You must accept the tournament rules before registering.' });
    return;
  }

  const db = getDb();
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournamentId) as any;
  if (!tournament) {
    res.status(404).json({ error: 'Tournament not found.' });
    return;
  }
  if (tournament.status !== 'registration_open') {
    res.status(400).json({ error: 'Registration is not currently open for this tournament.' });
    return;
  }

  const currentCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM tournament_participants WHERE tournament_id = ?`).get(tournamentId) as { c: number }
  ).c;
  if (currentCount >= tournament.max_players) {
    res.status(400).json({ error: 'Tournament has reached maximum player capacity.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, status FROM tournament_registrations WHERE tournament_id = ? AND player_id = ?')
    .get(tournamentId, playerId) as { id: number; status: string } | undefined;

  const activeRulesRow = db
    .prepare(`SELECT value FROM system_settings WHERE key = 'active_rules_version'`)
    .get() as { value: string } | undefined;
  const rulesVersion = activeRulesRow?.value || 'v1.0';

  if (existing && existing.status !== 'withdrawn' && existing.status !== 'rejected') {
    res.status(409).json({ error: `You already have a ${existing.status} registration for this tournament.` });
    return;
  }

  if (existing) {
    db.prepare(`
      UPDATE tournament_registrations
      SET status = 'pending', rules_version_accepted = ?, review_notes = '', updated_at = datetime('now')
      WHERE id = ?
    `).run(rulesVersion, existing.id);
  } else {
    db.prepare(`
      INSERT INTO tournament_registrations (tournament_id, player_id, status, rules_version_accepted)
      VALUES (?, ?, 'pending', ?)
    `).run(tournamentId, playerId, rulesVersion);
  }

  db.prepare(`
    UPDATE player_profiles SET rules_version_accepted = ?, accepted_terms_at = datetime('now') WHERE id = ?
  `).run(rulesVersion, playerId);

  createNotification({
    userId,
    category: 'tournament',
    title: 'Tournament Registration Submitted',
    message: `Your tournament registration has been submitted for ${tournament.name}.`,
    linkView: 'tournament',
    linkId: tournamentId,
    dedupeKey: `t_reg:${tournamentId}:${playerId}:${Date.now()}`,
  });

  res.status(201).json({ message: 'Your tournament registration has been submitted and is awaiting administrator approval.' });
});

// Withdraw from Tournament (permitted only before tournament is in_progress / completed)
playerRouter.post('/tournaments/:id/withdraw', (req: AuthedRequest, res) => {
  const tournamentId = Number(req.params.id);
  const playerId = req.auth!.playerId!;
  const db = getDb();

  const tournament = db.prepare('SELECT status, name FROM tournaments WHERE id = ?').get(tournamentId) as
    | { status: string; name: string }
    | undefined;
  if (!tournament) {
    res.status(404).json({ error: 'Tournament not found.' });
    return;
  }
  if (!['upcoming', 'registration_open', 'registration_closed'].includes(tournament.status)) {
    res.status(400).json({ error: 'Withdrawal is no longer permitted once matches are in progress or completed.' });
    return;
  }

  withTransaction((tx) => {
    tx.prepare(`
      UPDATE tournament_registrations SET status = 'withdrawn', updated_at = datetime('now')
      WHERE tournament_id = ? AND player_id = ?
    `).run(tournamentId, playerId);
    tx.prepare(`
      DELETE FROM tournament_participants WHERE tournament_id = ? AND player_id = ?
    `).run(tournamentId, playerId);
  });

  res.json({ message: `Withdrawn from ${tournament.name}.` });
});

// Submit Match Result for Administrator Approval (NEVER updates official_match_results)
playerRouter.post('/results/submit', (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const userId = req.auth!.userId;
  const fixtureId = Number(req.body?.fixtureId);
  const homeScore = Number(req.body?.homeScore);
  const awayScore = Number(req.body?.awayScore);
  const comments = sanitizeText(req.body?.comments, 500);
  const evidenceDataUrl = typeof req.body?.evidenceDataUrl === 'string' ? req.body.evidenceDataUrl : '';

  if (!Number.isInteger(fixtureId) || fixtureId <= 0) {
    res.status(400).json({ error: 'Valid fixture selection is required.' });
    return;
  }
  if (!Number.isInteger(homeScore) || homeScore < 0 || homeScore > 99 || !Number.isInteger(awayScore) || awayScore < 0 || awayScore > 99) {
    res.status(400).json({ error: 'Scores must be valid integers between 0 and 99.' });
    return;
  }

  const db = getDb();
  const fixture = db
    .prepare(`
      SELECT f.*, t.name AS tournament_name
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      WHERE f.id = ?
    `)
    .get(fixtureId) as any;

  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }
  if (fixture.home_player_id !== playerId && fixture.away_player_id !== playerId) {
    res.status(403).json({ error: 'You may only submit results for your own scheduled fixtures.' });
    return;
  }
  if (fixture.status === 'completed' || fixture.status === 'cancelled') {
    res.status(400).json({ error: `This match is already marked ${fixture.status} and cannot accept new submissions.` });
    return;
  }

  let evidenceUrl = '';
  if (evidenceDataUrl) {
    try {
      evidenceUrl = saveBase64ImageUpload(evidenceDataUrl, 'evidence');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid screenshot evidence upload.' });
      return;
    }
  }

  const submissionId = withTransaction((tx) => {
    const subRes = tx
      .prepare(`
        INSERT INTO result_submissions (fixture_id, submitted_by_player_id, home_score, away_score, evidence_url, comments, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `)
      .run(fixtureId, playerId, homeScore, awayScore, evidenceUrl, comments);
    const sId = Number(subRes.lastInsertRowid);

    if (evidenceUrl) {
      tx.prepare(`
        INSERT INTO match_evidence (fixture_id, uploaded_by_user_id, submission_id, file_url, caption)
        VALUES (?, ?, ?, ?, ?)
      `).run(fixtureId, userId, sId, evidenceUrl, comments || 'Result screenshot evidence');
    }

    tx.prepare(`
      UPDATE fixtures SET status = 'result_submitted', updated_at = datetime('now')
      WHERE id = ? AND status NOT IN ('completed', 'cancelled')
    `).run(fixtureId);

    return sId;
  });

  createNotification({
    userId,
    category: 'result_submitted',
    title: 'Match Result Submitted',
    message: 'Your match result is awaiting administrator review.',
    linkView: 'fixtures',
    linkId: fixtureId,
  });

  void postResultSubmissionToGroup(submissionId);

  res.status(201).json({
    submissionId,
    banner: 'RESULT SUBMITTED — WAITING FOR ADMIN APPROVAL.',
    message: 'RESULT SUBMITTED — WAITING FOR ADMIN APPROVAL.',
  });
});

// Submit Match Dispute
playerRouter.post('/disputes', (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const userId = req.auth!.userId;
  const fixtureId = Number(req.body?.fixtureId);
  const reason = sanitizeText(req.body?.reason, 120);
  const description = sanitizeText(req.body?.description, 1000);
  const evidenceDataUrl = typeof req.body?.evidenceDataUrl === 'string' ? req.body.evidenceDataUrl : '';

  if (!Number.isInteger(fixtureId) || fixtureId <= 0) {
    res.status(400).json({ error: 'Valid match fixture is required.' });
    return;
  }
  if (!reason || description.length < 10) {
    res.status(400).json({ error: 'Reason and a clear description (at least 10 characters) are required.' });
    return;
  }

  const db = getDb();
  const fixture = db.prepare('SELECT * FROM fixtures WHERE id = ?').get(fixtureId) as any;
  if (!fixture) {
    res.status(404).json({ error: 'Fixture not found.' });
    return;
  }
  if (fixture.home_player_id !== playerId && fixture.away_player_id !== playerId) {
    res.status(403).json({ error: 'You may only dispute matches you participated in.' });
    return;
  }

  const opponentId = fixture.home_player_id === playerId ? fixture.away_player_id : fixture.home_player_id;

  let evidenceUrl = '';
  if (evidenceDataUrl) {
    try {
      evidenceUrl = saveBase64ImageUpload(evidenceDataUrl, 'dispute');
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Invalid evidence upload.' });
      return;
    }
  }

  const disputeId = withTransaction((tx) => {
    const dRes = tx
      .prepare(`
        INSERT INTO disputes (fixture_id, submitted_by_player_id, opponent_player_id, reason, description, evidence_url, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
      `)
      .run(fixtureId, playerId, opponentId, reason, description, evidenceUrl);
    const dId = Number(dRes.lastInsertRowid);

    if (evidenceUrl) {
      tx.prepare(`
        INSERT INTO match_evidence (fixture_id, uploaded_by_user_id, dispute_id, file_url, caption)
        VALUES (?, ?, ?, ?, ?)
      `).run(fixtureId, userId, dId, evidenceUrl, reason);
    }

    if (fixture.status !== 'completed') {
      tx.prepare(`UPDATE fixtures SET status = 'disputed', updated_at = datetime('now') WHERE id = ?`).run(fixtureId);
    }
    return dId;
  });

  createNotification({
    userId,
    category: 'dispute_update',
    title: 'Match Dispute Submitted',
    message: `Your match dispute (#${disputeId}) has been logged for administrator investigation.`,
    linkView: 'dashboard',
    linkId: disputeId,
  });

  void postDisputeToGroup(disputeId);

  res.status(201).json({ disputeId, message: 'Dispute submitted for administrator review.' });
});

playerRouter.get('/disputes', (req: AuthedRequest, res) => {
  const playerId = req.auth!.playerId!;
  const db = getDb();
  const disputes = db
    .prepare(`
      SELECT d.*, t.name AS tournament_name, f.stage,
             op.gaming_username AS opponent_username
      FROM disputes d
      JOIN fixtures f ON f.id = d.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles op ON op.id = d.opponent_player_id
      WHERE d.submitted_by_player_id = ? OR d.opponent_player_id = ?
      ORDER BY d.created_at DESC
    `)
    .all(playerId, playerId);
  res.json({ disputes });
});

// Notification Centre & Preferences
playerRouter.get('/notifications', (req: AuthedRequest, res) => {
  const userId = req.auth!.userId;
  const db = getDb();
  const notifications = db
    .prepare(`
      SELECT id, category, title, message, link_view, link_id, is_read, created_at
      FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 100
    `)
    .all(userId);
  const unreadCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0`).get(userId) as { c: number }
  ).c;
  const preferences = db
    .prepare(`SELECT sound_enabled, in_app_alerts, mute_announcements FROM notification_preferences WHERE user_id = ?`)
    .get(userId) || { sound_enabled: 1, in_app_alerts: 1, mute_announcements: 0 };

  res.json({ notifications, unreadCount, preferences });
});

playerRouter.patch('/notifications/:id/read', (req: AuthedRequest, res) => {
  const notifId = Number(req.params.id);
  const userId = req.auth!.userId;
  const db = getDb();
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?`).run(notifId, userId);
  res.json({ message: 'Marked as read.' });
});

playerRouter.post('/notifications/read-all', (req: AuthedRequest, res) => {
  const userId = req.auth!.userId;
  const db = getDb();
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(userId);
  res.json({ message: 'All notifications marked as read.' });
});

playerRouter.patch('/notifications/preferences', (req: AuthedRequest, res) => {
  const userId = req.auth!.userId;
  const soundEnabled = req.body?.soundEnabled ? 1 : 0;
  const inAppAlerts = req.body?.inAppAlerts !== false ? 1 : 0;
  const muteAnnouncements = req.body?.muteAnnouncements ? 1 : 0;

  const db = getDb();
  db.prepare(`
    INSERT INTO notification_preferences (user_id, sound_enabled, in_app_alerts, mute_announcements, updated_at)
    VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      sound_enabled = excluded.sound_enabled,
      in_app_alerts = excluded.in_app_alerts,
      mute_announcements = excluded.mute_announcements,
      updated_at = datetime('now')
  `).run(userId, soundEnabled, inAppAlerts, muteAnnouncements);

  res.json({
    preferences: {
      sound_enabled: soundEnabled,
      in_app_alerts: inAppAlerts,
      mute_announcements: muteAnnouncements,
    },
  });
});
