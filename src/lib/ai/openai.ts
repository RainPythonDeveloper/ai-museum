import OpenAI from "openai";
import { optionalEnv, requireEnv, type Env } from "@/lib/config/env";

export const DEFAULT_OPENAI_MODEL = "gpt-4.1-mini";

export function getOpenAIModel(env: Env = process.env): string {
  return optionalEnv("OPENAI_MODEL", env) ?? DEFAULT_OPENAI_MODEL;
}

/** Throws MissingEnvError naming OPENAI_API_KEY when the key is not configured. */
export function createOpenAIClient(env: Env = process.env): OpenAI {
  return new OpenAI({ apiKey: requireEnv("OPENAI_API_KEY", "the AI guide", env) });
}
