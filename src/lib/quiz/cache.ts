/**
 * SQLite cache for generated quizzes. Keyed by exhibit + source language + a hash of the source
 * text: editing the text changes the hash, so a stale quiz is never served.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { LANGS } from "@/lib/i18n/locales";
import type { ExhibitText } from "@/lib/exhibits/types";
import type { Quiz } from "@/lib/quiz/quiz";

export interface QuizCacheKey {
  exhibitId: string;
  lang: string;
  textHash: string;
}

/** Hash of everything the quiz is generated from (name + description), so either edit invalidates it. */
export function quizCacheKey(
  exhibitId: string,
  text: ExhibitText,
): QuizCacheKey {
  const textHash = createHash("sha256")
    .update(`${text.name}\n\n${text.description}`)
    .digest("hex")
    .slice(0, 32);
  return { exhibitId, lang: text.lang, textHash };
}

const CachedQuizSchema = z.object({
  lang: z.enum(LANGS),
  questions: z.array(
    z.object({
      question: z.string(),
      options: z.array(z.string()),
      correctIndex: z.number().int(),
      quote: z.string(),
    }),
  ),
});

/** Returns the cached quiz, or null when missing or unreadable (a broken row is regenerated, not served). */
export function getCachedQuiz(db: Database, key: QuizCacheKey): Quiz | null {
  const row = db
    .prepare(
      "SELECT quiz FROM quiz_cache WHERE exhibit_id = ? AND lang = ? AND text_hash = ?",
    )
    .get(key.exhibitId, key.lang, key.textHash) as { quiz: string } | undefined;
  if (!row) return null;
  try {
    const parsed = CachedQuizSchema.safeParse(JSON.parse(row.quiz));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function putCachedQuiz(
  db: Database,
  key: QuizCacheKey,
  quiz: Quiz,
): void {
  db.prepare(
    "INSERT OR REPLACE INTO quiz_cache (exhibit_id, lang, text_hash, quiz) VALUES (?, ?, ?, ?)",
  ).run(key.exhibitId, key.lang, key.textHash, JSON.stringify(quiz));
}
