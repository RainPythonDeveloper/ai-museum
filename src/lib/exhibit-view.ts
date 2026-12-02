import type { Exhibit, ExhibitText } from "./db";
import { LANGS, type Lang } from "./i18n";

/** Text to show for the visitor's language, falling back to another language when missing. */
export function textFor(ex: Exhibit, lang: Lang): { text: ExhibitText; isFallback: boolean } | null {
  const own = ex.texts[lang];
  if (own) return { text: own, isFallback: false };
  const order: Lang[] = lang === "en" ? ["ru", "kk"] : lang === "kk" ? ["ru", "en"] : ["kk", "en"];
  for (const l of order) if (ex.texts[l]) return { text: ex.texts[l]!, isFallback: true };
  for (const l of LANGS) if (ex.texts[l]) return { text: ex.texts[l]!, isFallback: true };
  return null;
}

export const mediaUrl = (rel: string | null) => (rel ? `/media/${rel}` : null);

export function eraFor(ex: Exhibit, lang: Lang): string | null {
  if (!ex.era) return null;
  return ex.era[lang] ?? Object.values(ex.era)[0] ?? null;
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
