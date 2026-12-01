import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('guildMemberUpdate', (oldMember, newMember) => {
      const added = [...newMember.roles.cache.keys()].filter((r) => !oldMember.roles.cache.has(r));
      const removed = [...oldMember.roles.cache.keys()].filter((r) => !newMember.roles.cache.has(r));

      if (added.length || removed.length) {
        console.log(
          `[Neva] Roles changed for ${newMember.user.tag} in ${newMember.guild.name}: ` +
            `${added.length ? 'added [' + added.join(',') + ']' : ''} ` +
            `${removed.length ? 'removed [' + removed.join(',') + ']' : ''}`,
        );
      }
    });
  },
};
