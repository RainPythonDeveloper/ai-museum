/** Validation of POST /api/guide bodies. */
import { z } from "zod";
import { GUIDE_AGES, GUIDE_MODES, MAX_HISTORY_TURNS } from "@/lib/guide/prompt";
import { LANGS } from "@/lib/i18n/locales";
import { err, ok, type Result } from "@/lib/result";

export const MAX_QUESTION_CHARS = 500;

const turnSchema = z.object({ role: z.enum(["visitor", "guide"]), text: z.string().max(2000) });

export const guideBodySchema = z
  .object({
    exhibit: z.string().trim().min(1).max(64),
    lang: z.enum(LANGS),
    mode: z.enum(GUIDE_MODES),
    age: z.enum(GUIDE_AGES).default("adult"),
    question: z.string().trim().max(MAX_QUESTION_CHARS).optional(),
    history: z.array(turnSchema).max(40).optional(),
  })
  .refine((body) => body.mode !== "ask" || Boolean(body.question), { message: "question", path: ["question"] });

export type GuideBody = z.infer<typeof guideBodySchema>;

const FIELD_MESSAGES: Record<string, string> = {
  exhibit: "exhibit id is required",
  lang: "lang must be kk, ru or en",
  mode: 'mode must be "story" or "ask"',
  age: 'age must be "child" or "adult"',
  question: `question is required in "ask" mode and must be at most ${MAX_QUESTION_CHARS} characters`,
  history: "history must be a list of { role, text } turns",
};

const SHAPE = 'Expected JSON: { exhibit, lang: "kk"|"ru"|"en", mode: "story"|"ask", age?: "child"|"adult", question? }';

export function parseGuideBody(value: unknown): Result<GuideBody, { field: string | null; message: string }> {
  const parsed = guideBodySchema.safeParse(value);
  if (parsed.success) {
    const { history, ...rest } = parsed.data;
    return ok(history ? { ...rest, history: history.slice(-MAX_HISTORY_TURNS) } : rest);
  }
  const issue = parsed.error.issues[0];
  const field = issue?.path[0] ? String(issue.path[0]) : null;
  return err({ field, message: (field && FIELD_MESSAGES[field]) || SHAPE });
}
