import { Client } from 'discord.js';
import { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('messageDelete', (message) => {
      if (message.author?.bot) return;
      if (!message.guild) return;

      console.log(`[Neva] Message deleted in ${message.channelId} by ${message.author?.tag}: "${message.content}"`);
    });
  },
};
