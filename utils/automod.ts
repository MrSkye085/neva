import type { Message } from 'discord.js';
import type { AutoModRule, Severity } from '../types/index.js';

export interface AutoModViolation {
  rule: AutoModRule;
  severity: Severity;
  reason: string;
}

interface FloodState {
  timestamps: number[];
  lastTriggeredAt: number;
}

const floodHistory = new Map<string, FloodState>();

export function detectAutoModViolation(
  message: Message,
  enabledRules: AutoModRule[],
  bannedWords: string[],
): AutoModViolation | null {
  const content = message.content;
  const lowerContent = content.toLowerCase();

  if (
    enabledRules.includes('banned_words') &&
    bannedWords.some((word) => word && lowerContent.includes(word.toLowerCase()))
  ) {
    return {
      rule: 'banned_words',
      severity: 'low',
      reason: 'Message contained a configured banned word or phrase.',
    };
  }

  if (enabledRules.includes('spam_flood')) {
    const key = `${message.guildId}:${message.author.id}`;
    const now = Date.now();
    const state = floodHistory.get(key) ?? { timestamps: [], lastTriggeredAt: 0 };
    state.timestamps = [...state.timestamps.filter((timestamp) => now - timestamp < 10_000), now];
    floodHistory.set(key, state);

    if (floodHistory.size > 10_000) {
      for (const [entryKey, entry] of floodHistory) {
        if (entry.timestamps.length === 0 || now - entry.timestamps.at(-1)! > 60_000) {
          floodHistory.delete(entryKey);
        }
      }
    }

    if (state.timestamps.length >= 5 && now - state.lastTriggeredAt >= 30_000) {
      state.lastTriggeredAt = now;
      return {
        rule: 'spam_flood',
        severity: 'medium',
        reason: 'Sent five or more messages within ten seconds.',
      };
    }
  }

  if (
    enabledRules.includes('invite_links') &&
    /\b(?:https?:\/\/)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[a-z0-9-]+/i.test(content)
  ) {
    return {
      rule: 'invite_links',
      severity: 'medium',
      reason: 'Posted a Discord invite link.',
    };
  }

  if (
    enabledRules.includes('mass_mentions') &&
    (message.mentions.users.size + message.mentions.roles.size >= 5 ||
      /@everyone|@here/.test(content))
  ) {
    return {
      rule: 'mass_mentions',
      severity: 'high',
      reason: 'Used mass mentions.',
    };
  }

  if (enabledRules.includes('caps')) {
    const letters = content.match(/[a-z]/gi) ?? [];
    const uppercaseLetters = content.match(/[A-Z]/g) ?? [];
    if (letters.length >= 12 && uppercaseLetters.length / letters.length >= 0.8) {
      return {
        rule: 'caps',
        severity: 'low',
        reason: 'Message used excessive capital letters.',
      };
    }
  }

  return null;
}
