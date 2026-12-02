/**
 * Pure helpers for ElevenLabs narration (brief 3.4). Safe to import in client code: the store
 * and the /api/tts route must agree on which transcript cues the audio covers.
 */
import { transcriptCues, type Cue } from "@/lib/exhibits/read-aloud";
import { LANGS, type Lang } from "@/lib/i18n/locales";

/** Credits are limited: a narration reads at most this many characters, cut at a sentence. */
export const NARRATION_MAX_CHARS = 1500;

/**
 * How many leading cues fit in `max` characters (joined with one separator each).
 * Always at least one cue when there is any, so a single long sentence is still read.
 */
export function narrationCueCount(cues: readonly Pick<Cue, "text">[], max = NARRATION_MAX_CHARS): number {
  let total = 0;
  for (let i = 0; i < cues.length; i++) {
    total += cues[i].text.length + (i > 0 ? 1 : 0);
    if (total > max) return Math.max(1, i);
  }
  return cues.length;
}

/** Joins cues back into text: a blank line between paragraphs, a space inside one. */
export function joinCues(cues: readonly Cue[]): string {
  let out = "";
  cues.forEach((c, i) => {
    if (i > 0) out += c.paragraph === cues[i - 1].paragraph ? " " : "\n\n";
    out += c.text;
  });
  return out;
}

/** The text sent to the TTS engine: the description capped at a sentence boundary. */
export function narrationText(description: string, max = NARRATION_MAX_CHARS): string {
  const cues = transcriptCues(description);
  return joinCues(cues.slice(0, narrationCueCount(cues, max)));
}

/** URL of the narration audio for an exhibit card. */
export function ttsUrl(exhibitId: string, lang: Lang): string {
  return `/api/tts?exhibit=${encodeURIComponent(exhibitId)}&lang=${lang}`;
}

/** Exhibit id from a card path such as "/e/yasawi-mausoleum"; null elsewhere. */
export function exhibitIdFromPath(pathname: string): string | null {
  const m = /^\/e\/([a-z0-9-]{3,64})\/?$/.exec(pathname);
  return m ? m[1] : null;
}

export type TtsQuery = { exhibit: string; lang: Lang; check: boolean };

/** Validates /api/tts query parameters; null when the exhibit id or language is invalid. */
export function parseTtsQuery(params: URLSearchParams): TtsQuery | null {
  const exhibit = params.get("exhibit") ?? "";
  const lang = params.get("lang") ?? "";
  if (!/^[a-z0-9-]{3,64}$/.test(exhibit) || !(LANGS as readonly string[]).includes(lang)) return null;
  return { exhibit, lang: lang as Lang, check: params.get("check") === "1" };
}

/**
 * Which engine reads the card: ElevenLabs audio unless the server said it cannot serve it
 * (no key and nothing cached, or the request failed), then the browser voice.
 */
export function pickEngine(audio: "unknown" | "available" | "failed"): "audio" | "speech" {
  return audio === "failed" ? "speech" : "audio";
}

/** Fraction of the audio (0..1) where cue `index` starts, approximated by character share. */
export function cueStartFraction(chunks: readonly string[], index: number): number {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total === 0 || index <= 0) return 0;
  const done = chunks.slice(0, Math.min(index, chunks.length)).reduce((n, c) => n + c.length, 0);
  return Math.min(1, done / total);
}

/**
 * Cue being heard at a fraction (0..1) of the audio, plus how many of its characters are
 * already spoken; timing is approximated by each cue's share of the characters.
 */
export function cueAtFraction(chunks: readonly string[], fraction: number): { index: number; spoken: number } {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total === 0 || !Number.isFinite(fraction)) return { index: 0, spoken: 0 };
  const target = Math.min(1, Math.max(0, fraction)) * total;
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    const len = chunks[i].length;
    if (target < acc + len) return { index: i, spoken: Math.round(target - acc) };
    acc += len;
  }
  const last = chunks.length - 1;
  return { index: last, spoken: chunks[last].length };
}
