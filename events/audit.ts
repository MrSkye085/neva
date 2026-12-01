import { Client, AuditLogEvent } from 'discord.js';
import type { EventManager } from '../types/index.js';
import { getLogsForUser } from '../database/database.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('guildCreate', (guild) => {
      console.log(`[Neva] Joined guild: ${guild.name} (${guild.id})`);
      captureRecentAudit(guild);
    });

    client.on('guildUpdate', (guild) => {
      captureRecentAudit(guild);
    });
  },
};

/** Snapshot recent moderation-relevant audit entries */
async function captureRecentAudit(guild: import('discord.js').Guild) {
  try {
    const entries = await guild.fetchAuditLogs({ limit: 20 }).catch(() => null);

    if (!entries?.entries) return;

    if (!entries?.entries) return;
    for (const [, entry] of entries.entries) {
      const target = entry.target;
      if (target && 'id' in target && typeof target.id === 'string') {
        const reason = (entry.reason ?? '').trim();
        const actionLabel = describeAuditAction(entry.action);
        const targetId = (target as { id: string }).id;
        const targetTag = 'tag' in target ? (target as { tag?: string }).tag ?? targetId : targetId;
        if (reason || actionLabel) {
          console.log(`[Neva][Audit] ${guild.name}: ${actionLabel} on ${targetTag} — ${reason || 'no reason'}`);
        }
      }
    }
  } catch (err) {
    console.error('[Neva] Audit log fetch failed:', (err as Error).message);
  }
}

function describeAuditAction(action: AuditLogEvent): string {
  switch (action) {
    case AuditLogEvent.MemberBanAdd:
      return 'Ban';
    case AuditLogEvent.MemberBanRemove:
      return 'Unban';
    case AuditLogEvent.MemberKick:
      return 'Kick';
    case AuditLogEvent.MemberUpdate:
      return 'MemberUpdate';
    case AuditLogEvent.MemberMove:
      return 'MemberMove';
    case AuditLogEvent.MemberUpdate:
      return 'MemberUpdate';
    case AuditLogEvent.MessageDelete:
      return 'MessageDelete';
    default:
      return `Audit:${action}`;
  }
}
