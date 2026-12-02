import { ChannelType, type Guild, type TextChannel } from 'discord.js';
import type { ServerConfigRow } from '../types/index.js';
import { sendSafe } from './index.js';

export function getModerationLogChannel(
  guild: Guild,
  serverConfig?: ServerConfigRow,
): TextChannel | null {
  const channelId = serverConfig?.log_channel_id ?? serverConfig?.warn_channel_id;
  if (!channelId) return null;

  const channel = guild.channels.cache.get(channelId);
  if (!channel || channel.type !== ChannelType.GuildText) {
    console.error(`[Neva] Configured moderation log channel ${channelId} is unavailable.`);
    return null;
  }
  return channel;
}

export async function sendModerationLog(
  guild: Guild,
  serverConfig: ServerConfigRow | undefined,
  text: string,
  sourceChannelId?: string,
): Promise<void> {
  const channel = getModerationLogChannel(guild, serverConfig);
  if (channel && channel.id !== sourceChannelId) {
    await sendSafe(channel, text);
  }
}
