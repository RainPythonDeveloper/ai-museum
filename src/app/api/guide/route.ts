import { createOpenAIClient, getOpenAIModel } from "@/lib/ai/openai";
import { getDb } from "@/lib/db/app-db";
import { getExhibit } from "@/lib/exhibits/repository";
import { askGuide, guideSource } from "@/lib/guide/answer";
import { guideErrorResponse } from "@/lib/guide/http";
import { parseGuideBody } from "@/lib/guide/request";
import { guideJsonChat } from "@/lib/guide/chat";
import { quoteSourceOf } from "@/lib/stories/labels";

/**
 * POST /api/guide { exhibit, lang, mode: "story"|"ask", age?, question?, history? } (brief 3.3)
 * → { answer: { kind: "answer", claims: [{ text, quote }], dropped } | { kind: "refusal", message, reason, dropped },
 *     source: { lang, kind } }. Every sentence is checked against the exhibit's text by verifyClaims.
 */
export async function POST(req: Request) {
  const parsed = parseGuideBody(await req.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
  const body = parsed.value;

  const exhibit = getExhibit(getDb(), body.exhibit);
  if (!exhibit || exhibit.status !== "published") {
    return Response.json({ error: { field: "exhibit", message: "Exhibit not found" } }, { status: 404 });
  }
  const source = guideSource(exhibit, body.lang);
  if (!source) {
    return Response.json({ error: { field: "exhibit", message: "This exhibit has no museum text for the guide" } }, { status: 404 });
  }

  try {
    const chat = guideJsonChat(createOpenAIClient(), getOpenAIModel());
    // Dropped sentences go to the server log so the team can see what the gates caught.
    const answer = await askGuide(chat, source, body, (claim, reason) =>
      console.info(`guide: dropped (${reason}) ${claim.text} <- ${claim.quote}`),
    );
    return Response.json({ answer, source: { lang: source.lang, kind: quoteSourceOf(source.origin) } });
  } catch (error) {
    return guideErrorResponse(error, body.lang);
  }
}
