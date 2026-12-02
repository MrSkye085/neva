import Database from "better-sqlite3";
type BetterSqlite3Database = InstanceType<typeof Database>;
import type {
  UserRow,
  ModerationLogEntry,
  ServerConfigRow,
} from "../types/index.js";

// ─── Singleton DB (in-memory file) ───────────────────────────────────────────
export const db: BetterSqlite3Database = new Database("database/index.db");

db.exec(`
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
`);

const serverConfigColumns = db
  .prepare("PRAGMA table_info(server_config)")
  .all() as Array<{ name: string }>;
const existingServerConfigColumns = new Set(serverConfigColumns.map((column) => column.name));
const serverConfigMigrations = [
  ["moderator_role_ids", "TEXT NOT NULL DEFAULT '[]'"],
  ["member_role_id", "TEXT"],
  ["quarantine_role_id", "TEXT"],
  ["log_channel_id", "TEXT"],
  [
    "auto_mod_rules",
    "TEXT NOT NULL DEFAULT '[\"banned_words\",\"spam_flood\",\"invite_links\",\"mass_mentions\",\"caps\"]'",
  ],
  [
    "severity_punishments",
    "TEXT NOT NULL DEFAULT '{\"low\":\"warn\",\"medium\":\"timeout\",\"high\":\"kick\",\"critical\":\"ban\"}'",
  ],
] as const;

for (const [column, definition] of serverConfigMigrations) {
  if (!existingServerConfigColumns.has(column)) {
    db.exec(`ALTER TABLE server_config ADD COLUMN ${column} ${definition}`);
  }
}

// ─── User operations ──────────────────────────────────────────────────────────
export function getUser(userId: string): UserRow | undefined {
  return db.prepare("SELECT * FROM users WHERE user_id = ?").get(userId) as
    | UserRow
    | undefined;
}

export function upsertUser(
  user: Pick<UserRow, "user_id" | "username" | "discriminator">,
): void {
  db.prepare(
    `
    INSERT INTO users (user_id, username, discriminator)
    VALUES (?, ?, ?)
    ON CONFLICT (user_id) DO UPDATE SET
      username = excluded.username,
      discriminator = excluded.discriminator
  `,
  ).run(user.user_id, user.username, user.discriminator);
}

export function incrementWarnings(userId: string): number {
  const user = getUser(userId);
  const newCount = (user?.warnings || 0) + 1;
  db.prepare(
    "UPDATE users SET warnings = ?, last_warning_at = datetime('now') WHERE user_id = ?",
  ).run(newCount, userId);
  return newCount;
}

// ─── Moderation log ───────────────────────────────────────────────────────────
export function insertLog(
  entry: Pick<
    ModerationLogEntry,
    "user_id" | "moderator_id" | "action" | "reason" | "severity"
  >,
): ModerationLogEntry {
  const info = db
    .prepare(
      `INSERT INTO moderation_logs (user_id, moderator_id, action, reason, severity)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      entry.user_id,
      entry.moderator_id,
      entry.action,
      entry.reason,
      entry.severity,
    );
  return {
    id: info.lastInsertRowid as number,
    ...entry,
    created_at: new Date().toISOString(),
  } as ModerationLogEntry;
}

export function getLogsForUser(
  userId: string,
  limit = 50,
): ModerationLogEntry[] {
  return db
    .prepare(
      `SELECT * FROM moderation_logs
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
    )
    .all(userId, limit) as ModerationLogEntry[];
}

// ─── Server config ────────────────────────────────────────────────────────────
export function getServerConfig(serverId: string): ServerConfigRow | undefined {
  return db
    .prepare("SELECT * FROM server_config WHERE server_id = ?")
    .get(serverId) as ServerConfigRow | undefined;
}

export function upsertServerConfig(serverId: string): ServerConfigRow {
  db.prepare(
    `INSERT INTO server_config (
       server_id,
       banned_words,
       auto_mod_rules,
       severity_punishments
     ) VALUES (?, '[]', ?, ?)
     ON CONFLICT (server_id) DO NOTHING`,
  ).run(
    serverId,
    JSON.stringify(['banned_words', 'spam_flood', 'invite_links', 'mass_mentions', 'caps']),
    JSON.stringify({ low: 'warn', medium: 'timeout', high: 'kick', critical: 'ban' }),
  );
  return getServerConfig(serverId)!;
}

export function updateServerConfig(
  serverId: string,
  patch: Partial<
    Pick<
      ServerConfigRow,
      | 'mute_role_id'
      | 'warn_channel_id'
      | 'banned_words'
      | 'moderator_role_ids'
      | 'member_role_id'
      | 'quarantine_role_id'
      | 'log_channel_id'
      | 'auto_mod_rules'
      | 'severity_punishments'
    >
  >,
): ServerConfigRow {
  upsertServerConfig(serverId);
  const columnNames: Record<keyof typeof patch, string> = {
    mute_role_id: 'mute_role_id',
    warn_channel_id: 'warn_channel_id',
    banned_words: 'banned_words',
    moderator_role_ids: 'moderator_role_ids',
    member_role_id: 'member_role_id',
    quarantine_role_id: 'quarantine_role_id',
    log_channel_id: 'log_channel_id',
    auto_mod_rules: 'auto_mod_rules',
    severity_punishments: 'severity_punishments',
  };
  const fields = Object.keys(patch).map((key) => `${columnNames[key as keyof typeof patch]} = ?`);
  const values = Object.keys(patch).map((key) => patch[key as keyof typeof patch]);
  if (fields.length > 0) {
    db.prepare(`UPDATE server_config SET ${fields.join(', ')} WHERE server_id = ?`).run(
      ...values,
      serverId,
    );
  }
  return getServerConfig(serverId)!;
}
