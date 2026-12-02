import "server-only";
/**
 * Model providers for /scan. OpenAI with strict JSON-schema output is the primary path; NVIDIA
 * build (OpenAI-compatible, a vision-language model) is an optional fallback for reading cards.
 */
import OpenAI from "openai";
import { MissingEnvError, optionalEnv, type Env } from "@/lib/config/env";
import { getOpenAIModel } from "@/lib/ai/openai";
import type { JsonChat, JsonChatRequest } from "@/lib/scan/json-chat";

export const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
export const DEFAULT_NVIDIA_VISION_MODEL = "nvidia/nemotron-3.5-super-vl-120b-a12b";

type Content = OpenAI.Chat.Completions.ChatCompletionContentPart[];

function userContent(request: JsonChatRequest, extra = ""): Content {
  const parts: Content = [{ type: "text", text: request.text + extra }];
  if (request.imageDataUrl) parts.push({ type: "image_url", image_url: { url: request.imageDataUrl, detail: "high" } });
  return parts;
}

function firstContent(completion: OpenAI.Chat.Completions.ChatCompletion): string {
  const message = completion.choices[0]?.message;
  if (message?.refusal) throw new Error(`Model refused: ${message.refusal}`);
  return message?.content ?? "";
}

export function openAIJsonChat(client: OpenAI, model: string): JsonChat {
  return async (request) =>
    firstContent(
      await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: userContent(request) },
        ],
        response_format: { type: "json_schema", json_schema: { name: request.schemaName, schema: request.schema, strict: true } },
      }),
    );
}

/** No server-side schema enforcement here: the schema goes into the prompt and the answer is parsed tolerantly. */
export function nvidiaJsonChat(client: OpenAI, model: string): JsonChat {
  return async (request) =>
    firstContent(
      await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: request.system },
          {
            role: "user",
            content: userContent(request, `\n\nReply with one JSON object only, matching this JSON Schema:\n${JSON.stringify(request.schema)}`),
          },
        ],
        max_tokens: 4096,
      }),
    );
}

export type ScanProvider = "openai" | "nvidia";

export interface ScanChats {
  /** Providers in the order to try. Never empty. */
  chain: { provider: ScanProvider; chat: JsonChat }[];
}

/**
 * Chat providers configured in .env. Throws MissingEnvError naming OPENAI_API_KEY when there is none,
 * so the wizard can tell the curator exactly what to set (and that /admin/new works without it).
 */
export function createScanChats(env: Env = process.env, options: { allowNvidia?: boolean } = {}): ScanChats {
  const chain: ScanChats["chain"] = [];
  const openaiKey = optionalEnv("OPENAI_API_KEY", env);
  if (openaiKey) {
    chain.push({ provider: "openai", chat: openAIJsonChat(new OpenAI({ apiKey: openaiKey }), getOpenAIModel(env)) });
  }
  const nvidiaKey = optionalEnv("NVIDIA_API_KEY", env);
  if (options.allowNvidia && nvidiaKey) {
    const client = new OpenAI({ apiKey: nvidiaKey, baseURL: NVIDIA_BASE_URL });
    chain.push({ provider: "nvidia", chat: nvidiaJsonChat(client, optionalEnv("NVIDIA_VISION_MODEL", env) ?? DEFAULT_NVIDIA_VISION_MODEL) });
  }
  if (chain.length === 0) throw new MissingEnvError("OPENAI_API_KEY", "reading cards and translating in /scan");
  return { chain };
}

/** Runs `task` with each provider until one succeeds; rethrows the last error. */
export async function withFallback<T>(
  chats: ScanChats,
  task: (chat: JsonChat) => Promise<T>,
): Promise<{ value: T; provider: ScanProvider }> {
  let lastError: unknown;
  for (const { provider, chat } of chats.chain) {
    try {
      return { value: await task(chat), provider };
    } catch (error) {
      lastError = error;
      console.error(`scan: ${provider} failed`, error instanceof Error ? error.message : error);
    }
  }
  throw lastError;
}
