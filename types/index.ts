import { GuildMember, TextChannel, User, Message } from 'discord.js';

// ─── AI Decision ──────────────────────────────────────────────────────────────
export interface AiDecision {
  action: Action;
  severity: Severity;
  reason: string;
  response: string;
}

export type PunishmentAction = 'warn' | 'timeout' | 'kick' | 'ban' | 'demote' | 'quarantine';
export type Action = PunishmentAction | 'mute' | 'none' | 'respond';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type AutoModRule =
  | 'banned_words'
  | 'spam_flood'
  | 'invite_links'
  | 'mass_mentions'
  | 'caps';

export type SeverityPunishments = Record<Severity, PunishmentAction>;

// ─── Moderation Log Row ───────────────────────────────────────────────────────
export interface ModerationLogEntry {
  id?: number;
  user_id: string;
  moderator_id: string;
  action: Action;
  reason: string;
  severity: Severity;
  created_at?: string;
}

// ─── User Row ─────────────────────────────────────────────────────────────────
export interface UserRow {
  user_id: string;
  username: string;
  discriminator: string;
  warnings: number;
  last_warning_at?: string;
}

// ─── Server Config Row ────────────────────────────────────────────────────────
export interface ServerConfigRow {
  server_id: string;
  mute_role_id?: string;
  warn_channel_id?: string | null;
  banned_words?: string;
  moderator_role_ids?: string;
  member_role_id?: string | null;
  quarantine_role_id?: string | null;
  log_channel_id?: string | null;
  auto_mod_rules?: string;
  severity_punishments?: string;
}

// ─── Mention Parse Result ─────────────────────────────────────────────────────
export interface MentionResult {
  mentioned: boolean;
  content: string;
}

// ─── Event Handler Shape ──────────────────────────────────────────────────────
export type EventHandler = {
  once?: (client: import('discord.js').Client) => void | Promise<void>;
  on?: (
    client: import('discord.js').Client,
    manager: EventManager,
  ) => void | Promise<void>;
};

// ─── Event Manager ────────────────────────────────────────────────────────────
export class EventManager {
  constructor(public client: import('discord.js').Client) {}

  /** Resolve a channel to TextChannel if possible */
  resolveTextChannel(channel: import('discord.js').Channel): TextChannel | null {
    if (channel.isTextBased()) return channel as TextChannel;
    return null;
  }

  /** Resolve a user mention to a GuildMember when in a guild */
  resolveMember(user: User): GuildMember | null {
    const guild = this.client.guilds.cache.get(user.id);
    if (!guild) return null;
    return guild.members.cache.get(user.id) ?? null;
  }
}
