import { getDb } from '../db/connection.ts';
import { createNotification } from './notificationService.ts';

interface PlayerAggregate {
  playerId: number;
  userId: number;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsScored: number;
  goalsConceded: number;
  points: number;
}

/**
 * Recomputes standings strictly from administrator-approved official_match_results
 * joined with fixtures where status = 'completed'.
 * Pending, rejected, or disputed submissions are NEVER counted.
 */
export function recalculateLeaderboards(tournamentId?: number | null): void {
  const db = getDb();

  // Preserve previous global ranks to notify players who improved
  const prevRanks = new Map<number, number>();
  const oldRows = db
    .prepare(`
      SELECT player_id FROM leaderboard_entries
      WHERE scope_key = 'global'
      ORDER BY (points + manual_adjustment) DESC, goal_difference DESC, goals_scored DESC, wins DESC, player_id ASC
    `)
    .all() as { player_id: number }[];
  oldRows.forEach((r, idx) => prevRanks.set(r.player_id, idx + 1));

  const recomputeScope = (scopeKey: string, filterTournamentId: number | null) => {
    const existingAdjustments = new Map<number, { manual_adjustment: number; adjustment_reason: string }>();
    const adjRows = db
      .prepare(`SELECT player_id, manual_adjustment, adjustment_reason FROM leaderboard_entries WHERE scope_key = ?`)
      .all(scopeKey) as { player_id: number; manual_adjustment: number; adjustment_reason: string }[];
    for (const row of adjRows) {
      existingAdjustments.set(row.player_id, {
        manual_adjustment: row.manual_adjustment || 0,
        adjustment_reason: row.adjustment_reason || '',
      });
    }

    const playerRows = (filterTournamentId
      ? db.prepare(`
          SELECT pp.id AS player_id, pp.user_id
          FROM tournament_participants tp
          JOIN player_profiles pp ON pp.id = tp.player_id
          WHERE tp.tournament_id = ?
        `).all(filterTournamentId)
      : db.prepare(`SELECT id AS player_id, user_id FROM player_profiles`).all()
    ) as { player_id: number; user_id: number }[];

    const stats = new Map<number, PlayerAggregate>();
    for (const p of playerRows) {
      stats.set(p.player_id, {
        playerId: p.player_id,
        userId: p.user_id,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsScored: 0,
        goalsConceded: 0,
        points: 0,
      });
    }

    const officialMatches = (filterTournamentId
      ? db.prepare(`
          SELECT
            f.home_player_id,
            f.away_player_id,
            omr.home_score,
            omr.away_score,
            t.win_points,
            t.draw_points,
            t.loss_points
          FROM official_match_results omr
          JOIN fixtures f ON f.id = omr.fixture_id
          JOIN tournaments t ON t.id = f.tournament_id
          WHERE f.status = 'completed' AND f.tournament_id = ?
        `).all(filterTournamentId)
      : db.prepare(`
          SELECT
            f.home_player_id,
            f.away_player_id,
            omr.home_score,
            omr.away_score,
            t.win_points,
            t.draw_points,
            t.loss_points
          FROM official_match_results omr
          JOIN fixtures f ON f.id = omr.fixture_id
          JOIN tournaments t ON t.id = f.tournament_id
          WHERE f.status = 'completed'
        `).all()
    ) as {
      home_player_id: number;
      away_player_id: number;
      home_score: number;
      away_score: number;
      win_points: number;
      draw_points: number;
      loss_points: number;
    }[];

    for (const m of officialMatches) {
      const home = stats.get(m.home_player_id);
      const away = stats.get(m.away_player_id);
      if (home) {
        home.matchesPlayed += 1;
        home.goalsScored += m.home_score;
        home.goalsConceded += m.away_score;
        if (m.home_score > m.away_score) {
          home.wins += 1;
          home.points += m.win_points;
        } else if (m.home_score === m.away_score) {
          home.draws += 1;
          home.points += m.draw_points;
        } else {
          home.losses += 1;
          home.points += m.loss_points;
        }
      }
      if (away) {
        away.matchesPlayed += 1;
        away.goalsScored += m.away_score;
        away.goalsConceded += m.home_score;
        if (m.away_score > m.home_score) {
          away.wins += 1;
          away.points += m.win_points;
        } else if (m.away_score === m.home_score) {
          away.draws += 1;
          away.points += m.draw_points;
        } else {
          away.losses += 1;
          away.points += m.loss_points;
        }
      }
    }

    db.prepare('DELETE FROM leaderboard_entries WHERE scope_key = ?').run(scopeKey);

    const insertStmt = db.prepare(`
      INSERT INTO leaderboard_entries (
        scope_key, tournament_id, player_id, matches_played, wins, draws, losses,
        goals_scored, goals_conceded, goal_difference, points, manual_adjustment, adjustment_reason, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    for (const [, agg] of stats) {
      const adj = existingAdjustments.get(agg.playerId) || { manual_adjustment: 0, adjustment_reason: '' };
      const gd = agg.goalsScored - agg.goalsConceded;
      insertStmt.run(
        scopeKey,
        filterTournamentId,
        agg.playerId,
        agg.matchesPlayed,
        agg.wins,
        agg.draws,
        agg.losses,
        agg.goalsScored,
        agg.goalsConceded,
        gd,
        agg.points,
        adj.manual_adjustment,
        adj.adjustment_reason
      );
    }
  };

  if (tournamentId) {
    recomputeScope(`tournament:${tournamentId}`, tournamentId);
  }
  recomputeScope('global', null);

  // Check if any player moved up on global leaderboard
  if (prevRanks.size > 0) {
    const newRows = db
      .prepare(`
        SELECT le.player_id, pp.user_id
        FROM leaderboard_entries le
        JOIN player_profiles pp ON pp.id = le.player_id
        WHERE le.scope_key = 'global'
        ORDER BY (le.points + le.manual_adjustment) DESC, le.goal_difference DESC, le.goals_scored DESC, le.wins DESC, le.player_id ASC
      `)
      .all() as { player_id: number; user_id: number }[];
    newRows.forEach((row, idx) => {
      const newRank = idx + 1;
      const oldRank = prevRanks.get(row.player_id);
      if (oldRank && newRank < oldRank) {
        createNotification({
          userId: row.user_id,
          category: 'leaderboard',
          title: 'Leaderboard Position Improved',
          message: `Congratulations! Your leaderboard position has improved to #${newRank}.`,
          linkView: 'leaderboard',
          dedupeKey: `lb_up:${row.player_id}:r${newRank}:${Date.now()}`,
        });
      }
    });
  }
}

export function getSortedLeaderboard(tournamentId?: number | null) {
  const db = getDb();
  const scopeKey = tournamentId ? `tournament:${tournamentId}` : 'global';

  const rows = db
    .prepare(`
      SELECT
        le.player_id,
        pp.gaming_username,
        pp.country,
        pp.favourite_club,
        pp.avatar_url,
        pp.is_verified,
        le.matches_played,
        le.wins,
        le.draws,
        le.losses,
        le.goals_scored,
        le.goals_conceded,
        le.goal_difference,
        (le.points + le.manual_adjustment) AS total_points,
        le.points AS base_points,
        le.manual_adjustment,
        le.adjustment_reason
      FROM leaderboard_entries le
      JOIN player_profiles pp ON pp.id = le.player_id
      JOIN users u ON u.id = pp.user_id
      WHERE le.scope_key = ? AND u.status != 'banned'
      ORDER BY total_points DESC, le.goal_difference DESC, le.goals_scored DESC, le.wins DESC, pp.gaming_username ASC
    `)
    .all(scopeKey) as Array<{
      player_id: number;
      gaming_username: string;
      country: string;
      favourite_club: string;
      avatar_url: string;
      is_verified: number;
      matches_played: number;
      wins: number;
      draws: number;
      losses: number;
      goals_scored: number;
      goals_conceded: number;
      goal_difference: number;
      total_points: number;
      base_points: number;
      manual_adjustment: number;
      adjustment_reason: string;
    }>;

  // Apply Head-to-Head tie-breaker when players are tied on points, GD, and goals scored
  const h2hResults = (tournamentId
    ? db.prepare(`
        SELECT f.home_player_id, f.away_player_id, omr.home_score, omr.away_score
        FROM official_match_results omr
        JOIN fixtures f ON f.id = omr.fixture_id
        WHERE f.status = 'completed' AND f.tournament_id = ?
      `).all(tournamentId)
    : db.prepare(`
        SELECT f.home_player_id, f.away_player_id, omr.home_score, omr.away_score
        FROM official_match_results omr
        JOIN fixtures f ON f.id = omr.fixture_id
        WHERE f.status = 'completed'
      `).all()
  ) as { home_player_id: number; away_player_id: number; home_score: number; away_score: number }[];

  const h2hScore = (aId: number, bId: number): number => {
    let diff = 0;
    for (const m of h2hResults) {
      if (m.home_player_id === aId && m.away_player_id === bId) {
        if (m.home_score > m.away_score) diff += 1;
        else if (m.home_score < m.away_score) diff -= 1;
      } else if (m.home_player_id === bId && m.away_player_id === aId) {
        if (m.away_score > m.home_score) diff += 1;
        else if (m.away_score < m.home_score) diff -= 1;
      }
    }
    return diff;
  };

  rows.sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.goal_difference !== a.goal_difference) return b.goal_difference - a.goal_difference;
    if (b.goals_scored !== a.goals_scored) return b.goals_scored - a.goals_scored;
    const h2h = h2hScore(b.player_id, a.player_id);
    if (h2h !== 0) return h2h;
    return a.gaming_username.localeCompare(b.gaming_username);
  });

  return rows.map((row, idx) => ({
    position: idx + 1,
    ...row,
  }));
}
