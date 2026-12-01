import { Client } from 'discord.js';

export const event = {
  on: (client: Client) => {
    client.on('guildMemberRemove', (member) => {
      console.log(`[Neva] Member left: ${(member as import('discord.js').GuildMember).user.tag} from ${(member as import('discord.js').GuildMember).guild.name}`);
    });
  },
};
