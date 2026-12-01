import { Client, GuildMember } from 'discord.js';
import { EventManager } from '../types/index.js';
import { upsertUser } from '../database/database.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('guildMemberAdd', (member: GuildMember) => {
      upsertUser({
        user_id: member.id,
        username: member.user.username,
        discriminator: member.user.discriminator,
      });
      console.log(`[Neva] Member joined: ${member.user.tag} in ${member.guild.name}`);
    });
  },
};
