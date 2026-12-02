/**
 * Pure helpers for the browser read-aloud fallback (Web Speech API). The voice feature
 * (ElevenLabs, feat/voice) replaces the engine; these stay useful for its fallback path.
 */
import type { Lang } from "@/lib/i18n/locales";

export const SPEECH_LANG: Record<Lang, string> = { kk: "kk-KZ", ru: "ru-RU", en: "en-US" };

type VoiceLike = { lang: string; name: string; localService?: boolean };

/** Best voice for a language: exact locale, then same language, else null (browser default). */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: Lang): V | null {
  const want = SPEECH_LANG[lang].toLowerCase();
  const norm = (v: V) => v.lang.toLowerCase().replace("_", "-");
  return (
    voices.find((v) => norm(v) === want) ??
    voices.find((v) => norm(v).startsWith(`${lang}-`) || norm(v) === lang) ??
    null
  );
}

/**
 * Splits text into utterances of at most `max` characters on sentence boundaries
 * (Chrome stops long utterances after ~15 s). A sentence longer than `max` is split on spaces.
 */
export function chunkText(text: string, max = 220): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  const push = () => {
    if (current) chunks.push(current);
    current = "";
  };
  for (const sentence of sentences) {
    if (sentence.length > max) {
      push();
      let line = "";
      for (const word of sentence.split(" ")) {
        if (line && line.length + 1 + word.length > max) {
          chunks.push(line);
          line = word;
        } else line = line ? `${line} ${word}` : word;
      }
      if (line) chunks.push(line);
      continue;
    }
    if (current && current.length + 1 + sentence.length > max) push();
    current = current ? `${current} ${sentence}` : sentence;
  }
  push();
  return chunks;
}

/** Share of the text already spoken, 0..1, from the index of the chunk being read. */
export function progressOf(chunks: readonly string[], index: number): number {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total === 0) return 0;
  const done = chunks.slice(0, Math.max(0, index)).reduce((n, c) => n + c.length, 0);
  return Math.min(1, done / total);
}
