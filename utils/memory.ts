import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const MAX_HISTORY_MESSAGES = 1000;
const memoryDirectory = fileURLToPath(new URL("../memory/", import.meta.url));
const snowflakeSchema = z.string().regex(/^\d+$/);

const conversationMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

const conversationSchema = z
  .array(conversationMessageSchema)
  .max(MAX_HISTORY_MESSAGES);

export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

function getMemoryPath(guildId: string, userId: string): string {
  return resolve(
    memoryDirectory,
    `${snowflakeSchema.parse(guildId)}-${snowflakeSchema.parse(userId)}.json`,
  );
}

function readConversation(path: string): ConversationMessage[] {
  try {
    return conversationSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

export function getConversationHistory(
  guildId: string,
  userId: string,
): ConversationMessage[] {
  return readConversation(getMemoryPath(guildId, userId));
}

export function saveConversationTurn(
  guildId: string,
  userId: string,
  userMessage: string,
  assistantMessage: string,
): void {
  const path = getMemoryPath(guildId, userId);
  mkdirSync(memoryDirectory, { recursive: true });

  const history = conversationSchema.parse(
    [
      ...readConversation(path),
      {
        role: "user",
        content: userMessage.trim() || "[empty message]",
      },
      {
        role: "assistant",
        content: assistantMessage.trim(),
      },
    ].slice(-MAX_HISTORY_MESSAGES),
  );

  writeFileSync(path, JSON.stringify(history, null, 2), "utf8");
}
