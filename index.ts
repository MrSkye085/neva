import "./utils/logger.js";
import {
  Client,
  GatewayIntentBits,
  ActivityType,
  Partials,
  REST,
  Routes,
} from "discord.js";
import { EventManager } from "./types/index.js";
import { event as messageCreateEvent } from "./events/messageCreate.js";
import { event as messageEditEvent } from "./events/messageEdit.js";
import { event as messageDeleteEvent } from "./events/messageDelete.js";
import { event as errorEvent } from "./events/error.js";
import { event as logEvent } from "./events/log.js";
import { event as memberJoinEvent } from "./events/MemberJoin.js";
import { event as memberLeaveEvent } from "./events/MemberLeave.js";
import { event as auditEvent } from "./events/audit.js";
import { event as inviteEvent } from "./events/invite.js";
import { event as roleChangeEvent } from "./events/roleChange.js";
import { event as channelCreateEvent } from "./events/channelCreate.js";
import { event as channelDeleteEvent } from "./events/channelDelete.js";
import { event as voiceStateEvent } from "./events/voiceState.js";
import { event as reactionEvent } from "./events/reaction.js";
import {
  event as interactionEvent,
  commands,
} from "./events/interactionCreate.js";
import { config } from "./config/env.js";

// ─── Discord Client ───────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Message, Partials.Channel],

  presence: {
    status: "idle",
    activities: [
      {
        name: "Busying in Voice Chat",
        type: ActivityType.Playing,
      },
    ],
  },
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
  interactionEvent.on?.(client, manager);
}

// ─── Ready ────────────────────────────────────────────────────────────────────
client.once("clientReady", async () => {
  console.log(`Neva is ready! Logged in as ${client.user?.tag}`);
  console.log(`   Serving ${client.guilds.cache.size} server(s)`);
  registerEvents();

  try {
    const rest = new REST({ version: "10" }).setToken(config.discordToken);
    await rest.put(Routes.applicationCommands(client.user!.id), {
      body: commands.map((c) => c.toJSON()),
    });
    console.log("Slash commands registered.");
  } catch (err) {
    console.error("Failed to register slash commands:", (err as Error).message);
  }
});

// ─── Login ────────────────────────────────────────────────────────────────────
client.login(config.discordToken).catch((err) => {
  console.error("Failed to login:", err.message);
  process.exit(1);
});
