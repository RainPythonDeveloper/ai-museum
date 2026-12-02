import type { Database } from "@/lib/db/client";
import type { ExhibitText } from "@/lib/exhibits/types";
import type { JsonChat } from "@/lib/scan/json-chat";
import { getCachedQuiz, putCachedQuiz, quizCacheKey } from "@/lib/quiz/cache";
import { generateQuiz, type Quiz } from "@/lib/quiz/quiz";

/** Requests for the same quiz that arrive while it is being generated share one model call. */
const inFlight = new Map<string, Promise<Quiz>>();

/**
 * Cached quiz for this exhibit text, generating and caching it on a miss.
 * `chat` is a factory so a cache hit never needs an API key.
 */
export async function getOrCreateQuiz(
  db: Database,
  exhibitId: string,
  text: ExhibitText,
  chat: () => JsonChat,
): Promise<{ quiz: Quiz; cached: boolean }> {
  const key = quizCacheKey(exhibitId, text);
  const hit = getCachedQuiz(db, key);
  if (hit) return { quiz: hit, cached: true };

  const id = `${key.exhibitId}:${key.lang}:${key.textHash}`;
  let pending = inFlight.get(id);
  if (!pending) {
    pending = generateQuiz(chat(), text)
      .then((quiz) => {
        putCachedQuiz(db, key, quiz);
        return quiz;
      })
      .finally(() => inFlight.delete(id));
    inFlight.set(id, pending);
  }
  return { quiz: await pending, cached: false };
}
