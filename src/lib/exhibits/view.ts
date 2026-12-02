/** Pure helpers that turn an Exhibit into what a page shows. Safe to import anywhere. */
import { LANGS, type Lang } from "@/lib/i18n/locales";
import type { Exhibit, ExhibitText } from "@/lib/exhibits/types";

/** Fallback order when the visitor's language is missing: the closest language a visitor is likely to read. */
const FALLBACK: Record<Lang, Lang[]> = { kk: ["ru", "en"], ru: ["kk", "en"], en: ["ru", "kk"] };

/** Text for the visitor's language, or another language with `isFallback` so the UI can say so. */
export function textFor(exhibit: Exhibit, lang: Lang): { text: ExhibitText; isFallback: boolean } | null {
  const own = exhibit.texts[lang];
  if (own) return { text: own, isFallback: false };
  for (const other of [...FALLBACK[lang], ...LANGS]) {
    const text = exhibit.texts[other];
    if (text) return { text, isFallback: true };
  }
  return null;
}

export function eraFor(exhibit: Exhibit, lang: Lang): string | null {
  if (!exhibit.era) return null;
  return exhibit.era[lang] ?? Object.values(exhibit.era)[0] ?? null;
}

/** Name for admin screens and page titles: Kazakh first, then Russian, then English. */
export function displayName(exhibit: Exhibit, order: Lang[] = ["kk", "ru", "en"]): string | null {
  for (const lang of order) if (exhibit.texts[lang]) return exhibit.texts[lang]!.name;
  return null;
}

const TOUR_BASE = "https://vrmir3d.com/AzretSultan_VR/";

/**
 * Link to the Mir3d 3DVista tour. The tour's panoramas carry generic labels ("Внутри",
 * "Аэропанорама"), so a by-name deep link is unreliable; we open the tour and name the scene
 * from its menu (e.g. "Мавзолей Ахмеда Ясави") next to the button.
 */
export function tourUrl(scene: string | null): string | null {
  return scene ? TOUR_BASE : null;
}
