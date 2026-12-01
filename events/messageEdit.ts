import { Client } from 'discord.js';
import { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('messageUpdate', (oldMessage, newMessage) => {
      if (oldMessage.author?.bot) return;
      if (!newMessage.content && !oldMessage.content) return;

      const before = oldMessage.content || '';
      const after = newMessage.content || '';
      if (before === after) return;

      console.log(`[Neva] Message edited in ${newMessage.channelId}: "${before}" → "${after}"`);
    });
  },
};
