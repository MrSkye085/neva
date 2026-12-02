import { PermissionFlagsBits, type Guild, type GuildMember } from 'discord.js';
import {
  incrementWarnings,
  insertLog,
  upsertUser,
} from '../database/database.js';
import type {
  PunishmentAction,
  ServerConfigRow,
  Severity,
} from '../types/index.js';
import { config } from '../config/env.js';
import {
  getModeratorRoleIds,
  getSeverityPunishment,
} from './moderationConfig.js';

export async function applyPunishment(
  guild: Guild,
  target: GuildMember,
  action: PunishmentAction,
  reason: string,
  severity: Severity,
  moderatorId: string,
  serverConfig?: ServerConfigRow,
): Promise<string> {
  if (action === 'warn') {
    upsertUser({
      user_id: target.id,
      username: target.user.username,
      discriminator: target.user.discriminator,
    });
    const warningCount = incrementWarnings(target.id);
    insertLog({
      user_id: target.id,
      moderator_id: moderatorId,
      action: 'warn',
      reason,
      severity,
    });
    try {
      await target.send(`⚠️ **Warning #${warningCount}**\n\n${reason}\n\nReview the server rules.`);
    } catch (error) {
      console.error('[Neva] Could not DM warning:', (error as Error).message);
    }

    const escalation = warningCount >= 3
      ? getSeverityPunishment(serverConfig, 'medium')
      : null;
    if (escalation && escalation !== 'warn') {
      const escalationResult = await applyPunishment(
        guild,
        target,
        escalation,
        `Automatic escalation after ${warningCount} warnings: ${reason}`,
        'medium',
        'system',
        serverConfig,
      );
      return `⚠️ Warned ${target.user.username} (#${warningCount}); automatic escalation: ${escalationResult}`;
    }
    return `⚠️ Warned ${target.user.username} (#${warningCount}): ${reason}`;
  }

  if (action === 'timeout') {
    const botMember = guild.members.me;
    if (!botMember?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      throw new Error('I do not have permission to timeout members.');
    }
    await target.timeout(config.muteDurationMinutes * 60 * 1000, reason);
    insertLog({
      user_id: target.id,
      moderator_id: moderatorId,
      action: 'timeout',
      reason,
      severity,
    });
    return `🔇 Timed out ${target.user.username} for ${config.muteDurationMinutes} minutes: ${reason}`;
  }

  if (action === 'kick') {
    await target.kick(reason);
    insertLog({
      user_id: target.id,
      moderator_id: moderatorId,
      action: 'kick',
      reason,
      severity,
    });
    return `🦵 Kicked ${target.user.username}: ${reason}`;
  }

  if (action === 'ban') {
    await target.ban({ reason });
    insertLog({
      user_id: target.id,
      moderator_id: moderatorId,
      action: 'ban',
      reason,
      severity,
    });
    return `🚫 Banned ${target.user.username}: ${reason}`;
  }

  if (action === 'demote') {
    const moderatorRoleIds = getModeratorRoleIds(serverConfig);
    const memberRoleId = serverConfig?.member_role_id;
    if (moderatorRoleIds.length === 0 || !memberRoleId) {
      throw new Error('Configure moderator roles and a member role before using demote.');
    }

    const rolesToRemove = moderatorRoleIds.filter((roleId) => target.roles.cache.has(roleId));
    if (rolesToRemove.length === 0) {
      throw new Error(`${target.user.username} has none of the configured moderator roles.`);
    }
    const botMember = guild.members.me;
    if (!botMember?.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('I do not have permission to manage roles.');
    }
    const memberRole = guild.roles.cache.get(memberRoleId);
    if (!memberRole || memberRole.managed || memberRole.position >= botMember.roles.highest.position) {
      throw new Error('The configured member role is missing or above my highest role.');
    }

    await target.roles.remove(rolesToRemove, reason);
    await target.roles.add(memberRole, reason);
    insertLog({
      user_id: target.id,
      moderator_id: moderatorId,
      action: 'demote',
      reason,
      severity,
    });
    return `⬇️ Demoted ${target.user.username} and assigned the member role: ${reason}`;
  }

  const quarantineRoleId = serverConfig?.quarantine_role_id;
  if (!quarantineRoleId) {
    throw new Error('Configure a quarantine role before using quarantine.');
  }
  const botMember = guild.members.me;
  const quarantineRole = guild.roles.cache.get(quarantineRoleId);
  if (
    !botMember?.permissions.has(PermissionFlagsBits.ManageRoles) ||
    !quarantineRole ||
    quarantineRole.managed ||
    quarantineRole.position >= botMember.roles.highest.position
  ) {
    throw new Error('The quarantine role is missing or I cannot manage it.');
  }

  await target.roles.add(quarantineRole, reason);
  insertLog({
    user_id: target.id,
    moderator_id: moderatorId,
    action: 'quarantine',
    reason,
    severity,
  });
  return `🔒 Quarantined ${target.user.username}: ${reason}`;
}
