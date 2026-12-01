import { Client } from 'discord.js';
import { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('error', (error) => {
      console.error('[Neva] Client error:', error);
    });
  },
};
