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
  groqModerationModel:
    process.env.GROQ_MODERATION_MODEL ||
    'openai/gpt-oss-120b',
  groqFastModel: process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b',
  groqTranscriptionModel:
    process.env.GROQ_TRANSCRIPTION_MODEL || 'whisper-large-v3-turbo',
  groqTtsModel:
    process.env.GROQ_TTS_MODEL || 'canopylabs/orpheus-v1-english',
  groqTtsVoice: process.env.GROQ_TTS_VOICE || 'troy',
  muteDurationMinutes: 10,
  aiTemperature: 0.3,
  aiTopP: 1,
  aiMaxCompletionTokens: 2048,
  aiReasoningEffort: 'low' as const,
};
