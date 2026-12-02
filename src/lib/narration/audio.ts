import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Env } from "@/lib/config/env";
import { EnvError } from "@/lib/config/env";
import { getUploadsDir } from "@/lib/config/paths";
import { getDb } from "@/lib/db/app-db";
import { getExhibit } from "@/lib/exhibits/repository";
import type { Exhibit } from "@/lib/exhibits/types";
import type { Lang } from "@/lib/i18n/locales";
import { loadJourneys } from "@/lib/journey/load";
import type { ReadyJourney } from "@/lib/journey/schema";
import type { NarrationSegment, SegmentLookup } from "@/lib/narration/script";
import { writeUpload } from "@/lib/storage/files";
import { cachedAudioPath, findCachedAudio, ttsCacheKey } from "@/lib/voice/cache";
import { elevenLabsKey, synthesize, TtsError, voiceSettings } from "@/lib/voice/elevenlabs";
import type { NarrationResult } from "@/lib/voice/narrate";

export type SegmentAudioDeps = {
  env?: Env;
  uploadsDir?: string;
  narrationDataDir?: string;
  fetchFn?: typeof fetch;
  /** Base delay before retrying ElevenLabs' 429 (tests pass 0). */
  retryDelayMs?: number;
};

/**
 * ElevenLabs allows 3 requests in parallel per subscription, shared with the card's /api/tts.
 * Quick browsing in the kiosk can fire more, so generations here run at most 2 at a time and a 429
 * is retried with back-off instead of failing the visitor's narration.
 */
const MAX_PARALLEL = 2;
const RETRIES = 3;
let running = 0;
const waiting: (() => void)[] = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

async function synthesizeGently(
  req: Parameters<typeof synthesize>[0],
  apiKey: string,
  fetchFn?: typeof fetch,
  retryDelayMs = 700,
): Promise<Uint8Array> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await limited(() => synthesize(req, apiKey, fetchFn));
    } catch (e) {
      if (!(e instanceof TtsError) || e.status !== 429 || attempt >= RETRIES) throw e;
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs * 2 ** attempt));
    }
  }
}

// turbopackIgnore: committed audio is read at request time, not traced into the bundle.
const defaultNarrationDataDir = () => path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "narration");

/**
 * Pre-generated segment audio committed to the repo (data/narration/<lang>/<key>.mp3), so the jury
 * hears the kiosk guide without an ElevenLabs key. Named by the cache key, so an edited text or voice
 * simply misses and is generated anew.
 */
export function committedSegmentFile(key: string, lang: Lang, dataDir = defaultNarrationDataDir()): string | null {
  if (!/^[0-9a-f]{40}$/.test(key)) return null;
  const file = path.join(/*turbopackIgnore: true*/ dataDir, lang, `${key}.mp3`);
  return existsSync(file) ? file : null;
}

/** Generations in flight, so parallel requests (Safari range probes, prefetch) pay for the audio once. */
const inflight = new Map<string, Promise<Uint8Array>>();

/**
 * Audio of one kiosk narration segment: committed file, then the uploads cache, then a fresh
 * ElevenLabs call saved to the cache. With `check`, only reports whether audio can be served,
 * without spending credits.
 */
export async function segmentAudio(segment: NarrationSegment, check: boolean, deps: SegmentAudioDeps = {}): Promise<NarrationResult> {
  const { lang, text, exhibitId } = segment;
  const settings = voiceSettings(lang, deps.env);
  const key = ttsCacheKey({ text, ...settings, lang });

  const committed = committedSegmentFile(key, lang, deps.narrationDataDir);
  if (committed) return check ? { kind: "available", source: "committed" } : { kind: "audio", bytes: readFileSync(committed), source: "committed", key };
  const uploadsDir = deps.uploadsDir ?? getUploadsDir(deps.env);
  const cached = findCachedAudio(exhibitId, key, uploadsDir);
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
    job = synthesizeGently({ text, lang, ...settings }, apiKey, deps.fetchFn, deps.retryDelayMs).then((bytes) => {
      writeUpload(bytes, cachedAudioPath(exhibitId, key), uploadsDir);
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

/**
 * Museum data for `segmentById`, from the app database and data/journeys. Like the kiosk page, only
 * published exhibits and the journeys of published exhibits count. Journeys are read lazily, once per
 * lookup; a broken journey file is logged and skipped.
 */
export function segmentLookup(): SegmentLookup {
  let journeys: Record<string, ReadyJourney> | null = null;
  const exhibit = (id: string): Exhibit | null => {
    const found = getExhibit(getDb(), id);
    return found && found.status === "published" ? found : null;
  };
  return {
    exhibit,
    journey: (exhibitId: string): ReadyJourney | null => {
      if (!exhibit(exhibitId)) return null;
      journeys ??= loadJourneys(undefined, undefined, (e) => console.warn("[kiosk] journey skipped:", e.message));
      return Object.hasOwn(journeys, exhibitId) ? journeys[exhibitId] : null;
    },
  };
}
