import { segmentAudio, segmentLookup } from "@/lib/narration/audio";
import { segmentById } from "@/lib/narration/script";
import { parseNarrationQuery } from "@/lib/narration/url";
import { audioResponse } from "@/lib/voice/range";

// A segment is a sentence or two; ElevenLabs answers well within this.
export const maxDuration = 60;

/**
 * GET /api/kiosk/narration?id=<segment id>&lang=<kk|ru|en>[&check=1] → MP3 of one kiosk audio-guide
 * segment. The text is rebuilt from museum data by id; client-sent text is never spoken. 503 with
 * { available: false, error: { message, missingEnv } } tells the kiosk to fall back to the browser voice.
 * `check=1` answers without spending credits.
 */
export async function GET(req: Request) {
  const query = parseNarrationQuery(new URL(req.url).searchParams);
  if (!query) return Response.json({ error: { field: "id", message: "Нужны параметры id (сегмент озвучки) и lang (kk, ru, en)" } }, { status: 400 });

  let result;
  try {
    const segment = segmentById(query.id, query.lang, segmentLookup());
    if (!segment) return Response.json({ error: { message: "Сегмент озвучки не найден" } }, { status: 404 });
    result = await segmentAudio(segment, query.check);
  } catch (e) {
    console.error("kiosk narration failed", e);
    return Response.json({ error: { message: "Озвучка недоступна" } }, { status: 503 });
  }
  if (result.kind === "unavailable") {
    if (!result.missingEnv) console.error("kiosk narration unavailable:", result.message);
    return Response.json({ available: false, error: { message: result.message, missingEnv: result.missingEnv ?? null } }, { status: 503 });
  }
  if (result.kind === "available") return Response.json({ available: true, source: result.source });
  return audioResponse(result.bytes, req.headers.get("range"), { "X-Narration-Source": result.source, ETag: `"${result.key}"` });
}
