import {
  Client,
  SlashCommandBuilder,
  PermissionFlagsBits,
  GuildMember,
  ChannelType,
  TextInputStyle,
  type ChatInputCommandInteraction,
  type Guild,
  type Role,
} from 'discord.js';
import {
  ChannelSelectMenuBuilder,
  LabelBuilder,
  ModalBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
} from '@discordjs/builders';
import type { EventManager } from '../types/index.js';
import { joinVoiceChannel, getVoiceConnection, entersState, VoiceConnectionStatus } from '@discordjs/voice';
import { getServerConfig, upsertServerConfig, updateServerConfig } from '../database/database.js';
import { sendSafe } from '../utils/index.js';
import { startVoiceModeration, stopVoiceModeration } from '../utils/voiceModeration.js';
import {
  autoModRules,
  getAutoModRules,
  getModeratorRoleIds,
  getSeverityPunishment,
  parseSeverityPunishments,
  punishmentActions,
  validateAutoModRules,
} from '../utils/moderationConfig.js';
import { z } from 'zod';

const setupModalIds = {
  server: 'setup:server',
  automod: 'setup:automod',
  punishments: 'setup:punishments',
} as const;

const ruleLabels: Record<(typeof autoModRules)[number], string> = {
  banned_words: 'Banned words',
  spam_flood: 'Spam and message floods',
  invite_links: 'Discord invite links',
  mass_mentions: 'Mass mentions',
  caps: 'Excessive caps',
};

const punishmentLabels: Record<(typeof punishmentActions)[number], string> = {
  warn: 'Warn',
  timeout: 'Timeout',
  kick: 'Kick',
  ban: 'Ban',
  demote: 'Demote',
  quarantine: 'Quarantine',
};

const bannedWordsSchema = z.array(z.string().trim().min(1).max(100)).max(100);

function makeRoleSelect(customId: string, roleIds: string[], maxValues: number) {
  const menu = new RoleSelectMenuBuilder()
    .setCustomId(customId)
    .setMinValues(0)
    .setMaxValues(maxValues);
  const validIds = roleIds.filter((roleId) => /^\d+$/.test(roleId));
  if (validIds.length > 0) menu.setDefaultRoles(...validIds.slice(0, maxValues));
  return menu;
}

function validateAssignableRole(guild: Guild, role: Role | undefined, label: string): void {
  const botMember = guild.members.me;
  if (
    !role ||
    role.id === guild.id ||
    role.managed ||
    !botMember ||
    !botMember.permissions.has(PermissionFlagsBits.ManageRoles) ||
    role.position >= botMember.roles.highest.position
  ) {
    throw new Error(`${label} must be a manageable role below the bot's highest role.`);
  }
}

function validatePunishmentRoleConfig(
  punishments: ReturnType<typeof parseSeverityPunishments>,
  moderatorRoleIds: string[],
  memberRoleId?: string | null,
  quarantineRoleId?: string | null,
): void {
  if (
    Object.values(punishments).includes('demote') &&
    (moderatorRoleIds.length === 0 || !memberRoleId)
  ) {
    throw new Error('Demote punishment requires moderator roles and a member role.');
  }
  if (Object.values(punishments).includes('quarantine') && !quarantineRoleId) {
    throw new Error('Quarantine punishment requires a configured quarantine role.');
  }
}

function createServerSetupModal(guild: Guild): ModalBuilder {
  const current = upsertServerConfig(guild.id);
  const moderatorRoleIds = getModeratorRoleIds(current).filter((id) => guild.roles.cache.has(id));
  const memberRoleId = current.member_role_id && guild.roles.cache.has(current.member_role_id)
    ? [current.member_role_id]
    : [];
  const quarantineRoleId = current.quarantine_role_id && guild.roles.cache.has(current.quarantine_role_id)
    ? [current.quarantine_role_id]
    : [];
  const logChannelIds = current.log_channel_id && guild.channels.cache.has(current.log_channel_id)
    ? [current.log_channel_id]
    : [];

  const moderatorRoles = makeRoleSelect('setup:moderators', moderatorRoleIds, 25);
  const memberRole = makeRoleSelect('setup:member-role', memberRoleId, 1);
  const quarantineRole = makeRoleSelect('setup:quarantine-role', quarantineRoleId, 1);
  const logChannel = new ChannelSelectMenuBuilder()
    .setCustomId('setup:log-channel')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(0)
    .setMaxValues(1);
  if (logChannelIds.length > 0) logChannel.setDefaultChannels(...logChannelIds);

  return new ModalBuilder()
    .setCustomId(setupModalIds.server)
    .setTitle('Neva server setup')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Moderator roles')
        .setDescription('Only selected roles and server administrators can request moderation actions.')
        .setRoleSelectMenuComponent(moderatorRoles),
      new LabelBuilder()
        .setLabel('Member role')
        .setDescription('Assigned to new members and members who are demoted.')
        .setRoleSelectMenuComponent(memberRole),
      new LabelBuilder()
        .setLabel('Quarantine role')
        .setDescription('Configure this role to restrict access to server channels.')
        .setRoleSelectMenuComponent(quarantineRole),
      new LabelBuilder()
        .setLabel('Moderation log channel')
        .setDescription('Choose where moderation actions are recorded.')
        .setChannelSelectMenuComponent(logChannel),
    );
}

function createAutoModModal(guild: Guild): ModalBuilder {
  const current = upsertServerConfig(guild.id);
  const selectedRules = getAutoModRules(current);
  const rulesMenu = new StringSelectMenuBuilder()
    .setCustomId('setup:auto-mod-rules')
    .setMinValues(0)
    .setMaxValues(autoModRules.length)
    .addOptions(
      ...autoModRules.map((rule) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(ruleLabels[rule])
          .setValue(rule)
          .setDefault(selectedRules.includes(rule)),
      ),
    );

  const bannedWords = bannedWordsSchema.parse(JSON.parse(current.banned_words || '[]'));
  const bannedWordsInput = new TextInputBuilder()
    .setCustomId('setup:banned-words')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(false)
    .setMaxLength(1000)
    .setPlaceholder('word one, word two, phrase three')
    .setLabel('Banned words and phrases');
  if (bannedWords.length > 0) bannedWordsInput.setValue(bannedWords.join(', '));

  return new ModalBuilder()
    .setCustomId(setupModalIds.automod)
    .setTitle('Auto-moderation rules')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Enabled rules')
        .setDescription('Select the automatic checks to enable for server messages.')
        .setStringSelectMenuComponent(rulesMenu),
      new LabelBuilder()
        .setLabel('Banned words')
        .setDescription('Comma-separated words or phrases. Leave blank to clear the list.')
        .setTextInputComponent(bannedWordsInput),
    );
}

function createPunishmentModal(guild: Guild): ModalBuilder {
  const current = upsertServerConfig(guild.id);
  const menuForSeverity = (severity: 'low' | 'medium' | 'high' | 'critical') =>
    new StringSelectMenuBuilder()
      .setCustomId(`setup:punishment:${severity}`)
      .setMinValues(1)
      .setMaxValues(1)
      .addOptions(
        ...punishmentActions.map((action) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(punishmentLabels[action])
            .setValue(action)
            .setDefault(getSeverityPunishment(current, severity) === action),
        ),
      );

  return new ModalBuilder()
    .setCustomId(setupModalIds.punishments)
    .setTitle('Punishment by severity')
    .addLabelComponents(
      new LabelBuilder().setLabel('Low severity').setStringSelectMenuComponent(menuForSeverity('low')),
      new LabelBuilder().setLabel('Medium severity').setStringSelectMenuComponent(menuForSeverity('medium')),
      new LabelBuilder().setLabel('High severity').setStringSelectMenuComponent(menuForSeverity('high')),
      new LabelBuilder().setLabel('Critical severity').setStringSelectMenuComponent(menuForSeverity('critical')),
    );
}

async function showSetupModal(
  interaction: ChatInputCommandInteraction,
  guild: Guild,
  createModal: (guild: Guild) => ModalBuilder,
): Promise<void> {
  try {
    await interaction.showModal(createModal(guild));
  } catch (error) {
    console.error('[Neva] Could not open setup form:', (error as Error).message);
    await interaction.reply({
      content: `Could not open setup form: ${(error as Error).message}`,
      ephemeral: true,
    });
  }
}

export const setupCommand = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('Configure Neva for this server')
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
  .addSubcommand((sc) =>
    sc
      .setName('configure')
      .setDescription('Open the server roles and logging setup form'),
  )
  .addSubcommand((sc) =>
    sc
      .setName('automod')
      .setDescription('Configure auto-moderation rules in a form'),
  )
  .addSubcommand((sc) =>
    sc
      .setName('punishments')
      .setDescription('Choose punishments for each severity level'),
  )
  .addSubcommand((sc) =>
    sc
      .setName('view')
      .setDescription('Show the current server configuration'),
  )
  .addSubcommand((sc) =>
    sc
      .setName('mute-role')
      .setDescription('Set the mute role')
      .addRoleOption((o) => o.setName('role').setDescription('Mute role').setRequired(true)),
  )
  .addSubcommand((sc) =>
    sc
      .setName('warn-channel')
      .setDescription('Set the warning log channel')
      .addChannelOption((o) =>
        o
          .setName('channel')
          .setDescription('Channel for warnings')
          .addChannelTypes(ChannelType.GuildText)
          .setRequired(true),
      ),
  )
  .addSubcommand((sc) =>
    sc
      .setName('bad-words')
      .setDescription('Set extra banned words (comma separated)')
      .addStringOption((o) => o.setName('words').setDescription('Comma separated words').setRequired(true)),
  );

export const joinCommand = new SlashCommandBuilder()
  .setName('join')
  .setDescription('Make Neva join your current voice channel');

export const leaveCommand = new SlashCommandBuilder()
  .setName('leave')
  .setDescription('Make Neva leave the voice channel');

export const commands = [setupCommand, joinCommand, leaveCommand];

export const event = {
  on: (client: Client, manager: EventManager) => {
    client.on('interactionCreate', async (interaction) => {
      if (interaction.isModalSubmit()) {
        if (
          interaction.customId !== setupModalIds.server &&
          interaction.customId !== setupModalIds.automod &&
          interaction.customId !== setupModalIds.punishments
        ) {
          return;
        }
        if (!interaction.guild) {
          await interaction.reply({ content: 'This form only works in a server.', ephemeral: true });
          return;
        }
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
          await interaction.reply({
            content: 'Only server administrators can change Neva setup.',
            ephemeral: true,
          });
          return;
        }

        try {
          if (interaction.customId === setupModalIds.server) {
            const moderatorRoles = interaction.fields.getSelectedRoles('setup:moderators');
            const selectedModeratorRoleIds = [...(moderatorRoles?.keys() ?? [])];
            if (selectedModeratorRoleIds.includes(interaction.guild.id)) {
              throw new Error('The @everyone role cannot be a moderator role.');
            }
            const botMember = interaction.guild.members.me;
            for (const roleId of selectedModeratorRoleIds) {
              const role = interaction.guild.roles.cache.get(roleId);
              if (!role || role.managed || !botMember || role.position >= botMember.roles.highest.position) {
                throw new Error('Every moderator role must be below the bot role so demotion can remove it.');
              }
            }

            const memberRoleId = interaction.fields.getSelectedRoles('setup:member-role')?.first()?.id;
            const quarantineRoleId = interaction.fields.getSelectedRoles('setup:quarantine-role')?.first()?.id;
            const memberRole = memberRoleId
              ? interaction.guild.roles.cache.get(memberRoleId)
              : undefined;
            const quarantineRole = quarantineRoleId
              ? interaction.guild.roles.cache.get(quarantineRoleId)
              : undefined;
            if (memberRole) validateAssignableRole(interaction.guild, memberRole, 'Member role');
            if (quarantineRole) validateAssignableRole(interaction.guild, quarantineRole, 'Quarantine role');
            if (memberRole && quarantineRole && memberRole.id === quarantineRole.id) {
              throw new Error('Member and quarantine roles must be different roles.');
            }
            if (
              (memberRole && selectedModeratorRoleIds.includes(memberRole.id)) ||
              (quarantineRole && selectedModeratorRoleIds.includes(quarantineRole.id))
            ) {
              throw new Error('Member and quarantine roles cannot also be moderator roles.');
            }
            const currentConfig = upsertServerConfig(interaction.guild.id);
            const currentPunishments = currentConfig.severity_punishments
              ? parseSeverityPunishments(JSON.parse(currentConfig.severity_punishments))
              : parseSeverityPunishments({
                  low: 'warn',
                  medium: 'timeout',
                  high: 'kick',
                  critical: 'ban',
                });
            validatePunishmentRoleConfig(
              currentPunishments,
              selectedModeratorRoleIds,
              memberRole?.id,
              quarantineRole?.id,
            );

            const selectedLogChannelId = interaction.fields.getSelectedChannels('setup:log-channel')?.first()?.id;
            const selectedLogChannel = selectedLogChannelId
              ? interaction.guild.channels.cache.get(selectedLogChannelId)
              : undefined;
            const logChannel = selectedLogChannel?.isTextBased() ? selectedLogChannel : undefined;
            if (
              logChannel &&
              (!botMember ||
                !logChannel.permissionsFor(botMember)?.has(PermissionFlagsBits.ViewChannel) ||
                !logChannel.permissionsFor(botMember)?.has(PermissionFlagsBits.SendMessages))
            ) {
              throw new Error('I need View Channel and Send Messages access to the logging channel.');
            }

            updateServerConfig(interaction.guild.id, {
              moderator_role_ids: JSON.stringify(selectedModeratorRoleIds),
              member_role_id: memberRole?.id ?? null,
              quarantine_role_id: quarantineRole?.id ?? null,
              log_channel_id: logChannel?.id ?? null,
              warn_channel_id: logChannel?.id ?? null,
            });
            await interaction.reply({
              content: 'Server roles and logging settings saved.',
              ephemeral: true,
            });
            return;
          }

          if (interaction.customId === setupModalIds.automod) {
            const selectedRules = validateAutoModRules(
              interaction.fields.getStringSelectValues('setup:auto-mod-rules'),
            );
            const bannedWords = bannedWordsSchema.parse(
              interaction.fields
                .getTextInputValue('setup:banned-words')
                .split(',')
                .map((word) => word.trim())
                .filter(Boolean),
            );
            updateServerConfig(interaction.guild.id, {
              auto_mod_rules: JSON.stringify(selectedRules),
              banned_words: JSON.stringify(bannedWords),
            });
            await interaction.reply({
              content: `Auto-moderation settings saved (${selectedRules.length} rule(s), ${bannedWords.length} banned word(s)).`,
              ephemeral: true,
            });
            return;
          }

          if (interaction.customId === setupModalIds.punishments) {
            const punishments = parseSeverityPunishments({
              low: interaction.fields.getStringSelectValues('setup:punishment:low')[0],
              medium: interaction.fields.getStringSelectValues('setup:punishment:medium')[0],
              high: interaction.fields.getStringSelectValues('setup:punishment:high')[0],
              critical: interaction.fields.getStringSelectValues('setup:punishment:critical')[0],
            });
            const currentConfig = upsertServerConfig(interaction.guild.id);
            validatePunishmentRoleConfig(
              punishments,
              getModeratorRoleIds(currentConfig),
              currentConfig.member_role_id,
              currentConfig.quarantine_role_id,
            );
            updateServerConfig(interaction.guild.id, {
              severity_punishments: JSON.stringify(punishments),
            });
            await interaction.reply({
              content: 'Severity punishment settings saved.',
              ephemeral: true,
            });
            return;
          }
        } catch (error) {
          console.error('[Neva] Setup form failed:', (error as Error).message);
          await interaction.reply({
            content: `Could not save setup: ${(error as Error).message}`,
            ephemeral: true,
          });
        }
        return;
      }

      if (!interaction.isChatInputCommand()) return;
      if (!interaction.guild) {
        await interaction.reply({ content: 'This command only works in a server.', ephemeral: true }).catch(() => {});
        return;
      }

      const guild = interaction.guild;

      if (interaction.commandName === 'setup') {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
          await interaction.reply({
            content: 'Only server administrators can change Neva setup.',
            ephemeral: true,
          });
          return;
        }
        const sub = interaction.options.getSubcommand();
        if (sub === 'configure') {
          await showSetupModal(interaction, guild, createServerSetupModal);
          return;
        }
        if (sub === 'automod') {
          await showSetupModal(interaction, guild, createAutoModModal);
          return;
        }
        if (sub === 'punishments') {
          await showSetupModal(interaction, guild, createPunishmentModal);
          return;
        }
        if (sub === 'view') {
          const cfg = getServerConfig(guild.id);
          const current = upsertServerConfig(guild.id);
          const rules = getAutoModRules(current).map((rule) => ruleLabels[rule]).join(', ') || 'none';
          const punishmentSummary = (['low', 'medium', 'high', 'critical'] as const)
            .map((severity) => `${severity}: ${punishmentLabels[getSeverityPunishment(current, severity)]}`)
            .join('\n');
          await interaction.reply({
            content:
              `**Server configuration**\n` +
              `Moderator roles: ${getModeratorRoleIds(current).map((id) => `<@&${id}>`).join(', ') || 'administrators only'}\n` +
              `Member role: ${current.member_role_id ? `<@&${current.member_role_id}>` : 'not set'}\n` +
              `Quarantine role: ${current.quarantine_role_id ? `<@&${current.quarantine_role_id}>` : 'not set'}\n` +
              `Log channel: ${current.log_channel_id ? `<#${current.log_channel_id}>` : cfg?.warn_channel_id ? `<#${cfg.warn_channel_id}>` : 'not set'}\n` +
              `Auto-mod rules: ${rules}\n` +
              `Punishments:\n${punishmentSummary}\n` +
              `Banned words: ${cfg?.banned_words ?? '[]'}`,
            ephemeral: true,
          });
          return;
        }

        if (sub === 'mute-role') {
          const role = interaction.options.getRole('role', true);
          updateServerConfig(guild.id, { mute_role_id: role.id });
          await interaction.reply({ content: `Mute role set to ${role}.`, ephemeral: true });
          return;
        }

        if (sub === 'warn-channel') {
          const channel = interaction.options.getChannel('channel', true);
          updateServerConfig(guild.id, { warn_channel_id: channel.id });
          await interaction.reply({ content: `Warn channel set to ${channel}.`, ephemeral: true });
          return;
        }

        if (sub === 'bad-words') {
          const words = interaction.options.getString('words', true);
          const list = words
            .split(',')
            .map((w) => w.trim())
            .filter(Boolean);
          updateServerConfig(guild.id, { banned_words: JSON.stringify(list) });
          await interaction.reply({ content: `Banned words updated (${list.length}).`, ephemeral: true });
          return;
        }
      }

      if (interaction.commandName === 'join') {
        const member = interaction.member as GuildMember;
        const voiceChannel = member?.voice?.channel;
        if (!voiceChannel) {
          await interaction.reply({ content: 'Join a voice channel first.', ephemeral: true });
          return;
        }
        try {
          const connection = joinVoiceChannel({
            channelId: voiceChannel.id,
            guildId: guild.id,
            adapterCreator: guild.voiceAdapterCreator,
          });
          await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
          startVoiceModeration(connection, guild, interaction.channel as any, client.user!.id);
          await interaction.reply(`Joined **${voiceChannel.name}**.`);
        } catch (err) {
          console.error('[Neva] Voice join failed:', (err as Error).message);
          await interaction.reply({ content: `Failed to join voice channel: ${(err as Error).message}`, ephemeral: true });
        }
        return;
      }

      if (interaction.commandName === 'leave') {
        const connection = getVoiceConnection(guild.id);
        if (!connection) {
          await interaction.reply({ content: 'I am not in a voice channel.', ephemeral: true });
          return;
        }
        stopVoiceModeration(guild.id);
        connection.destroy();
        await interaction.reply('Left the voice channel.');
        return;
      }
    });
  },
};
