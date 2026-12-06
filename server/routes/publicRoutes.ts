import fs from 'node:fs';
import { Router } from 'express';
import { getDb } from '../db/connection.ts';
import { getSortedLeaderboard } from '../services/leaderboardService.ts';
import { resolveSafeUploadPath } from '../services/uploadService.ts';

export const publicRouter = Router();

// Serve verified image uploads safely
publicRouter.get('/uploads/:filename', (req, res) => {
  const filePath = resolveSafeUploadPath(req.params.filename);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(filePath);
});

// Homepage & Site Overview
publicRouter.get('/overview', (_req, res) => {
  const db = getDb();

  const settingsRows = db.prepare('SELECT key, value FROM system_settings').all() as { key: string; value: string }[];
  const settings: Record<string, string> = {};
  for (const row of settingsRows) settings[row.key] = row.value;
  if (!settings.whatsapp_group_url) {
    settings.whatsapp_group_url = 'https://chat.whatsapp.com/CZn9zoBQemvEAbl5tdRoKg?s=cl&p=a&iam=2';
  }

  const activeTournaments = db
    .prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM tournament_participants tp WHERE tp.tournament_id = t.id) AS participant_count
      FROM tournaments t
      WHERE t.status IN ('in_progress', 'registration_open', 'registration_closed')
      ORDER BY t.start_date ASC
      LIMIT 6
    `)
    .all();

  const upcomingTournaments = db
    .prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM tournament_participants tp WHERE tp.tournament_id = t.id) AS participant_count
      FROM tournaments t
      WHERE t.status IN ('upcoming', 'registration_open')
      ORDER BY t.start_date ASC
      LIMIT 6
    `)
    .all();

  const latestFixtures = db
    .prepare(`
      SELECT f.id, f.tournament_id, t.name AS tournament_name, f.stage, f.group_name,
             f.scheduled_date, f.scheduled_time, f.status,
             hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar, hp.favourite_club AS home_club,
             ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar, ap.favourite_club AS away_club,
             omr.home_score, omr.away_score, omr.is_walkover
      FROM fixtures f
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      LEFT JOIN official_match_results omr ON omr.fixture_id = f.id AND f.status = 'completed'
      WHERE f.status IN ('scheduled', 'live', 'awaiting_result', 'result_submitted', 'under_review', 'disputed')
      ORDER BY CASE WHEN f.status = 'live' THEN 0 ELSE 1 END, f.scheduled_date ASC, f.id DESC
      LIMIT 8
    `)
    .all();

  const recentResults = db
    .prepare(`
      SELECT f.id, f.tournament_id, t.name AS tournament_name, f.stage,
             f.scheduled_date, f.scheduled_time, f.status,
             hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar,
             ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar,
             omr.home_score, omr.away_score, omr.is_walkover, omr.approved_at
      FROM official_match_results omr
      JOIN fixtures f ON f.id = omr.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.status = 'completed'
      ORDER BY omr.approved_at DESC, f.id DESC
      LIMIT 8
    `)
    .all();

  const leaderboardPreview = getSortedLeaderboard(null).slice(0, 8);

  const announcements = db
    .prepare(`
      SELECT id, title, content, category, is_pinned, created_at
      FROM announcements
      ORDER BY is_pinned DESC, created_at DESC
      LIMIT 6
    `)
    .all();

  const hallOfFamePreview = db
    .prepare(`
      SELECT h.id, h.tournament_name, h.season_label, h.trophy_title, h.final_score, h.record_notes, h.created_at,
             cp.id AS champion_id, cp.gaming_username AS champion_username, cp.country AS champion_country, cp.avatar_url AS champion_avatar,
             rp.id AS runner_up_id, rp.gaming_username AS runner_up_username
      FROM hall_of_fame h
      JOIN player_profiles cp ON cp.id = h.champion_player_id
      LEFT JOIN player_profiles rp ON rp.id = h.runner_up_player_id
      ORDER BY h.created_at DESC
      LIMIT 4
    `)
    .all();

  const stats = {
    totalPlayers: (db.prepare(`SELECT COUNT(*) AS c FROM player_profiles pp JOIN users u ON u.id = pp.user_id WHERE u.status != 'banned'`).get() as { c: number }).c,
    activeTournaments: (db.prepare(`SELECT COUNT(*) AS c FROM tournaments WHERE status IN ('in_progress', 'registration_open')`).get() as { c: number }).c,
    completedMatches: (db.prepare(`SELECT COUNT(*) AS c FROM fixtures WHERE status = 'completed'`).get() as { c: number }).c,
  };

  res.json({
    settings,
    stats,
    activeTournaments,
    upcomingTournaments,
    latestFixtures,
    recentResults,
    leaderboardPreview,
    announcements,
    hallOfFamePreview,
  });
});

// Tournaments list
publicRouter.get('/tournaments', (_req, res) => {
  const db = getDb();
  const tournaments = db
    .prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM tournament_participants tp WHERE tp.tournament_id = t.id) AS participant_count,
        (SELECT COUNT(*) FROM fixtures f WHERE f.tournament_id = t.id) AS fixture_count
      FROM tournaments t
      WHERE t.status != 'archived'
      ORDER BY
        CASE t.status
          WHEN 'registration_open' THEN 1
          WHEN 'in_progress' THEN 2
          WHEN 'upcoming' THEN 3
          WHEN 'registration_closed' THEN 4
          WHEN 'completed' THEN 5
          ELSE 6
        END,
        t.start_date DESC
    `)
    .all();
  res.json({ tournaments });
});

// Tournament Detail
publicRouter.get('/tournaments/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid tournament ID.' });
    return;
  }

  const db = getDb();
  const tournament = db.prepare('SELECT * FROM tournaments WHERE id = ?').get(id);
  if (!tournament) {
    res.status(404).json({ error: 'Tournament not found.' });
    return;
  }

  const scopedParticipants = db
    .prepare(`
      SELECT pp.id AS player_id, pp.gaming_username, pp.country, pp.favourite_club, pp.avatar_url, pp.is_verified,
             tp.group_name, tp.seed, tp.qualification_status, tp.joined_at
      FROM tournament_participants tp
      JOIN player_profiles pp ON pp.id = tp.player_id
      WHERE tp.tournament_id = ?
      ORDER BY tp.group_name ASC, tp.seed ASC, pp.gaming_username ASC
    `)
    .all(id);

  const fixtures = db
    .prepare(`
      SELECT f.id, f.tournament_id, f.stage, f.group_name, f.scheduled_date, f.scheduled_time, f.status, f.rescheduled_reason,
             hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar,
             ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar,
             omr.home_score, omr.away_score, omr.is_walkover
      FROM fixtures f
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      LEFT JOIN official_match_results omr ON omr.fixture_id = f.id AND f.status = 'completed'
      WHERE f.tournament_id = ?
      ORDER BY f.scheduled_date ASC, f.id ASC
    `)
    .all(id);

  const standings = getSortedLeaderboard(id);
  const specificRules = db
    .prepare('SELECT version, title, content_json, created_at FROM tournament_rules WHERE tournament_id = ? AND is_published = 1 ORDER BY id DESC LIMIT 1')
    .get(id);

  res.json({
    tournament,
    participants: scopedParticipants,
    fixtures,
    standings,
    specificRules,
  });
});

// All Fixtures
publicRouter.get('/fixtures', (req, res) => {
  const db = getDb();
  const tournamentId = req.query.tournamentId ? Number(req.query.tournamentId) : null;
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  let sql = `
    SELECT f.id, f.tournament_id, t.name AS tournament_name, f.stage, f.group_name,
           f.scheduled_date, f.scheduled_time, f.status, f.rescheduled_reason,
           hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar, hp.favourite_club AS home_club,
           ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar, ap.favourite_club AS away_club,
           omr.home_score, omr.away_score, omr.is_walkover, omr.approved_at
    FROM fixtures f
    JOIN tournaments t ON t.id = f.tournament_id
    JOIN player_profiles hp ON hp.id = f.home_player_id
    JOIN player_profiles ap ON ap.id = f.away_player_id
    LEFT JOIN official_match_results omr ON omr.fixture_id = f.id AND f.status = 'completed'
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (tournamentId && Number.isInteger(tournamentId)) {
    sql += ' AND f.tournament_id = ?';
    params.push(tournamentId);
  }
  if (status) {
    sql += ' AND f.status = ?';
    params.push(status);
  }

  sql += ' ORDER BY CASE WHEN f.status = \'live\' THEN 0 WHEN f.status = \'scheduled\' THEN 1 ELSE 2 END, f.scheduled_date DESC, f.id DESC';
  const fixtures = db.prepare(sql).all(...params);
  res.json({ fixtures });
});

// Official Approved Match Results
publicRouter.get('/results', (_req, res) => {
  const db = getDb();
  const results = db
    .prepare(`
      SELECT f.id AS fixture_id, f.tournament_id, t.name AS tournament_name, f.stage,
             f.scheduled_date, f.scheduled_time,
             hp.id AS home_player_id, hp.gaming_username AS home_username, hp.avatar_url AS home_avatar, hp.country AS home_country,
             ap.id AS away_player_id, ap.gaming_username AS away_username, ap.avatar_url AS away_avatar, ap.country AS away_country,
             omr.home_score, omr.away_score, omr.winner_player_id, omr.is_walkover, omr.approved_at
      FROM official_match_results omr
      JOIN fixtures f ON f.id = omr.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.status = 'completed'
      ORDER BY omr.approved_at DESC, f.id DESC
    `)
    .all();
  res.json({ results });
});

// Dynamic Leaderboard
publicRouter.get('/leaderboard', (req, res) => {
  const tournamentId = req.query.tournamentId ? Number(req.query.tournamentId) : null;
  const leaderboard = getSortedLeaderboard(tournamentId && Number.isInteger(tournamentId) ? tournamentId : null);
  res.json({ leaderboard });
});

// Public Players Directory (NEVER exposes whatsapp_number or credentials)
publicRouter.get('/players', (_req, res) => {
  const db = getDb();
  const standings = getSortedLeaderboard(null);
  const rankMap = new Map<number, (typeof standings)[number]>();
  for (const row of standings) rankMap.set(row.player_id, row);

  const players = db
    .prepare(`
      SELECT pp.id AS player_id, pp.gaming_username, pp.country, pp.favourite_club, pp.avatar_url, pp.is_verified, pp.created_at
      FROM player_profiles pp
      JOIN users u ON u.id = pp.user_id
      WHERE u.status != 'banned'
      ORDER BY pp.gaming_username ASC
    `)
    .all() as Array<{
      player_id: number;
      gaming_username: string;
      country: string;
      favourite_club: string;
      avatar_url: string;
      is_verified: number;
      created_at: string;
    }>;

  const enriched = players.map((p) => {
    const s = rankMap.get(p.player_id);
    return {
      player_id: p.player_id,
      gaming_username: p.gaming_username,
      country: p.country,
      favourite_club: p.favourite_club,
      avatar_url: p.avatar_url,
      is_verified: Boolean(p.is_verified),
      rank: s?.position ?? null,
      matches_played: s?.matches_played ?? 0,
      wins: s?.wins ?? 0,
      draws: s?.draws ?? 0,
      losses: s?.losses ?? 0,
      points: s?.total_points ?? 0,
    };
  });

  enriched.sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
  res.json({ players: enriched });
});

// Public Player Profile Detail (strictly zero PII)
publicRouter.get('/players/:id', (req, res) => {
  const playerId = Number(req.params.id);
  if (!Number.isInteger(playerId) || playerId <= 0) {
    res.status(400).json({ error: 'Invalid player ID.' });
    return;
  }

  const db = getDb();
  const profile = db
    .prepare(`
      SELECT pp.id AS player_id, pp.gaming_username, pp.country, pp.favourite_club,
             pp.avatar_url, pp.is_verified, pp.created_at
      FROM player_profiles pp
      JOIN users u ON u.id = pp.user_id
      WHERE pp.id = ? AND u.status != 'banned'
    `)
    .get(playerId) as any;

  if (!profile) {
    res.status(404).json({ error: 'Player not found.' });
    return;
  }

  const standings = getSortedLeaderboard(null);
  const rankInfo = standings.find((r) => r.player_id === playerId);

  const recentResults = db
    .prepare(`
      SELECT f.id AS fixture_id, t.name AS tournament_name, f.stage, f.scheduled_date,
             hp.id AS home_player_id, hp.gaming_username AS home_username,
             ap.id AS away_player_id, ap.gaming_username AS away_username,
             omr.home_score, omr.away_score, omr.approved_at
      FROM official_match_results omr
      JOIN fixtures f ON f.id = omr.fixture_id
      JOIN tournaments t ON t.id = f.tournament_id
      JOIN player_profiles hp ON hp.id = f.home_player_id
      JOIN player_profiles ap ON ap.id = f.away_player_id
      WHERE f.status = 'completed' AND (f.home_player_id = ? OR f.away_player_id = ?)
      ORDER BY omr.approved_at DESC
      LIMIT 10
    `)
    .all(playerId, playerId);

  const achievements = db
    .prepare(`
      SELECT a.id, a.title, a.description, a.badge_type, a.awarded_at, t.name AS tournament_name
      FROM achievements a
      LEFT JOIN tournaments t ON t.id = a.tournament_id
      WHERE a.player_id = ?
      ORDER BY a.awarded_at DESC
    `)
    .all(playerId);

  const tournamentHistory = db
    .prepare(`
      SELECT t.id, t.name, t.format, t.status, t.start_date, tp.group_name, tp.qualification_status
      FROM tournament_participants tp
      JOIN tournaments t ON t.id = tp.tournament_id
      WHERE tp.player_id = ?
      ORDER BY t.start_date DESC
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

  res.json({
    player: {
      ...profile,
      is_verified: Boolean(profile.is_verified),
      rank: rankInfo?.position ?? null,
      matches_played: rankInfo?.matches_played ?? 0,
      wins: rankInfo?.wins ?? 0,
      draws: rankInfo?.draws ?? 0,
      losses: rankInfo?.losses ?? 0,
      goals_scored: rankInfo?.goals_scored ?? 0,
      goals_conceded: rankInfo?.goals_conceded ?? 0,
      points: rankInfo?.total_points ?? 0,
    },
    recentResults,
    achievements,
    trophies,
    tournamentHistory,
  });
});

// Hall of Fame
publicRouter.get('/hall-of-fame', (_req, res) => {
  const db = getDb();
  const entries = db
    .prepare(`
      SELECT h.*,
             cp.gaming_username AS champion_username, cp.country AS champion_country, cp.avatar_url AS champion_avatar, cp.favourite_club AS champion_club,
             rp.gaming_username AS runner_up_username, rp.country AS runner_up_country
      FROM hall_of_fame h
      JOIN player_profiles cp ON cp.id = h.champion_player_id
      LEFT JOIN player_profiles rp ON rp.id = h.runner_up_player_id
      ORDER BY h.created_at DESC
    `)
    .all();
  res.json({ entries });
});

// Tournament Rules & Version History
publicRouter.get('/rules', (_req, res) => {
  const db = getDb();
  const rulesVersions = db
    .prepare(`
      SELECT r.id, r.version, r.tournament_id, r.title, r.content_json, r.created_at, t.name AS tournament_name
      FROM tournament_rules r
      LEFT JOIN tournaments t ON t.id = r.tournament_id
      WHERE r.is_published = 1
      ORDER BY r.id DESC
    `)
    .all() as Array<{
      id: number;
      version: string;
      tournament_id: number | null;
      title: string;
      content_json: string;
      created_at: string;
      tournament_name: string | null;
    }>;

  const formatted = rulesVersions.map((r) => ({
    ...r,
    rules: JSON.parse(r.content_json) as string[],
  }));

  res.json({ versions: formatted });
});

// Announcements
publicRouter.get('/announcements', (_req, res) => {
  const db = getDb();
  const announcements = db
    .prepare(`
      SELECT id, title, content, category, is_pinned, created_at
      FROM announcements
      ORDER BY is_pinned DESC, created_at DESC
    `)
    .all();
  res.json({ announcements });
});
