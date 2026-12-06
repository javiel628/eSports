import { getDb } from './connection.ts';

export function runMigrations(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('player', 'administrator')),
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended', 'banned')),
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS player_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      whatsapp_username TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL UNIQUE,
      gaming_username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      country TEXT NOT NULL,
      favourite_club TEXT NOT NULL,
      avatar_url TEXT DEFAULT '',
      is_verified INTEGER NOT NULL DEFAULT 0,
      rules_version_accepted TEXT NOT NULL,
      accepted_terms_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS administrator_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      admin_identifier TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT 'Chief Tournament Administrator',
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      two_factor_secret TEXT DEFAULT '',
      is_claimed INTEGER NOT NULL DEFAULT 0,
      last_login_at TEXT,
      last_login_ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('player', 'administrator')),
      expires_at TEXT NOT NULL,
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tournaments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      banner_url TEXT DEFAULT '',
      format TEXT NOT NULL CHECK(format IN ('knockout', 'league', 'group_stage', 'custom')),
      status TEXT NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming', 'registration_open', 'registration_closed', 'in_progress', 'completed', 'cancelled', 'archived')),
      registration_start TEXT NOT NULL,
      registration_end TEXT NOT NULL,
      start_date TEXT NOT NULL,
      max_players INTEGER NOT NULL DEFAULT 32,
      match_rules TEXT NOT NULL,
      entry_requirements TEXT NOT NULL,
      schedule_notes TEXT NOT NULL,
      qualification_rules TEXT NOT NULL,
      prize_info TEXT DEFAULT '',
      win_points INTEGER NOT NULL DEFAULT 3,
      draw_points INTEGER NOT NULL DEFAULT 1,
      loss_points INTEGER NOT NULL DEFAULT 0,
      tiebreaker_rules TEXT NOT NULL DEFAULT 'Points, Goal Difference, Goals Scored, Head-to-Head',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tournament_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'withdrawn')),
      rules_version_accepted TEXT NOT NULL,
      reviewed_by INTEGER REFERENCES users(id),
      review_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(tournament_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS tournament_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      group_name TEXT DEFAULT '',
      seed INTEGER DEFAULT 0,
      qualification_status TEXT NOT NULL DEFAULT 'active' CHECK(qualification_status IN ('active', 'qualified', 'eliminated')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(tournament_id, player_id)
    );

    CREATE TABLE IF NOT EXISTS tournament_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      version TEXT NOT NULL UNIQUE,
      tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      is_published INTEGER NOT NULL DEFAULT 1,
      published_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS fixtures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      home_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      away_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      stage TEXT NOT NULL DEFAULT 'League Round 1',
      group_name TEXT DEFAULT '',
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN (
        'scheduled', 'live', 'awaiting_result', 'result_submitted',
        'under_review', 'approved', 'disputed', 'completed', 'postponed', 'cancelled'
      )),
      rescheduled_reason TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS result_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fixture_id INTEGER NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
      submitted_by_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      home_score INTEGER NOT NULL CHECK(home_score >= 0 AND home_score <= 99),
      away_score INTEGER NOT NULL CHECK(away_score >= 0 AND away_score <= 99),
      evidence_url TEXT DEFAULT '',
      comments TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'more_evidence_requested')),
      reviewed_by INTEGER REFERENCES users(id),
      review_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS official_match_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fixture_id INTEGER NOT NULL UNIQUE REFERENCES fixtures(id) ON DELETE CASCADE,
      home_score INTEGER NOT NULL CHECK(home_score >= 0 AND home_score <= 99),
      away_score INTEGER NOT NULL CHECK(away_score >= 0 AND away_score <= 99),
      winner_player_id INTEGER REFERENCES player_profiles(id),
      is_walkover INTEGER NOT NULL DEFAULT 0,
      approved_by_admin_id INTEGER NOT NULL REFERENCES users(id),
      approved_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS score_audit_trail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fixture_id INTEGER NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
      admin_user_id INTEGER NOT NULL REFERENCES users(id),
      admin_identifier TEXT NOT NULL,
      previous_home_score INTEGER,
      previous_away_score INTEGER,
      new_home_score INTEGER,
      new_away_score INTEGER,
      action_type TEXT NOT NULL DEFAULT 'update',
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS match_evidence (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fixture_id INTEGER NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
      uploaded_by_user_id INTEGER NOT NULL REFERENCES users(id),
      submission_id INTEGER REFERENCES result_submissions(id) ON DELETE SET NULL,
      dispute_id INTEGER,
      file_url TEXT NOT NULL,
      caption TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS disputes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fixture_id INTEGER NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
      submitted_by_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      opponent_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      description TEXT NOT NULL,
      evidence_url TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'under_investigation', 'more_evidence_requested', 'resolved', 'rejected')),
      admin_decision TEXT DEFAULT '',
      resolved_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link_view TEXT DEFAULT '',
      link_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      dedupe_key TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, dedupe_key)
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      sound_enabled INTEGER NOT NULL DEFAULT 1,
      in_app_alerts INTEGER NOT NULL DEFAULT 1,
      mute_announcements INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'announcement' CHECK(category IN ('announcement', 'news', 'notice', 'banner')),
      is_pinned INTEGER NOT NULL DEFAULT 0,
      published_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS leaderboard_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scope_key TEXT NOT NULL,
      tournament_id INTEGER REFERENCES tournaments(id) ON DELETE CASCADE,
      player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      matches_played INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      goals_scored INTEGER NOT NULL DEFAULT 0,
      goals_conceded INTEGER NOT NULL DEFAULT 0,
      goal_difference INTEGER NOT NULL DEFAULT 0,
      points INTEGER NOT NULL DEFAULT 0,
      manual_adjustment INTEGER NOT NULL DEFAULT 0,
      adjustment_reason TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(scope_key, player_id)
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      badge_type TEXT NOT NULL DEFAULT 'trophy' CHECK(badge_type IN ('trophy', 'medal', 'milestone')),
      tournament_id INTEGER REFERENCES tournaments(id) ON DELETE SET NULL,
      awarded_by INTEGER REFERENCES users(id),
      awarded_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hall_of_fame (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tournament_id INTEGER REFERENCES tournaments(id) ON DELETE SET NULL,
      tournament_name TEXT NOT NULL,
      season_label TEXT NOT NULL,
      champion_player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      runner_up_player_id INTEGER REFERENCES player_profiles(id) ON DELETE SET NULL,
      trophy_title TEXT NOT NULL,
      record_notes TEXT DEFAULT '',
      final_score TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_identifier TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      affected_table TEXT NOT NULL,
      affected_record_id TEXT DEFAULT '',
      reason TEXT DEFAULT '',
      metadata_json TEXT DEFAULT '{}',
      ip_address TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS account_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL REFERENCES player_profiles(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'whatsapp_cloud',
      code_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'verified', 'expired')),
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_fixtures_tournament ON fixtures(tournament_id);
    CREATE INDEX IF NOT EXISTS idx_fixtures_status ON fixtures(status);
    CREATE INDEX IF NOT EXISTS idx_submissions_fixture ON result_submissions(fixture_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_leaderboard_scope ON leaderboard_entries(scope_key, points DESC, goal_difference DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
  `);
}
