import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('guildUpdate', (oldGuild, newGuild) => {
      if (oldGuild.name !== newGuild.name) {
        console.log(`[Neva] Guild name changed: ${oldGuild.name} → ${newGuild.name}`);
      }
    });
  },
};
