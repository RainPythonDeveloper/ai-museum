import { headers } from "next/headers";
import type { Metadata } from "next";
import { listExhibits } from "@/lib/db";
import { LANGS, pickLang } from "@/lib/i18n";
import { mediaUrl } from "@/lib/exhibit-view";
import type { KioskExhibit } from "./types";
import { Kiosk } from "./Kiosk";

export const metadata: Metadata = { title: "Gesture kiosk · AI Museum" };

// Touchless kiosk for a large museum screen with a webcam: the server loads published exhibits,
// the client runs MediaPipe gesture recognition locally in the browser.
export default async function KioskPage(props: PageProps<"/kiosk">) {
  const sp = await props.searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const exhibits: KioskExhibit[] = listExhibits({ status: "published" }).map((ex) => ({
    id: ex.id,
    photo: mediaUrl(ex.photo),
    photoCredit: ex.photoCredit ? [ex.photoCredit, ex.photoLicense].filter(Boolean).join(" · ") : null,
    era: ex.era,
    texts: Object.fromEntries(
      LANGS.flatMap((l) => {
        const tx = ex.texts[l];
        return tx ? [[l, { name: tx.name, description: tx.description, machine: tx.origin === "machine_translation" && !tx.verified }]] : [];
      }),
    ),
  }));

  return <Kiosk exhibits={exhibits} initialLang={lang} />;
}
