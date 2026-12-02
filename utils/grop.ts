import { Groq } from 'groq-sdk';
import { createReadStream } from 'node:fs';
import { z } from 'zod';
import { config } from '../config/env.js';
import type { AiDecision } from '../types/index.js';
import type { ConversationMessage } from './memory.js';

export const groq = new Groq({ apiKey: config.groqApiKey });

export async function transcribeAudio(filePath: string): Promise<string> {
  const transcription = await groq.audio.transcriptions.create({
    file: createReadStream(filePath),
    model: config.groqTranscriptionModel,
    response_format: 'json',
  });
  return (transcription.text ?? '').trim();
}

export async function generateSpeech(text: string): Promise<Buffer> {
  const response = await groq.audio.speech.create({
    input: text,
    model: config.groqTtsModel,
    voice: config.groqTtsVoice,
    response_format: 'wav',
    sample_rate: 48000,
  });
  return Buffer.from(await response.arrayBuffer());
}

export const aiDecisionSchema = z.object({
  action: z.enum([
    'warn',
    'mute',
    'timeout',
    'kick',
    'ban',
    'demote',
    'quarantine',
    'none',
    'respond',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  reason: z.string().trim().min(1),
  response: z.string().trim().min(1),
});

function stripHiddenThinking(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<analysis>[\s\S]*?<\/analysis>/gi, '')
    .trim();
}

function isToolUseFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('error' in error)) {
    return false;
  }
  const body = error.error;
  return (
    typeof body === 'object' &&
    body !== null &&
    'code' in body &&
    body.code === 'tool_use_failed'
  );
}

async function requestModerationCompletion(
  systemPrompt: string,
  userPrompt: string,
  history: ConversationMessage[],
) {
  return groq.chat.completions.create({
    model: config.groqModerationModel,
    messages: [
      { role: 'system', content: systemPrompt },
      ...history,
      { role: 'user', content: userPrompt },
    ],
    temperature: config.aiTemperature,
    top_p: config.aiTopP,
    max_completion_tokens: config.aiMaxCompletionTokens,
    reasoning_effort: config.aiReasoningEffort,
    reasoning_format: 'hidden',
    response_format: { type: 'json_object' },
  });
}

// ─── AI moderation call (non-streaming, for decisions) ───────────────────────
export async function classifyMessage(
  systemPrompt: string,
  userPrompt: string,
  history: ConversationMessage[] = [],
): Promise<AiDecision> {
  const toolPolicy =
    '\n\nYou have no tools. Never call, request, or simulate a tool or function. ' +
    'Return only the required JSON decision; actions are labels for the application to handle.';
  let response;
  try {
    response = await requestModerationCompletion(
      `${systemPrompt}${toolPolicy}`,
      userPrompt,
      history,
    );
  } catch (error) {
    if (!isToolUseFailure(error)) throw error;
    response = await requestModerationCompletion(
      `${systemPrompt}${toolPolicy}\nThe previous attempt improperly tried to call a tool. Do not do that; output only the JSON object.`,
      userPrompt,
      history,
    );
  }

  const raw = stripHiddenThinking(response.choices[0]?.message.content || '');

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('The AI returned no valid moderation decision.');
    }
    parsed = JSON.parse(jsonMatch[0]);
  }

  const decision = aiDecisionSchema.parse(parsed);
  return decision satisfies AiDecision;
}

// ─── Streaming chat (for conversational replies) ─────────────────────────────
export async function streamChat(
  systemPrompt: string,
  userPrompt: string,
  writeChunk: (text: string) => void,
): Promise<string> {
  const stream = await groq.chat.completions.create({
    model: config.groqFastModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: config.aiTemperature,
    top_p: config.aiTopP,
    max_completion_tokens: config.aiMaxCompletionTokens,
    reasoning_effort: config.aiReasoningEffort,
    reasoning_format: 'hidden',
    stream: true,
  });

  let collected = '';
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) {
      writeChunk(delta);
      collected += delta;
    }
  }
  return collected;
}

export async function generateQuickResponse(
  systemPrompt: string,
  userPrompt: string,
  history: ConversationMessage[] = [],
): Promise<string> {
  const response = await groq.chat.completions.create({
    model: config.groqFastModel,
    messages: [
      { role: 'system', content: systemPrompt },
      ...history,
      { role: 'user', content: userPrompt },
    ],
    temperature: config.aiTemperature,
    top_p: config.aiTopP,
    max_completion_tokens: config.aiMaxCompletionTokens,
    reasoning_effort: config.aiReasoningEffort,
    reasoning_format: 'hidden',
  });
  const answer = stripHiddenThinking(response.choices[0]?.message.content || '');
  if (!answer) {
    throw new Error('The fast response model returned an empty reply.');
  }
  return answer;
}
