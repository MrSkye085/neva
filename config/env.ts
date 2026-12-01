import dotenv from 'dotenv';

dotenv.config();

// ─── Required env vars ────────────────────────────────────────────────────────
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
if (!DISCORD_TOKEN) {
  console.error('Missing DISCORD_TOKEN in environment');
  process.exit(1);
}

const GROQ_API_KEY = process.env.GROQ_API_KEY;
if (!GROQ_API_KEY) {
  console.error('Missing GROQ_API_KEY in environment');
  process.exit(1);
}

// ─── Optional overrides ───────────────────────────────────────────────────────
export const config = {
  discordToken: DISCORD_TOKEN,
  groqApiKey: GROQ_API_KEY,
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-specdec',
  muteDurationMinutes: 10,
  aiTemperature: 0.3,
  aiTopP: 1,
  aiMaxCompletionTokens: 2048,
  aiReasoningEffort: 'none' as const,
};
