import { Client, GuildMember, TextChannel } from 'discord.js';
import type { EventManager } from '../types/index.js';
import type { Action, Severity } from '../types/index.js';
import { parseMention, hasModerateMembers, sendSafe } from '../utils/index.js';
import { classifyMessage } from '../utils/grop.js';
import { getUser, incrementWarnings, insertLog, getLogsForUser } from '../database/database.js';
import { config } from '../config/env.js';

export const event = {
  on: (client: Client, manager: EventManager) => {
    client.on('messageCreate', async (message) => {
      if (message.author.bot) return;
      if (!message.guild) return;
      if (!client.user) return;

      const { mentioned, content } = parseMention(message.content, client.user.id);
      if (!mentioned || content.length === 0) return;

      console.log(`[Neva] Mention from ${message.author.tag}: "${content}"`);

      // Target = second mention besides the bot
      const otherMentions = message.mentions.users.filter((u) => u.id !== client.user!.id);
      let targetUser: GuildMember | undefined;
      if (otherMentions.size > 0 && message.guild) {
        targetUser = message.guild.members.cache.get(otherMentions.first()!.id);
      }

      await handleModeration(message, content, targetUser, manager);
    });
  },
};

// ─── Moderation handler ────────────────────────────────────────────────────────
async function handleModeration(
  message: import('discord.js').Message,
  content: string,
  targetUser: GuildMember | undefined,
  manager: EventManager,
) {
  const userId = message.author.id;
  const channel = manager.resolveTextChannel(message.channel) ?? null;

  if (!message.guild) {
    await sendSafe(channel, 'This bot only works in server channels.');
    return;
  }
  const guild = message.guild;

  if (channel) {
    await channel.sendTyping().catch((err) => {
      console.error('[Neva] Typing indicator failed:', (err as Error).message);
    });
  }

  const typingInterval = channel
    ? setInterval(() => {
        void channel.sendTyping().catch((err) => {
          console.error('[Neva] Typing indicator failed:', (err as Error).message);
        });
      }, 8000)
    : null;

  // Warning context
  let warningContext = '';
  if (targetUser) {
    const record = getUser(targetUser.id);
    if (record) {
      warningContext = `\n\nThe target user ${targetUser.user.username} has ${record.warnings} prior warning(s).`;
    }
  }

  const systemPrompt = `You are Neva, an AI-powered Discord moderation assistant. Analyze messages where a user mentioned you (@Neva) and decide on a moderation action.

Return this exact JSON shape:
{"action":"warn|mute|kick|ban|none|respond","severity":"low|medium|high|critical","reason":"brief explanation"}
Do not include hidden reasoning, analysis, or extra fields.

Guidelines:
- warn: minor rule violation. Increment warnings; 3 warnings = auto-mute.
- mute: disruptive behavior, spam, mild inappropriate content. 10-minute timeout.
- kick: serious rule-breaking, harassment, multiple prior warnings.
- ban: hate speech, threats, extreme harassment, illegal content.
- none: no action needed, reply explaining why.
- respond: conversational question — reply helpfully.

Fair and proportional. 3+ warnings = automatic mute recommendation.
CRITICAL = ban, HIGH = kick or mute, MEDIUM = warn or mute, LOW = warn.
If no violation is described, set ACTION to "respond".` + warningContext;

  const userPrompt =
    `Mentioning user: ${message.author.username} (ID: ${message.author.id})\n` +
    (targetUser ? `Target user: ${targetUser.user.username} (ID: ${targetUser.id})\n` : '') +
    `Message: "${content}"\n` +
    `Server: ${guild.name} (ID: ${guild.id})`;

  try {
    const decision = await classifyMessage(systemPrompt, userPrompt);
    if (typingInterval) clearInterval(typingInterval);
    console.log(`[Neva] Decision — Action: ${decision.action}, Severity: ${decision.severity}, Reason: ${decision.reason}`);

    const textChannel = manager.resolveTextChannel(message.channel) ?? null;

    if (decision.action === 'warn' && targetUser) {
      const newWarnings = incrementWarnings(targetUser.id);
      insertLog({ user_id: targetUser.id, moderator_id: userId, action: 'warn', reason: decision.reason, severity: decision.severity });
      try {
        await targetUser.send(`⚠️ **Warning #${newWarnings}**\n\n${decision.reason}\n\nReview the server rules. Further violations may result in a mute.`);
      } catch {
        // DM failed — not critical
      }
      await sendSafe(textChannel, `⚠️ **Warning issued** to ${targetUser.user.username} (#${newWarnings}): ${decision.reason}`);

      if (newWarnings >= 3) {
        await escalateMute(guild, targetUser, decision.reason, channel);
      }

    } else if (decision.action === 'mute' && targetUser) {
      await escalateMute(guild, targetUser, decision.reason, channel);
      insertLog({ user_id: targetUser.id, moderator_id: userId, action: 'mute', reason: decision.reason, severity: decision.severity });

    } else if (decision.action === 'kick' && targetUser) {
      try {
        await targetUser.kick(decision.reason);
        insertLog({ user_id: targetUser.id, moderator_id: userId, action: 'kick', reason: decision.reason, severity: decision.severity });
        await sendSafe(textChannel, `🦵 **Kicked** ${targetUser.user.username}: ${decision.reason}`);
      } catch (err) {
        console.error('[Neva] Kick failed:', (err as Error).message);
        await sendSafe(textChannel, `❌ Failed to kick ${targetUser.user.username}: ${(err as Error).message}`);
      }

    } else if (decision.action === 'ban' && targetUser) {
      try {
        await targetUser.ban({ reason: decision.reason });
        insertLog({ user_id: targetUser.id, moderator_id: userId, action: 'ban', reason: decision.reason, severity: decision.severity });
        await sendSafe(textChannel, `🚫 **Banned** ${targetUser.user.username}: ${decision.reason}`);
      } catch (err) {
        console.error('[Neva] Ban failed:', (err as Error).message);
        await sendSafe(textChannel, `❌ Failed to ban ${targetUser.user.username}: ${(err as Error).message}`);
      }

    } else if (decision.action === 'none' || decision.action === 'respond') {
      const replyText = decision.action === 'respond'
        ? decision.reason
        : decision.reason;
      await message.reply(replyText);
    }

  } catch (err) {
    if (typingInterval) clearInterval(typingInterval);
    console.error('[Neva] AI Error:', (err as Error).message);
    await sendSafe(channel, '❌ Sorry, I encountered an error while processing your request. Please try again.');
  }
}

// ─── Mute escalation ──────────────────────────────────────────────────────────
async function escalateMute(
  guild: import('discord.js').Guild,
  targetUser: GuildMember,
  reason: string,
  channel: TextChannel | null,
) {
  if (!hasModerateMembers(guild.members.me!)) {
    await sendSafe(channel, '❌ I do not have permission to mute members.');
    return;
  }
  try {
    await targetUser.timeout(config.muteDurationMinutes * 60 * 1000, reason);
    insertLog({ user_id: targetUser.id, moderator_id: 'system', action: 'mute', reason, severity: 'medium' });
    await sendSafe(channel, `🔇 **Muted** ${targetUser.user.username} for ${config.muteDurationMinutes} minutes: ${reason}`);
  } catch (err) {
    console.error('[Neva] Mute failed:', (err as Error).message);
    await sendSafe(channel, `❌ Failed to mute ${targetUser.user.username}: ${(err as Error).message}`);
  }
}
