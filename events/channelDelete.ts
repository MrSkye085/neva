import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('channelDelete', (channel) => {
      const channelName = 'name' in channel ? channel.name : channel.id;
      console.log(`[Neva] Channel deleted: ${channelName} (${channel.type})`);
    });
  },
};
