-- Solve The Square: Cloudflare D1 Schema
-- Run locally:  npx wrangler d1 migrations apply solve-the-square-db --local
-- Run remotely: npx wrangler d1 migrations apply solve-the-square-db --remote

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  oauth_provider TEXT,
  oauth_subject TEXT,
  legal_version TEXT NOT NULL,
  legal_accepted_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_oauth ON users(oauth_provider, oauth_subject);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  level_key TEXT NOT NULL,
  best_time_ms INTEGER NOT NULL,
  best_score INTEGER NOT NULL,
  stars INTEGER NOT NULL DEFAULT 0,
  hints_used INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, mode, level_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS leaderboard_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  mode TEXT NOT NULL,
  period_key TEXT NOT NULL,
  score INTEGER NOT NULL,
  time_ms INTEGER NOT NULL,
  boards_cleared INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
  ON leaderboard_entries(mode, period_key, score DESC, time_ms ASC);
