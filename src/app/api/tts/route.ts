import { getDb } from "@/lib/db/app-db";
import { getExhibit } from "@/lib/exhibits/repository";
import { narrate } from "@/lib/voice/narrate";
import { parseTtsQuery } from "@/lib/voice/narration";
import { audioResponse } from "@/lib/voice/range";

// ElevenLabs generation of ~1500 characters can take a while.
export const maxDuration = 120;

/**
 * GET /api/tts?exhibit=<id>&lang=<kk|ru|en>[&check=1] → MP3 narration of the card's description
 * (brief 3.4). 503 with { error: { message, missingEnv } } tells the client to fall back to the
 * browser voice. `check=1` answers without spending credits.
 */
export async function GET(req: Request) {
  const query = parseTtsQuery(new URL(req.url).searchParams);
  if (!query) return Response.json({ error: { field: "lang", message: "Нужны параметры exhibit и lang (kk, ru, en)" } }, { status: 400 });
  const exhibit = getExhibit(getDb(), query.exhibit);
  if (!exhibit || exhibit.status !== "published") return Response.json({ error: { message: "Экспонат не найден" } }, { status: 404 });

  let result;
  try {
    result = await narrate(exhibit, query.lang, query.check);
  } catch (e) {
    console.error("tts failed", e);
    return Response.json({ error: { message: "Озвучка недоступна" } }, { status: 503 });
  }
  if (!result) return Response.json({ error: { message: "У экспоната нет текста" } }, { status: 404 });
  if (result.kind === "unavailable") {
    if (!result.missingEnv) console.error("tts unavailable:", result.message);
    return Response.json({ available: false, error: { message: result.message, missingEnv: result.missingEnv ?? null } }, { status: 503 });
  }
  if (result.kind === "available") return Response.json({ available: true, source: result.source });
  return audioResponse(result.bytes, req.headers.get("range"), { "X-Narration-Source": result.source, ETag: `"${result.key}"` });
}
