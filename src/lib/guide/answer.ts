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
import { verifyClaims, type GuideClaim } from "@/lib/guide/verify-claims";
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
 */
export function namesSupported(claim: GuideClaim): boolean {
  const quote = lower(claim.quote);
  return namesIn(claim.text).every((name) => quote.includes(lower(name).slice(0, STEM)));
}

export type GuideAnswer =
  | { kind: "answer"; claims: GuideClaim[]; dropped: number }
  | { kind: "refusal"; message: string; dropped: number; reason: "not_in_source" | "nothing_verified" };

export function filterAnswer(
  model: ModelAnswer,
  source: string,
  lang: Lang,
  mode: GuideMode,
  sameLanguage = false,
): GuideAnswer {
  const { supported, rejected } = verifyClaims(model.claims, source);
  const kept = supported.filter((c) => numbersSupported(c) && (!sameLanguage || namesSupported(c)));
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
  return fallback ?? null;
}

export interface GuideRequest {
  mode: GuideMode;
  age: GuideAge;
  lang: Lang;
  question?: string;
  history?: GuideTurn[];
}

export async function askGuide(chat: JsonChat, source: ExhibitText, request: GuideRequest): Promise<GuideAnswer> {
  const input = { ...request, name: source.name, source: source.description, sourceLang: source.lang };
  const raw = await chat({
    system: buildGuideSystemPrompt(input),
    text: buildGuideUserPrompt(input),
    schemaName: "guide_answer",
    schema: GUIDE_SCHEMA,
  });
  return filterAnswer(parseGuideResponse(raw), source.description, request.lang, request.mode, request.lang === source.lang);
}
