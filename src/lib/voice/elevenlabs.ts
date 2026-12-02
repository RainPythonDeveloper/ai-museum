import "server-only";
import { MissingEnvError, optionalEnv, type Env } from "@/lib/config/env";
import type { Lang } from "@/lib/i18n/locales";

/**
 * Default voices, picked once from this account's /v1/voices (2026-12-02): calm narrators
 * native to each language. ELEVENLABS_VOICE_ID overrides all three.
 * kk: "Adi - Professional Kazakh Story Teller", ru: "Stanislav" (narrative, deep),
 * en: "George - Warm, Captivating Storyteller".
 */
export const DEFAULT_VOICES: Record<Lang, string> = {
  kk: "wbGUrCE6cHpRbU9idaMy",
  ru: "ogi2DyUAKJb7CEdqqvlU",
  en: "JBFqnCBsd6RMkjVDRZzb",
};
export const DEFAULT_MODEL = "eleven_v3";
export const OUTPUT_FORMAT = "mp3_44100_64";

export type VoiceSettings = { voice: string; model: string };

/** Voice and model for a language; never needs the key, so cached audio is found without it. */
export function voiceSettings(lang: Lang, env: Env = process.env): VoiceSettings {
  return {
    voice: optionalEnv("ELEVENLABS_VOICE_ID", env) ?? DEFAULT_VOICES[lang],
    model: optionalEnv("ELEVENLABS_MODEL", env) ?? DEFAULT_MODEL,
  };
}

export function elevenLabsKey(env: Env = process.env): string {
  const key = optionalEnv("ELEVENLABS_API_KEY", env);
  if (!key) throw new MissingEnvError("ELEVENLABS_API_KEY", "voice narration");
  return key;
}

export class TtsError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "TtsError";
  }
}

export type TtsRequest = { text: string; lang: Lang } & VoiceSettings;

/** Calls ElevenLabs text-to-speech and returns MP3 bytes. `fetchFn` is injectable for tests. */
export async function synthesize(req: TtsRequest, apiKey: string, fetchFn: typeof fetch = fetch): Promise<Uint8Array> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(req.voice)}?output_format=${OUTPUT_FORMAT}`;
  let res: Response;
  try {
    res = await fetchFn(url, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: req.text, model_id: req.model, language_code: req.lang }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (cause) {
    throw new TtsError(`ElevenLabs request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new TtsError(`ElevenLabs returned ${res.status}: ${body.slice(0, 300)}`, res.status);
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 128) throw new TtsError("ElevenLabs returned an empty audio file");
  return bytes;
}
