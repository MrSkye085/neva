import { Client, GuildMember, PermissionFlagsBits } from 'discord.js';
import { EventManager } from '../types/index.js';
import { getServerConfig, upsertUser } from '../database/database.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('guildMemberAdd', async (member: GuildMember) => {
      upsertUser({
        user_id: member.id,
        username: member.user.username,
        discriminator: member.user.discriminator,
      });
      console.log(`[Neva] Member joined: ${member.user.tag} in ${member.guild.name}`);

      const memberRoleId = getServerConfig(member.guild.id)?.member_role_id;
      if (memberRoleId) {
        const role = member.guild.roles.cache.get(memberRoleId);
        const botMember = member.guild.members.me;
        if (
          !role ||
          role.managed ||
          !botMember ||
          !botMember.permissions.has(PermissionFlagsBits.ManageRoles) ||
          role.position >= botMember.roles.highest.position
        ) {
          console.error(`[Neva] Cannot assign the configured member role in ${member.guild.name}.`);
          return;
        }
        try {
          await member.roles.add(role, 'Configured member role on join');
        } catch (error) {
          console.error('[Neva] Member role assignment failed:', (error as Error).message);
        }
      }
    });
  },
};
