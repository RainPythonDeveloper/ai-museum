import "server-only";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Lang } from "@/lib/i18n/locales";
import { getUploadsDir } from "@/lib/config/paths";
import { resolveUploadPath } from "@/lib/storage/files";

/** Cache key: changes when the text, voice, model or language changes. */
export function ttsCacheKey(parts: { text: string; voice: string; model: string; lang: Lang }): string {
  return createHash("sha1")
    .update([parts.text, parts.voice, parts.model, parts.lang].join("\u0000"))
    .digest("hex");
}

/** Relative upload path of a generated narration: uploads/<id>/audio/<hash>.mp3. */
export function cachedAudioPath(exhibitId: string, key: string): string {
  return `${exhibitId}/audio/${key}.mp3`;
}

/** Committed narration for demo exhibits (works without credits): data/audio/<id>/<lang>.mp3. */
export function committedAudioFile(exhibitId: string, lang: Lang, dataDir = path.join(process.cwd(), "data", "audio")): string | null {
  if (!/^[a-z0-9-]{3,64}$/.test(exhibitId)) return null;
  // turbopackIgnore: committed audio is read at request time, not traced into the bundle.
  const file = path.join(/*turbopackIgnore: true*/ dataDir, exhibitId, `${lang}.mp3`);
  return existsSync(file) ? file : null;
}

/** Absolute path of a cached narration if it exists. */
export function findCachedAudio(exhibitId: string, key: string, uploadsDir = getUploadsDir()): string | null {
  try {
    const file = resolveUploadPath(cachedAudioPath(exhibitId, key), uploadsDir);
    return existsSync(file) ? file : null;
  } catch {
    return null;
  }
}
