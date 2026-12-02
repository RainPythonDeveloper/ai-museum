/**
 * "The essentials in 30 seconds": picks a few story-worthy sentences from the museum text.
 * Deterministic, no AI. Every fact is a sentence copied verbatim from the description (never
 * shortened or rephrased), so it can be found again with `findQuote` and highlighted in the card.
 */
import { normalizeForMatch } from "@/lib/guide/verify-claims";
import { splitParagraphs } from "@/lib/ui/source-anchor";

export interface PickOptions {
  /** How many facts to return at most. */
  count?: number;
}

export const FACT_MIN_CHARS = 50;
export const FACT_MAX_CHARS = 230;

export interface Sentence {
  text: string;
  paragraph: number;
  /** Offset of the sentence in the whole description, used to spread facts across the text. */
  offset: number;
}

const TERMINAL = new Set([".", "!", "?", "…"]);
const CLOSERS = new Set(["»", "”", '"', "'", ")", "]", "’"]);
// Abbreviations after which a period does not end a sentence. Dates ("1485 г.", "1580-1590 жж.")
// are kept together on purpose: a merged long sentence is rejected later, a cut one would distort.
const ABBREVIATIONS = new Set([
  "г", "гг", "в", "вв", "ғ", "ғғ", "ж", "жж", "т", "б", "др", "им", "св", "ст", "пр", "каз", "рус", "араб", "перс",
  "тюрк", "ок", "мн", "ул", "с", "c", "ca", "e", "g", "i", "st", "mr", "mrs", "dr", "vs", "approx", "no", "fig",
]);

/** Splits one paragraph into sentences; periods inside quotes, brackets and abbreviations are kept. */
export function splitSentences(paragraph: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = 0;
  let guillemets = 0;
  let curly = 0;
  let straightOpen = false;
  let parens = 0;
  for (let i = 0; i < paragraph.length; i++) {
    const ch = paragraph[i];
    if (ch === "«") guillemets++;
    else if (ch === "»") guillemets = Math.max(0, guillemets - 1);
    else if (ch === "“") curly++;
    else if (ch === "”") curly = Math.max(0, curly - 1);
    else if (ch === '"') straightOpen = !straightOpen;
    else if (ch === "(") parens++;
    else if (ch === ")") parens = Math.max(0, parens - 1);
    if (!TERMINAL.has(ch)) continue;

    // Swallow repeated terminals and closing quotes/brackets that belong to this sentence.
    let j = i + 1;
    while (j < paragraph.length && (TERMINAL.has(paragraph[j]) || CLOSERS.has(paragraph[j]))) {
      const c = paragraph[j];
      if (c === "»") guillemets = Math.max(0, guillemets - 1);
      else if (c === "”") curly = Math.max(0, curly - 1);
      else if (c === '"') straightOpen = !straightOpen;
      else if (c === ")") parens = Math.max(0, parens - 1);
      j++;
    }
    if (j < paragraph.length && !/\s/.test(paragraph[j])) {
      i = j - 1;
      continue;
    }
    let k = j;
    while (k < paragraph.length && /\s/.test(paragraph[k])) k++;
    const next = paragraph[k];
    const inside = guillemets > 0 || curly > 0 || straightOpen || parens > 0;
    const startsSentence = next === undefined || /[\p{Lu}\d«“"(—–-]/u.test(next);
    if (!inside && startsSentence && !(ch === "." && isAbbreviation(paragraph.slice(start, i)))) {
      out.push({ start, end: j });
      start = k;
    }
    i = j - 1;
  }
  if (start < paragraph.length && paragraph.slice(start).trim()) out.push({ start, end: paragraph.length });
  return out
    .map(({ start: s, end: e }) => {
      const raw = paragraph.slice(s, e);
      const lead = raw.length - raw.trimStart().length;
      return { start: s + lead, end: s + raw.trimEnd().length };
    })
    .filter(({ start: s, end: e }) => e > s);
}

function isAbbreviation(before: string): boolean {
  const word = /(\S+)$/.exec(before)?.[1] ?? "";
  const bare = word.replace(/^[^\p{L}\d]+/u, "");
  if (!bare) return false;
  if (bare.includes(".")) return true; // т.б, e.g, О.Дастанов-style initials
  // Initials ("О. Дастанов") never end a sentence; lowercase units ("1,5 м.") usually do.
  if (/^\p{Lu}$/u.test(bare)) return true;
  return ABBREVIATIONS.has(bare.toLowerCase());
}

/** All sentences of a description in reading order. */
export function sentencesOf(description: string): Sentence[] {
  const out: Sentence[] = [];
  let offset = 0;
  splitParagraphs(description).forEach((p, paragraph) => {
    for (const { start, end } of splitSentences(p)) out.push({ text: p.slice(start, end), paragraph, offset: offset + start });
    offset += p.length + 2;
  });
  return out;
}

const YEAR = /(?<![\p{L}\d])(?:[1-9]\d{2,3})(?![\p{L}\d])/u;
const CENTURY = /(?<![\p{L}])[IVX]{1,5}(?:[–—-][IVX]{1,5})?\s*(?:в|вв|ғ|ғғ|ғасыр|век|century|c)(?![\p{L}])/u;
const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu;

/** Distinct capitalized words that are not the first word: a cheap, language-agnostic proper-name signal. */
function properNames(sentence: string): number {
  const names = new Set<string>();
  let first = true;
  for (const m of sentence.matchAll(WORD)) {
    const w = m[0];
    if (first) {
      first = false;
      continue;
    }
    if (/^[IVX]+$/.test(w)) continue; // Roman centuries are dates, not names
    if (/^\p{Lu}/u.test(w) && w.length > 1) names.add(w.toLowerCase());
  }
  return names.size;
}

function balanced(s: string): boolean {
  const count = (re: RegExp) => (s.match(re) ?? []).length;
  return (
    count(/«/g) === count(/»/g) &&
    count(/“/g) === count(/”/g) &&
    count(/"/g) % 2 === 0 &&
    count(/\(/g) === count(/\)/g)
  );
}

/** Whether a sentence can be shown as a story fact at all (shape, not content). */
export function isShowable(text: string): boolean {
  if (text.length < FACT_MIN_CHARS || text.length > FACT_MAX_CHARS) return false;
  if (!/[.!?…]["'»”’)\]]*$/.test(text)) return false; // ends like a sentence, not "versions:"
  if (!/^[\p{Lu}\d«“"]/u.test(text)) return false; // starts like a sentence
  if (!balanced(text)) return false;
  if (/[˚°΄′″]/.test(text)) return false; // coordinates
  if (/[֐-ࣿ]/.test(text)) return false; // RTL scripts break a large display quote
  return true;
}

/** Story-worthiness: dates and names first, measurement-dense or bracket-heavy sentences last. */
export function storyScore(text: string): number {
  const digits = (text.match(/\d/g) ?? []).length;
  const brackets = (text.match(/\(/g) ?? []).length;
  let score = 0;
  if (YEAR.test(text) || CENTURY.test(text)) score += 3;
  else if (digits > 0) score += 1.5;
  score += Math.min(properNames(text), 3);
  if (text.length >= 80 && text.length <= 190) score += 1;
  if (digits > 12) score -= 1.5;
  if (/\d[.,]\d|№/.test(text)) score -= 1.5; // measurements and registry numbers read as a spec sheet
  if (brackets >= 2) score -= 0.5;
  return score;
}

function hasStorySignal(text: string): boolean {
  return /\d/.test(text) || CENTURY.test(text) || properNames(text) > 0;
}

/** A slice with only weak sentences (spec-sheet lines) yields its place to a stronger one elsewhere. */
const SLICE_MIN_SCORE = 3;

export function pickStoryFacts(description: string, { count = 4 }: PickOptions = {}): string[] {
  if (count <= 0) return [];
  const sentences = sentencesOf(description ?? "");
  const showable = sentences.filter((s) => isShowable(s.text));
  const strict = showable.filter((s) => hasStorySignal(s.text));
  const pool = strict.length >= count ? strict : showable; // relax only the content signal, never the shape

  const total = Math.max(1, sentences.reduce((max, s) => Math.max(max, s.offset + s.text.length), 0));
  const scored = pool.map((s) => ({ ...s, score: storyScore(s.text) + (strict.includes(s) ? 0 : -10) }));
  const byScore = (a: (typeof scored)[number], b: (typeof scored)[number]) => b.score - a.score || a.offset - b.offset;

  const picked: typeof scored = [];
  const seen: string[] = [];
  const take = (s: (typeof scored)[number]) => {
    const key = normalizeForMatch(s.text);
    if (seen.some((k) => k === key || k.includes(key) || key.includes(k))) return false;
    seen.push(key);
    picked.push(s);
    return true;
  };

  // One fact from each equal slice of the text, so the story walks through it rather than
  // clustering on one dense paragraph; then the best of the rest fills empty slices.
  for (let slice = 0; slice < count; slice++) {
    const from = (slice / count) * total;
    const to = ((slice + 1) / count) * total;
    const inSlice = scored.filter((s) => s.offset >= from && s.offset < to && s.score >= SLICE_MIN_SCORE).sort(byScore);
    for (const s of inSlice) if (take(s)) break;
  }
  for (const s of [...scored].sort(byScore)) {
    if (picked.length >= count) break;
    if (!picked.includes(s)) take(s);
  }
  return picked
    .slice(0, count)
    .sort((a, b) => a.offset - b.offset)
    .map((s) => s.text);
}
