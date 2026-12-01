import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('channelCreate', (channel) => {
      console.log(`[Neva] Channel created: ${channel.name ?? channel.id} in ${channel.guild?.name ?? 'DM'}`);
    });
  },
};
