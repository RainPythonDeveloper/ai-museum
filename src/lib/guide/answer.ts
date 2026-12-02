/**
 * Turns the model's JSON into what the visitor sees. Every claim passes `verifyClaims`
 * (verbatim quote in the source) and a number check; if nothing survives, the guide says the
 * museum's data does not cover it instead of guessing.
 */
import { z } from "zod";
import type { Exhibit, ExhibitText } from "@/lib/exhibits/types";
import { textFor } from "@/lib/exhibits/view";
import { NOT_IN_MUSEUM_DATA } from "@/lib/guide/messages";
import {
  GUIDE_SCHEMA,
  buildGuideSystemPrompt,
  buildGuideUserPrompt,
  type GuideAge,
  type GuideMode,
  type GuideTurn,
} from "@/lib/guide/prompt";
import {
  normalizeForMatch,
  verifyClaims,
  type GuideClaim,
  type RejectionReason,
  type VerificationResult,
} from "@/lib/guide/verify-claims";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { BadModelOutputError, parseJsonAnswer, type JsonChat } from "@/lib/scan/json-chat";

export type { GuideClaim };

const modelAnswerSchema = z.object({
  claims: z.array(z.object({ text: z.string(), quote: z.string() })).max(12),
  notInSource: z.boolean(),
});
export type ModelAnswer = z.infer<typeof modelAnswerSchema>;

export function parseGuideResponse(raw: string): ModelAnswer {
  const parsed = modelAnswerSchema.safeParse(parseJsonAnswer(raw));
  if (!parsed.success) throw new BadModelOutputError("Ответ гида не в ожидаемом формате");
  return parsed.data;
}

const NUMBER = /\d+/g;

/**
 * A real quote can still be attached to a sentence that adds a number ("built in 1389" with a
 * quote that has no year). Every number in the sentence must appear in its quote.
 */
export function numbersSupported(claim: GuideClaim): boolean {
  const inQuote = new Set(claim.quote.match(NUMBER) ?? []);
  return (claim.text.match(NUMBER) ?? []).every((n) => inQuote.has(n));
}

const WORD = /[\p{L}\p{M}-]+|[.!?…]/gu;
const STEM = 5;
const lower = (s: string) => s.toLowerCase().replace(/ё/g, "е");

/** Capitalized words that do not start a sentence: names of people, places, dynasties. */
export function namesIn(text: string): string[] {
  const names: string[] = [];
  let sentenceStart = true;
  for (const token of text.match(WORD) ?? []) {
    if (/^[.!?…]$/.test(token)) sentenceStart = true;
    else {
      if (!sentenceStart && /^\p{Lu}/u.test(token)) names.push(token);
      sentenceStart = false;
    }
  }
  return names;
}

/**
 * The same trick with names: a retelling can glue a person or place from elsewhere in the text
 * onto a real quote. When the answer is in the source's language, every name in the sentence must
 * appear in its quote, compared by the first letters so case endings still match
 * (Түркістан/Түркістанда, Тамерлан/Тамерлана). Across languages names are transliterated, so the
 * check is skipped there.
 *
 * Names from the exhibit's own title are allowed without the quote: museum texts often refer to
 * the subject by a pronoun ("Он умер в 1166"), and the visitor is looking at that subject. Compared
 * by 4 letters because titles are inflected ("Мавзолей Ходжи Ахмеда Ясави" → "Ходжа Ахмед Ясави").
 */
const SUBJECT_STEM = 4;
export function namesSupported(claim: GuideClaim, subject = ""): boolean {
  const quote = lower(claim.quote);
  const subjectWords = (lower(subject).match(WORD) ?? []).filter((w) => w.length >= SUBJECT_STEM);
  const inSubject = (name: string) => {
    const stem = lower(name).slice(0, SUBJECT_STEM);
    return stem.length >= SUBJECT_STEM && subjectWords.some((w) => w.startsWith(stem));
  };
  return namesIn(claim.text).every((name) => quote.includes(lower(name).slice(0, STEM)) || inSubject(name));
}

const ELLIPSIS = /\s*(?:\.\.\.|…)\s*/;

/** Fragments of a quote that skips words with "…"; a plain quote is one fragment. */
export function quoteFragments(quote: string): string[] {
  return quote
    .split(ELLIPSIS)
    .map((f) => f.trim())
    .filter(Boolean);
}

/**
 * verifyClaims, extended to quotes that skip words: models shorten long sentences with "…", so
 * each fragment must be verbatim in the source on its own (and at least 3 words). What the
 * fragments do not say is still caught by the number and name checks and by `npm run eval`.
 */
export function verifyQuotes(claims: GuideClaim[], source: string): VerificationResult {
  const result: VerificationResult = { supported: [], rejected: [] };
  for (const claim of claims) {
    const fragments = quoteFragments(claim.quote ?? "");
    const check = verifyClaims(fragments.length > 1 ? fragments.map((quote) => ({ text: claim.text, quote })) : [claim], source);
    if (check.rejected.length > 0) result.rejected.push({ claim, reason: check.rejected[0].reason });
    else if (fragments.length > 1 && !fragmentsClose(fragments, source)) result.rejected.push({ claim, reason: "quote_not_in_source" });
    else result.supported.push(claim);
  }
  return result;
}

/** One elided quote = one passage: fragments in source order, spanning at most this many characters. */
export const MAX_ELIDED_SPAN = 400;

function fragmentsClose(fragments: string[], source: string): boolean {
  const text = normalizeForMatch(source);
  let start = -1;
  let cursor = 0;
  for (const fragment of fragments) {
    const f = normalizeForMatch(fragment);
    const at = text.indexOf(f, cursor);
    if (at < 0) return false;
    if (start < 0) start = at;
    cursor = at + f.length;
  }
  return cursor - start <= MAX_ELIDED_SPAN;
}

export type DropReason = RejectionReason | "number_not_in_quote" | "name_not_in_quote";

export type GuideAnswer =
  | { kind: "answer"; claims: GuideClaim[]; dropped: number }
  | { kind: "refusal"; message: string; dropped: number; reason: "not_in_source" | "nothing_verified" };

export function filterAnswer(
  model: ModelAnswer,
  source: string,
  lang: Lang,
  mode: GuideMode,
  sameLanguage = false,
  onDrop?: (claim: GuideClaim, reason: DropReason) => void,
  subject = "",
): GuideAnswer {
  const { supported, rejected } = verifyQuotes(model.claims, source);
  for (const r of rejected) onDrop?.(r.claim, r.reason);
  const kept = supported.filter((c) => {
    const reason = !numbersSupported(c) ? "number_not_in_quote" : sameLanguage && !namesSupported(c, subject) ? "name_not_in_quote" : null;
    if (reason) onDrop?.(c, reason);
    return !reason;
  });
  const dropped = rejected.length + (supported.length - kept.length);
  if (mode === "ask" && model.notInSource) {
    return { kind: "refusal", message: NOT_IN_MUSEUM_DATA[lang], dropped, reason: "not_in_source" };
  }
  if (kept.length === 0) {
    return { kind: "refusal", message: NOT_IN_MUSEUM_DATA[lang], dropped, reason: "nothing_verified" };
  }
  return { kind: "answer", claims: kept, dropped };
}

/**
 * The text the guide may quote: the visitor's language unless it is an unchecked machine
 * translation (not a source for quote checks), then the closest authoritative text.
 */
export function guideSource(exhibit: Exhibit, lang: Lang): ExhibitText | null {
  const authoritative = (text: ExhibitText | undefined) => text && !(text.origin === "machine_translation" && !text.verified);
  const own = exhibit.texts[lang];
  if (authoritative(own)) return own!;
  const fallback = textFor(exhibit, lang)?.text;
  if (authoritative(fallback)) return fallback!;
  for (const other of LANGS) if (authoritative(exhibit.texts[other])) return exhibit.texts[other]!;
  return null;
}

export interface GuideRequest {
  mode: GuideMode;
  age: GuideAge;
  lang: Lang;
  question?: string;
  history?: GuideTurn[];
}

export async function askGuide(
  chat: JsonChat,
  source: ExhibitText,
  request: GuideRequest,
  onDrop?: (claim: GuideClaim, reason: DropReason) => void,
): Promise<GuideAnswer> {
  const input = { ...request, name: source.name, source: source.description, sourceLang: source.lang };
  const raw = await chat({
    system: buildGuideSystemPrompt(input),
    text: buildGuideUserPrompt(input),
    schemaName: "guide_answer",
    schema: GUIDE_SCHEMA,
  });
  return filterAnswer(parseGuideResponse(raw), source.description, request.lang, request.mode, request.lang === source.lang, onDrop, source.name);
}
