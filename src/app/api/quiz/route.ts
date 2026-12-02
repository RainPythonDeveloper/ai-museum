import { createOpenAIClient, getOpenAIModel } from "@/lib/ai/openai";
import { getDb } from "@/lib/db/app-db";
import { InputError } from "@/lib/errors";
import { getExhibit } from "@/lib/exhibits/repository";
import { parseLang } from "@/lib/i18n/locales";
import { getOrCreateQuiz } from "@/lib/quiz/get-quiz";
import { quizErrorResponse } from "@/lib/quiz/http";
import { quizSourceFor } from "@/lib/quiz/quiz";
import { openAIJsonChat } from "@/lib/scan/providers";

/** GET /api/quiz?exhibit=<id>&lang=<kk|ru|en> → { lang, questions: [{ question, options[4], correctIndex, quote }], cached } */
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const lang = parseLang(params.get("lang"));
    if (!lang) throw new InputError("lang", "lang must be kk, ru or en");
    const id = params.get("exhibit")?.trim();
    if (!id) throw new InputError("exhibit", "exhibit id is required");
    const db = getDb();
    const exhibit = getExhibit(db, id);
    if (!exhibit || exhibit.status !== "published") {
      return Response.json({ error: { field: "exhibit", message: "Exhibit not found" } }, { status: 404 });
    }
    const text = quizSourceFor(exhibit, lang);
    if (!text) {
      return Response.json({ error: { field: "exhibit", message: "This exhibit has no museum text to quiz on" } }, { status: 404 });
    }
    const { quiz, cached } = await getOrCreateQuiz(db, exhibit.id, text, () => openAIJsonChat(createOpenAIClient(), getOpenAIModel()));
    return Response.json({ ...quiz, cached });
  } catch (error) {
    return quizErrorResponse(error);
  }
}
