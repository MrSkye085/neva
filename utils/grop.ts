import { Groq } from 'groq-sdk';
import { z } from 'zod';
import { config } from '../config/env.js';
import type { AiDecision } from '../types/index.js';
import type { ConversationMessage } from './memory.js';

export const groq = new Groq({ apiKey: config.groqApiKey });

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

// ─── AI moderation call (non-streaming, for decisions) ───────────────────────
export async function classifyMessage(
  systemPrompt: string,
  userPrompt: string,
  history: ConversationMessage[] = [],
): Promise<AiDecision> {
  const response = await groq.chat.completions.create({
    model: config.groqModel,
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
    model: config.groqModel,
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
