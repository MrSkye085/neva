import { Client, Invite } from 'discord.js';
import type { EventManager } from '../types/index.js';

export const event = {
  on: (client: Client, _manager: EventManager) => {
    client.on('inviteCreate', (invite: Invite) => {
      if (invite.inviter) {
        console.log(`[Neva] Invite created by ${invite.inviter.tag} → ${invite.channel?.name ?? 'unknown'}: ${invite.url}`);
      } else {
        console.log(`[Neva] Invite created in ${invite.channel?.name ?? 'unknown'}: ${invite.url}`);
      }
    });

    client.on('inviteDelete', (invite: Invite) => {
      console.log(`[Neva] Invite deleted: ${invite.url}`);
    });
  },
};
