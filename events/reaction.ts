import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('messageReactionAdd', (reaction, user) => {
      if (user.bot) return;
      console.log(`[Neva] Reaction add: ${user.tag} → ${reaction.emoji.name ?? reaction.emoji.identifier} on ${reaction.message.id}`);
    });

    client.on('messageReactionRemove', (reaction, user) => {
      if (user.bot) return;
      console.log(`[Neva] Reaction remove: ${user.tag} → ${reaction.emoji.name ?? reaction.emoji.identifier} on ${reaction.message.id}`);
    });

    client.on('messageReactionsRemoveAll', (message) => {
      console.log(`[Neva] All reactions removed from message ${message.id} in ${message.channelId}`);
    });
  },
};
