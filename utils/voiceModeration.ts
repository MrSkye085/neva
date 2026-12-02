import { EndBehaviorType, type VoiceConnection } from '@discordjs/voice';
import prism from 'prism-media';
import { createWriteStream, writeFileSync, unlinkSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { groq } from './grop.js';
import { getServerConfig } from '../database/database.js';
import { sendSafe } from './index.js';
import { classifyMessage } from './grop.js';
import { getAutoModRules, getSeverityPunishment } from './moderationConfig.js';
import { applyPunishment } from './punishment.js';
import { sendModerationLog } from './moderationLog.js';
import type { Guild, GuildMember, TextChannel } from 'discord.js';
import type { AiDecision } from '../types/index.js';
import { z } from 'zod';

const globalBanned = (process.env.BAD_WORDS || '')
  .split(',')
  .map((w) => w.trim())
  .filter(Boolean);

interface ListenerState {
  activeUsers: Set<string>;
}

const listeners = new Map<string, ListenerState>();

function writeWav(pcm: Buffer): string {
  const path = join(tmpdir(), `neva-voice-${randomUUID()}.wav`);
  const sampleRate = 48000;
  const channels = 2;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  writeFileSync(path, Buffer.concat([header, pcm]));
  return path;
}

async function transcribe(pcm: Buffer): Promise<string> {
  const wavPath = writeWav(pcm);
  try {
    const transcription = await groq.audio.transcriptions.create({
      file: createReadStream(wavPath),
      model: 'whisper-large-v3-turbo',
      response_format: 'json',
    });
    return (transcription?.text ?? '').trim();
  } finally {
    try {
      unlinkSync(wavPath);
    } catch {
      // ignore
    }
  }
}

async function moderateTranscript(
  guild: Guild,
  member: GuildMember | undefined,
  text: string,
  textChannel: TextChannel | null,
): Promise<void> {
  if (!text) return;
  const username = member?.user?.username ?? 'Unknown';

  // Banned words
  const cfg = getServerConfig(guild.id);
  const serverBanned = cfg?.banned_words
    ? z.array(z.string().trim().min(1)).parse(JSON.parse(cfg.banned_words))
    : [];
  const banned = getAutoModRules(cfg).includes('banned_words')
    ? [...globalBanned, ...serverBanned]
    : [];
  const lower = text.toLowerCase();
  if (banned.some((w) => w && lower.includes(String(w).toLowerCase()))) {
    if (!member) return;
    try {
      const punishment = getSeverityPunishment(cfg, 'medium');
      const result = await applyPunishment(
        guild,
        member,
        punishment,
        'Banned word in voice',
        'medium',
        'voice-automod',
        cfg,
      );
      await sendSafe(textChannel, `🎙️ ${result}`);
      await sendModerationLog(guild, cfg, `Voice auto-mod: ${result}`, textChannel?.id);
    } catch (err) {
      console.error('[Neva] Voice auto-mod punishment failed:', (err as Error).message);
      await sendSafe(textChannel, `❌ Voice auto-moderation punishment failed: ${(err as Error).message}`);
    }
    return;
  }

  // AI toxicity classification
  try {
    const systemPrompt =
      'You are Neva, a Discord moderation assistant. Classify the following voice transcript. ' +
      'Return JSON: {"action":"warn|mute|timeout|kick|ban|demote|quarantine|none|respond","severity":"low|medium|high|critical","reason":"...","response":"..."}. ' +
      'Only take action for clear harassment, hate speech, threats, or severe toxicity. Otherwise action "none".';
    const userPrompt = `Speaker: ${username}\\nTranscript: "${text}"`;
    const decision: AiDecision = await classifyMessage(systemPrompt, userPrompt, []);
    if (decision.action !== 'none' && decision.action !== 'respond' && member) {
      const punishment = getSeverityPunishment(cfg, decision.severity);
      const result = await applyPunishment(
        guild,
        member,
        punishment,
        decision.reason,
        decision.severity,
        'voice-automod',
        cfg,
      );
      await sendSafe(textChannel, `🎙️ ${result}`);
      await sendModerationLog(guild, cfg, `Voice auto-mod: ${result}`, textChannel?.id);
    }
  } catch (err) {
    console.error('[Neva] Voice classification failed:', (err as Error).message);
  }
}

export function startVoiceModeration(
  connection: VoiceConnection,
  guild: Guild,
  textChannel: TextChannel | null,
  botUserId: string,
): void {
  const state: ListenerState = { activeUsers: new Set() };
  listeners.set(guild.id, state);

  connection.receiver.speaking.on('start', (userId: string) => {
    if (userId === botUserId) return;
    if (state.activeUsers.has(userId)) return;
    state.activeUsers.add(userId);

    const audioStream = connection.receiver.subscribe(userId, {
      end: {
        behavior: EndBehaviorType.AfterSilence,
        duration: 1200,
      },
    });

    const decoder = new (prism as any).opus.Decoder({
      frameSize: 960,
      channels: 2,
      rate: 48000,
    });

    const chunks: Buffer[] = [];
    audioStream.pipe(decoder);

    decoder.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });

    decoder.on('end', async () => {
      state.activeUsers.delete(userId);
      const pcm = Buffer.concat(chunks);
      // Require at least ~1 second of audio
      if (pcm.length < 48000 * 2 * 2) return;

      const member = guild.members.cache.get(userId);
      const username = member?.user?.username ?? userId;

      let text = '';
      try {
        text = await transcribe(pcm);
      } catch (err) {
        console.error('[Neva] Transcription failed:', (err as Error).message);
        return;
      }

      if (!text) return;

      await sendSafe(textChannel, `🎤 **${username}**: ${text}`);
      await moderateTranscript(guild, member, text, textChannel);
    });

    decoder.on('error', (err: Error) => {
      console.error('[Neva] Opus decode error:', err.message);
      state.activeUsers.delete(userId);
    });
  });
}

export function stopVoiceModeration(guildId: string): void {
  listeners.delete(guildId);
}
