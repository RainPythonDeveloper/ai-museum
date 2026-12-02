import { headers } from "next/headers";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getDb } from "@/lib/db/app-db";
import { listExhibits } from "@/lib/exhibits/repository";
import { pickLang } from "@/lib/i18n/locales";
import { publicBaseUrl } from "@/lib/qr/public-base-url";
import { Kiosk } from "@/components/kiosk/Kiosk";

export const metadata: Metadata = { title: "Gesture kiosk · AI Museum" };

// Touchless kiosk for a large museum screen with a webcam. The server loads published exhibits;
// the client runs MediaPipe gesture recognition locally in the browser.
export default async function KioskPage(props: PageProps<"/kiosk">) {
  await connection(); // node:sqlite is synchronous: without this the list would be frozen at build time
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits = listExhibits(getDb(), { status: "published" });
  // Base URL for the "continue on your phone" QR: PUBLIC_BASE_URL, else the host this screen was opened on.
  return <Kiosk exhibits={exhibits} initialLang={lang} baseUrl={await publicBaseUrl()} />;
}
