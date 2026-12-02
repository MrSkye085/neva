# Neva — AI Discord Text and Voice Moderation Bot

## Setup

1. Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```
   Then edit `.env`:
   - `DISCORD_TOKEN` — your bot token from the [Discord Developer Portal](https://discord.com/developers/applications)
   - `GROQ_API_KEY` — your API key from [Groq](https://console.groq.com/keys)
   - `GROQ_MODEL` — (optional) Groq model to use, defaults to `llama-3.3-70b-specdec`

2. Install dependencies:
   ```bash
   npm install
   ```

3. Invite the bot to your server with these permissions:
   - Send Messages
   - Read Message History
   - Manage Messages
   - Timeout Members (for mutes)
   - Kick Members (optional)
   - Ban Members (optional)
   - Manage Roles (optional)

4. Run the bot:
   ```bash
   npm run dev
   ```

## Usage

Mention the bot in any channel:

```
@Neva This user keeps spamming the chat
```

The AI will analyze the situation and automatically take the appropriate moderation action (warn, mute, kick, or ban) based on severity.

```
@Neva Why was I muted?
```

The bot will explain the reason using its moderation logs.

You can also reply to one of Neva's messages to continue the conversation. Recent conversation history is saved per server and user in the local `memory/` folder; this folder is excluded from Git.

Administrators can configure server moderation with `/setup configure`, `/setup automod`, and `/setup punishments`. The setup forms configure moderator roles, member and quarantine roles, an action log channel, auto-moderation rules, and a punishment for each severity level. Moderator roles and server administrators are the only users allowed to request manual moderation actions.

## How It Works

1. The bot listens for mentions and replies to its messages
2. The message content is sent to Groq's AI for analysis
3. The AI decides on a moderation action based on context and severity
4. The action is executed automatically via the Discord API
5. All actions are logged in SQLite

## Environment Variables

| Variable | Description |
|----------|-------------|
| `DISCORD_TOKEN` | Discord bot token |
| `GROQ_API_KEY` | Groq API key |
| `GROQ_MODEL` | (optional) Groq model to use, default: `llama-3.3-70b-specdec` |

## License

MIT
