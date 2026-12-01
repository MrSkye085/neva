import { GuildMember, TextChannel, User, Message, PermissionsBitField } from 'discord.js';
import { EventManager } from '../types/index.js';

// ─── Mention parser ───────────────────────────────────────────────────────────
export function parseMention(message: string, botUserId: string): { mentioned: boolean; content: string } {
  const cleaned = message
    .replace(new RegExp(`<@!?${botUserId}>`, 'g'), '')
    .trim();
  const mentioned =
    message.includes(`<@${botUserId}>`) || message.includes(`<@!${botUserId}>`);
  return { mentioned, content: cleaned };
}

// ─── Permission helper ────────────────────────────────────────────────────────
export function hasModerateMembers(member: GuildMember): boolean {
  return member.permissions.has(PermissionsBitField.Flags.ModerateMembers);
}

// ─── Safe TextChannel sender ──────────────────────────────────────────────────
export async function sendSafe(
  channel: TextChannel | null,
  text: string,
): Promise<void> {
  if (!channel) return;
  try {
    await channel.send(text);
  } catch (err) {
    console.error('[Neva] Send failed:', (err as Error).message);
  }
}
