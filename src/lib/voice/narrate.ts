import "server-only";
import { readFileSync } from "node:fs";
import type { Env } from "@/lib/config/env";
import { EnvError } from "@/lib/config/env";
import type { Exhibit } from "@/lib/exhibits/types";
import { textFor } from "@/lib/exhibits/view";
import type { Lang } from "@/lib/i18n/locales";
import { writeUpload } from "@/lib/storage/files";
import { getUploadsDir } from "@/lib/config/paths";
import { cachedAudioPath, committedAudioFile, findCachedAudio, ttsCacheKey } from "@/lib/voice/cache";
import { elevenLabsKey, synthesize, TtsError, voiceSettings } from "@/lib/voice/elevenlabs";
import { narrationText } from "@/lib/voice/narration";

export type NarrationResult =
  | { kind: "audio"; bytes: Uint8Array; source: "committed" | "cache" | "generated"; key: string }
  | { kind: "available"; source: "committed" | "cache" | "key" }
  | { kind: "unavailable"; message: string; missingEnv?: string };

export type NarrateDeps = {
  env?: Env;
  uploadsDir?: string;
  audioDataDir?: string;
  fetchFn?: typeof fetch;
};

/** Generations in flight, so parallel requests (Safari range probes) pay for the audio once. */
const inflight = new Map<string, Promise<Uint8Array>>();

/**
 * Narration audio for an exhibit card: committed demo audio first, then the uploads cache,
 * then a fresh ElevenLabs call that is saved to the cache. With `check`, only reports whether
 * audio can be served, without spending credits.
 */
export async function narrate(exhibit: Exhibit, lang: Lang, check: boolean, deps: NarrateDeps = {}): Promise<NarrationResult | null> {
  const picked = textFor(exhibit, lang);
  if (!picked) return null;
  const textLang = picked.text.lang; // the card falls back to another language; read that one
  const text = narrationText(picked.text.description);
  if (!text) return null;
  const settings = voiceSettings(textLang, deps.env);
  const key = ttsCacheKey({ text, ...settings, lang: textLang });

  const committed = committedAudioFile(exhibit.id, textLang, deps.audioDataDir);
  if (committed) return check ? { kind: "available", source: "committed" } : { kind: "audio", bytes: readFileSync(committed), source: "committed", key };
  const uploadsDir = deps.uploadsDir ?? getUploadsDir(deps.env);
  const cached = findCachedAudio(exhibit.id, key, uploadsDir);
  if (cached) return check ? { kind: "available", source: "cache" } : { kind: "audio", bytes: readFileSync(cached), source: "cache", key };

  let apiKey: string;
  try {
    apiKey = elevenLabsKey(deps.env);
  } catch (e) {
    if (e instanceof EnvError) return { kind: "unavailable", message: e.message, missingEnv: e.variable };
    throw e;
  }
  if (check) return { kind: "available", source: "key" };

  let job = inflight.get(key);
  if (!job) {
    job = synthesize({ text, lang: textLang, ...settings }, apiKey, deps.fetchFn).then((bytes) => {
      writeUpload(bytes, cachedAudioPath(exhibit.id, key), uploadsDir);
      return bytes;
    });
    inflight.set(key, job);
    job.finally(() => inflight.delete(key)).catch(() => {});
  }
  try {
    return { kind: "audio", bytes: await job, source: "generated", key };
  } catch (e) {
    if (e instanceof TtsError) return { kind: "unavailable", message: e.message };
    throw e;
  }
}
