import { z } from 'zod';
import type {
  AutoModRule,
  PunishmentAction,
  ServerConfigRow,
  Severity,
  SeverityPunishments,
} from '../types/index.js';

export const autoModRules = [
  'banned_words',
  'spam_flood',
  'invite_links',
  'mass_mentions',
  'caps',
] as const satisfies readonly AutoModRule[];

export const punishmentActions = [
  'warn',
  'timeout',
  'kick',
  'ban',
  'demote',
  'quarantine',
] as const satisfies readonly PunishmentAction[];

export const defaultSeverityPunishments: SeverityPunishments = {
  low: 'warn',
  medium: 'timeout',
  high: 'kick',
  critical: 'ban',
};

const autoModRuleSchema = z.enum(autoModRules);
const punishmentActionSchema = z.enum(punishmentActions);
const severityPunishmentsSchema = z.object({
  low: punishmentActionSchema,
  medium: punishmentActionSchema,
  high: punishmentActionSchema,
  critical: punishmentActionSchema,
});
const moderatorRoleIdsSchema = z.array(z.string().regex(/^\d+$/));

export function getAutoModRules(config?: ServerConfigRow): AutoModRule[] {
  if (!config?.auto_mod_rules) return ['banned_words'];
  return z.array(autoModRuleSchema).parse(JSON.parse(config.auto_mod_rules));
}

export function validateAutoModRules(value: unknown): AutoModRule[] {
  return z.array(autoModRuleSchema).parse(value);
}

export function getModeratorRoleIds(config?: ServerConfigRow): string[] {
  if (!config?.moderator_role_ids) return [];
  return moderatorRoleIdsSchema.parse(JSON.parse(config.moderator_role_ids));
}

export function getSeverityPunishment(
  config: ServerConfigRow | undefined,
  severity: Severity,
): PunishmentAction {
  if (!config?.severity_punishments) return defaultSeverityPunishments[severity];
  const punishments = severityPunishmentsSchema.parse(
    JSON.parse(config.severity_punishments),
  );
  return punishments[severity];
}

export function parseSeverityPunishments(value: unknown): SeverityPunishments {
  return severityPunishmentsSchema.parse(value);
}
