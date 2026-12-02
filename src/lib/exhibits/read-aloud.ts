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

// ---- Transcript and player helpers (karaoke player, ui-fix/immersive-experience) ----

/** One line of the karaoke transcript: a sentence (or part of an over-long one) and its paragraph. */
export interface Cue {
  text: string;
  paragraph: number;
}

/** Abbreviations that end with a period but do not end a sentence (kk, ru, en museum texts). */
const ABBREVIATIONS = new Set(
  [
    // ru
    "г", "гг", "в", "вв", "каз", "рус", "англ", "араб", "перс", "тюрк", "лат", "др", "пр", "им", "ок", "св",
    "см", "ср", "напр", "т", "е", "н", "э", "тыс", "млн", "ул", "обл",
    // kk
    "ғ", "ғғ", "ж", "жж", "қаз", "орыс", "б", "з", "т.б",
    // en
    "c", "ca", "cf", "e.g", "i.e", "st", "mr", "mrs", "dr", "no", "approx", "vs", "etc",
  ].map((a) => a.toLowerCase()),
);

/**
 * Splits text into sentences. Unlike a bare regex it keeps "(каз. Қожа …)", "XIV в." and
 * "e.g." inside their sentence: a period ends a sentence only outside brackets, after a word
 * that is not a known abbreviation, and before an upper-case letter, digit or quote.
 */
export function splitSentences(text: string): string[] {
  const s = text.replace(/\s+/g, " ").trim();
  if (!s) return [];
  const out: string[] = [];
  let start = 0;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    if (!/[.!?…]/.test(ch) || depth > 0) continue;
    // Take the whole run of terminal punctuation and closing quotes/brackets.
    let end = i + 1;
    while (end < s.length && /[.!?…»"”’)]/.test(s[end])) end++;
    if (end >= s.length) break;
    if (s[end] !== " ") continue;
    const next = s[end + 1] ?? "";
    if (!/[\p{Lu}\p{N}«"“„(—–-]/u.test(next)) continue;
    if (ch === ".") {
      const word = s.slice(start, i).split(" ").pop() ?? "";
      const bare = word.replace(/^[«"“„(]+/, "").toLowerCase();
      // "XX ғ.", "ХХғ.", "XIV в.": a century abbreviation glued to a Roman numeral.
      const afterRoman = bare.replace(/^[ivxlcхі]+(?=[\p{L}])/u, "");
      const singleLetter = /^\p{L}$/u.test(bare) && bare !== "м";
      if (ABBREVIATIONS.has(bare) || ABBREVIATIONS.has(afterRoman) || singleLetter || /^\p{L}+\.\p{L}+$/u.test(bare)) continue;
    }
    out.push(s.slice(start, end).trim());
    start = end + 1;
    i = end;
  }
  const rest = s.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/**
 * Transcript cues for the player: paragraphs (blank-line separated) → sentences; a sentence
 * longer than `max` is split on spaces (Chrome cuts long utterances). Each cue is one utterance.
 */
export function transcriptCues(text: string, max = 220): Cue[] {
  const cues: Cue[] = [];
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  paragraphs.forEach((p, paragraph) => {
    for (const sentence of splitSentences(p)) {
      if (sentence.length <= max) {
        cues.push({ text: sentence, paragraph });
        continue;
      }
      for (const part of splitLong(sentence, max)) cues.push({ text: part, paragraph });
    }
  });
  return cues;
}

/**
 * Splits an over-long sentence into near-equal parts of at most `max` characters, preferring
 * a break after a comma, semicolon, colon or dash so every karaoke line reads as a phrase.
 */
export function splitLong(sentence: string, max: number): string[] {
  const parts: string[] = [];
  let rest = sentence.trim();
  while (rest.length > max) {
    const ideal = rest.length / Math.ceil(rest.length / max);
    const lo = Math.floor(ideal * 0.6);
    const hi = Math.min(max, Math.ceil(ideal * 1.3));
    let best = -1;
    let bestScore = Infinity;
    for (let i = lo; i <= hi && i < rest.length; i++) {
      if (rest[i] !== " ") continue;
      const phrase = /[,;:]$/.test(rest.slice(0, i)) || /^ [—–-] /.test(rest.slice(i, i + 3));
      const score = Math.abs(i - ideal) + (phrase ? 0 : ideal * 0.5);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best <= 0) best = rest.lastIndexOf(" ", max);
    if (best <= 0) best = max; // one enormous "word": hard cut
    parts.push(rest.slice(0, best).trim());
    rest = rest.slice(best).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

/** Clamps a requested cue index to 0..count-1 (0 for an empty transcript). */
export function clampIndex(index: number, count: number): number {
  if (count <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(count - 1, Math.max(0, Math.trunc(index)));
}

/** Share of the whole text spoken: finished cues plus `within` (0..1) of the current one. */
export function overallProgress(chunks: readonly string[], index: number, within = 0): number {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total === 0 || index < 0) return 0;
  if (index >= chunks.length) return 1;
  const done = chunks.slice(0, index).reduce((n, c) => n + c.length, 0);
  const part = Math.min(1, Math.max(0, within)) * chunks[index].length;
  return Math.min(1, (done + part) / total);
}

/** The cue that contains a fraction (0..1) of the whole text, e.g. where a progress bar was tapped. */
export function indexAtFraction(chunks: readonly string[], fraction: number): number {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total === 0) return 0;
  const target = Math.min(1, Math.max(0, fraction)) * total;
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    acc += chunks[i].length;
    if (target < acc) return i;
  }
  return chunks.length - 1;
}

/**
 * Where the spoken part of a cue ends, from a SpeechSynthesis `boundary` event: the end of
 * the word at `charIndex` (uses `charLength` when the browser gives it, else the next space).
 */
export function spokenUntil(text: string, charIndex: number, charLength?: number): number {
  if (!Number.isFinite(charIndex) || charIndex < 0) return 0;
  if (charIndex >= text.length) return text.length;
  if (charLength && charLength > 0) return Math.min(text.length, charIndex + charLength);
  const space = text.indexOf(" ", charIndex);
  return space === -1 ? text.length : space;
}

export const RATES = [0.8, 1, 1.25] as const;
export type Rate = (typeof RATES)[number];

/** Playback rate from storage or user input; anything unknown is 1. */
export function parseRate(raw: unknown): Rate {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return (RATES as readonly number[]).includes(n) ? (n as Rate) : 1;
}

/** The next rate in the 0.8 → 1 → 1.25 → 0.8 cycle. */
export function nextRate(rate: Rate): Rate {
  return RATES[(RATES.indexOf(rate) + 1) % RATES.length];
}

/**
 * Whether the browser can read this language aloud: "ok" with a matching voice, "none" when
 * voices are listed but none fits (common for Kazakh), "unknown" while the list is still empty
 * (Chrome loads it asynchronously).
 */
export function voiceAvailability(voices: readonly VoiceLike[], lang: Lang): "ok" | "none" | "unknown" {
  if (voices.length === 0) return "unknown";
  return pickVoice(voices, lang) ? "ok" : "none";
}
