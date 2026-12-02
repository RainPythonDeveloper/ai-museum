import { headers } from "next/headers";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { pickLang } from "@/lib/i18n/locales";
import { Kiosk } from "@/components/kiosk/Kiosk";
import { loadJourneys } from "@/lib/journey/load";
import { initialFromLink } from "@/lib/gestures/kiosk-state";
import type { ReadyJourney } from "@/lib/journey/schema";

export const metadata: Metadata = { title: "Gesture kiosk · AI Museum" };

// Touchless kiosk for a large museum screen with a webcam. The server loads published exhibits;
// the client runs MediaPipe gesture recognition locally in the browser.
export default async function KioskPage(props: PageProps<"/kiosk">) {
  await connection(); // node:sqlite is synchronous: without this the list would be frozen at build time
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" });
  const journeys = journeysFor(exhibits.map((e) => e.id));
  // Deep link from the visitor card: /kiosk?exhibit=<id>&view=journey|exhibit
  const initialState = initialFromLink(
    exhibits.map((e) => e.id),
    lang,
    { exhibit: one(sp.exhibit), view: one(sp.view) },
    (id) => Boolean(journeys[id]),
  );
  return <Kiosk exhibits={exhibits} initialLang={lang} journeys={journeys} initialState={initialState} />;
}

function one(v: string | string[] | undefined): string | null {
  return typeof v === "string" ? v : null;
}

/** Journeys of the shown exhibits. A broken journey file is logged and skipped; the others still show. */
function journeysFor(ids: string[]): Record<string, ReadyJourney> {
  const all = loadJourneys(undefined, undefined, (e) => console.warn("[kiosk] journey skipped:", e.message));
  return Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]]));
}
