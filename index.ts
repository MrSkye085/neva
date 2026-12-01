import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { EventManager } from './types/index.js';
import { event as messageCreateEvent } from './events/messageCreate.js';
import { event as messageEditEvent } from './events/messageEdit.js';
import { event as messageDeleteEvent } from './events/messageDelete.js';
import { event as errorEvent } from './events/error.js';
import { event as logEvent } from './events/log.js';
import { event as memberJoinEvent } from './events/MemberJoin.js';
import { event as memberLeaveEvent } from './events/MemberLeave.js';
import { event as auditEvent } from './events/audit.js';
import { event as inviteEvent } from './events/invite.js';
import { event as roleChangeEvent } from './events/roleChange.js';
import { event as channelCreateEvent } from './events/channelCreate.js';
import { event as channelDeleteEvent } from './events/channelDelete.js';
import { event as voiceStateEvent } from './events/voiceState.js';
import { event as reactionEvent } from './events/reaction.js';
import { config } from './config/env.js';

// ─── Discord Client ───────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Message, Partials.Channel],
});

const manager = new EventManager(client);

// ─── Register events ──────────────────────────────────────────────────────────
function registerEvents() {
  messageCreateEvent.on?.(client, manager);
  messageEditEvent.on?.(client, manager);
  messageDeleteEvent.on?.(client, manager);
  errorEvent.on?.(client, manager);
  logEvent.on?.(client, manager);
  memberJoinEvent.on?.(client, manager);
  memberLeaveEvent.on?.(client);
  auditEvent.on?.(client, manager);
  inviteEvent.on?.(client, manager);
  roleChangeEvent.on?.(client, manager);
  channelCreateEvent.on?.(client, manager);
  channelDeleteEvent.on?.(client, manager);
  voiceStateEvent.on?.(client, manager);
  reactionEvent.on?.(client, manager);
}

// ─── Ready ────────────────────────────────────────────────────────────────────
client.once('ready', () => {
  console.log(`✅ Neva is ready! Logged in as ${client.user?.tag}`);
  console.log(`   Serving ${client.guilds.cache.size} server(s)`);
  registerEvents();
});

// ─── Login ────────────────────────────────────────────────────────────────────
client.login(config.discordToken).catch((err) => {
  console.error('Failed to login:', err.message);
  process.exit(1);
});
