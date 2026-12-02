-- Neva database schema
-- Auto-created at runtime by database/database.ts via better-sqlite3

CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  username TEXT,
  discriminator TEXT,
  warnings INTEGER DEFAULT 0,
  last_warning_at TEXT
);

CREATE TABLE IF NOT EXISTS moderation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS server_config (
  server_id TEXT PRIMARY KEY,
  mute_role_id TEXT,
  warn_channel_id TEXT,
  banned_words TEXT DEFAULT '[]',
  moderator_role_ids TEXT NOT NULL DEFAULT '[]',
  member_role_id TEXT,
  quarantine_role_id TEXT,
  log_channel_id TEXT,
  auto_mod_rules TEXT NOT NULL DEFAULT '["banned_words","spam_flood","invite_links","mass_mentions","caps"]',
  severity_punishments TEXT NOT NULL DEFAULT '{"low":"warn","medium":"timeout","high":"kick","critical":"ban"}'
);
