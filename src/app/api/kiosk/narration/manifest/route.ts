import { connection } from "next/server";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { LANGS } from "@/lib/i18n/locales";
import { loadJourneys } from "@/lib/journey/load";
import { allSegments } from "@/lib/narration/script";

/**
 * GET /api/kiosk/narration/manifest → every audio-guide line of the published exhibits, for
 * `npm run warm-narration`, which pre-generates the ElevenLabs audio and commits it (data/narration)
 * so the kiosk speaks with the narrator even without a key. Texts are museum data, no secrets.
 */
export async function GET() {
  await connection();
  const exhibits = listExhibits(getDb(), { status: "published" });
  const journeys = loadJourneys(undefined, undefined, (e) => console.warn("[narration] journey skipped:", e.message));
  const segments = LANGS.flatMap((lang) => allSegments(exhibits, journeys, lang).map((s) => ({ id: s.id, lang, chars: s.text.length })));
  const stories = exhibits.flatMap((e) => LANGS.map((lang) => ({ exhibit: e.id, lang, journey: Boolean(journeys[e.id]) })));
  return Response.json({ segments, stories });
}
