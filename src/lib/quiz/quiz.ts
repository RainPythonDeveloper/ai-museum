/**
 * "Quiz yourself" (brief 3.4): three multiple-choice questions generated ONLY from the exhibit's
 * text. Each question carries a verbatim `quote` from that text; a question whose quote is not in
 * the source is dropped by the same gate the AI guide uses (verifyClaims), so the quiz cannot
 * test the visitor on an invented fact.
 */
import { z } from "zod";
import type { Exhibit, ExhibitText } from "@/lib/exhibits/types";
import { verifyClaims } from "@/lib/guide/verify-claims";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import {
  BadModelOutputError,
  parseJsonAnswer,
  type JsonChat,
} from "@/lib/scan/json-chat";

export const QUIZ_SIZE = 3;
export const OPTIONS_PER_QUESTION = 4;
/** Fewer verified questions than this after generation → one retry. */
export const MIN_QUESTIONS = 2;

const QuestionSchema = z.object({
  question: z.string().trim().min(1),
  options: z.array(z.string().trim().min(1)).length(OPTIONS_PER_QUESTION),
  correctIndex: z
    .number()
    .int()
    .min(0)
    .max(OPTIONS_PER_QUESTION - 1),
  quote: z.string().trim().min(1),
});
export type QuizQuestion = z.infer<typeof QuestionSchema>;

export interface Quiz {
  /** Language of the source text, which is also the language of the questions. */
  lang: Lang;
  questions: QuizQuestion[];
}

/** JSON schema for OpenAI strict structured output. */
export const QUIZ_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "options", "correctIndex", "quote"],
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correctIndex: { type: "integer" },
          quote: { type: "string" },
        },
      },
    },
  },
};

const LANGUAGE_NAME: Record<Lang, string> = {
  kk: "Kazakh",
  ru: "Russian",
  en: "English",
};

/**
 * The quiz source: the visitor's language when that text is authoritative, otherwise the closest
 * authoritative text. Unverified machine translations are never a source for quote checks.
 */
export function quizSourceFor(
  exhibit: Exhibit,
  lang: Lang,
): ExhibitText | null {
  const usable = (text: ExhibitText | undefined) =>
    text && !(text.origin === "machine_translation" && !text.verified)
      ? text
      : null;
  const order: Lang[] = [lang, ...LANGS.filter((other) => other !== lang)];
  for (const candidate of order) {
    const text = usable(exhibit.texts[candidate]);
    if (text) return text;
  }
  return null;
}

export function quizPrompt(text: ExhibitText): {
  system: string;
  text: string;
} {
  const language = LANGUAGE_NAME[text.lang];
  return {
    system: [
      `You write a short museum quiz in ${language}.`,
      `Write exactly ${QUIZ_SIZE} multiple-choice questions using ONLY facts stated in the museum text below. Never use outside knowledge.`,
      `Each question has exactly ${OPTIONS_PER_QUESTION} short options; exactly one is correct, and correctIndex is its 0-based position. Vary that position between questions.`,
      "Wrong options must be plausible but clearly wrong according to the text.",
      "quote: copy, character for character, the sentence fragment (at least 5 words) from the museum text that proves the correct answer. Do not translate, shorten words or fix typos in it.",
      `Questions and options must be in ${language}.`,
    ].join("\n"),
    text: `Exhibit: ${text.name}\n\nMuseum text:\n"""\n${text.description}\n"""`,
  };
}

/** Parses the model's answer; malformed questions are skipped, not fatal. Throws only when nothing is usable JSON. */
export function parseQuizAnswer(raw: string): QuizQuestion[] {
  const json = parseJsonAnswer(raw);
  const list = z.object({ questions: z.array(z.unknown()) }).safeParse(json);
  if (!list.success)
    throw new BadModelOutputError("Модель вернула вопросы не в том формате");
  const questions: QuizQuestion[] = [];
  for (const item of list.data.questions) {
    const parsed = QuestionSchema.safeParse(item);
    if (!parsed.success) continue;
    const options = parsed.data.options.map((option) => option.toLowerCase());
    if (new Set(options).size !== options.length) continue; // duplicate options make two answers "correct"
    questions.push(parsed.data);
  }
  return questions;
}

/** Keeps only questions whose quote is verbatim in the source text. */
export function keepVerified(
  questions: QuizQuestion[],
  source: string,
): QuizQuestion[] {
  const { supported } = verifyClaims(
    questions.map((q) => ({ text: q.question, quote: q.quote })),
    source,
  );
  const ok = new Set(supported.map((claim) => claim.quote));
  return questions.filter((q) => ok.has(q.quote));
}

/** Generates a verified quiz; retries once when fewer than MIN_QUESTIONS survive the quote check. */
export async function generateQuiz(
  chat: JsonChat,
  text: ExhibitText,
): Promise<Quiz> {
  const prompt = quizPrompt(text);
  let best: QuizQuestion[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await chat({
      ...prompt,
      schemaName: "museum_quiz",
      schema: QUIZ_JSON_SCHEMA,
    });
    const verified = keepVerified(parseQuizAnswer(raw), text.description).slice(
      0,
      QUIZ_SIZE,
    );
    if (verified.length > best.length) best = verified;
    if (best.length >= MIN_QUESTIONS) break;
  }
  if (best.length === 0)
    throw new BadModelOutputError(
      "Не удалось составить вопросы, подтверждённые текстом музея",
    );
  return { lang: text.lang, questions: best.map(shuffleOptions) };
}

/** FNV-1a hash of a string, used as a stable seed. */
function hashString(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Reorders the options so the correct one is not always first. The model tends to put the
 * answer at index 0 even when told to vary it. Seeded by the question text, so the same
 * question always gets the same order (stable across cache hits and tests).
 */
export function shuffleOptions(q: QuizQuestion): QuizQuestion {
  let seed = hashString(q.question) || 1;
  const next = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000;
  };
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    ...q,
    options: order.map((i) => q.options[i]),
    correctIndex: order.indexOf(q.correctIndex),
  };
}
