import { Client } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('voiceStateUpdate', (oldState, newState) => {
      const user = newState.member?.user;
      if (!user) return;

      const from = oldState.channel?.name ?? 'none';
      const to = newState.channel?.name ?? 'none';
      const status = [
        newState.deaf ? 'deaf' : '',
        newState.mute ? 'mute' : '',
        newState.selfDeaf ? 'selfDeaf' : '',
        newState.selfMute ? 'selfMute' : '',
      ].filter(Boolean).join(',');

      if (from !== to) {
        console.log(`[Neva] Voice move: ${user.tag} ${from} → ${to}${status ? ' [' + status + ']' : ''}`);
      } else if (status) {
        console.log(`[Neva] Voice status: ${user.tag} in ${to} → [${status}]`);
      }
    });
  },
};
