// URL of one kiosk narration segment and its query parser. Client-safe: the player builds the URL,
// the /api/kiosk/narration route parses it.
import { isLang, type Lang } from "@/lib/i18n/locales";

export const NARRATION_ENDPOINT = "/api/kiosk/narration";
export const MAX_SEGMENT_ID_LENGTH = 200;

// Segment ids look like "scene:yasawi-mausoleum:1872:portal"; the charset alone rules out path tricks.
const SEGMENT_ID = /^[a-z0-9:-]+$/;

export function narrationUrl(id: string, lang: Lang): string {
  return `${NARRATION_ENDPOINT}?id=${encodeURIComponent(id)}&lang=${lang}`;
}

export type NarrationQuery = { id: string; lang: Lang; check: boolean };

/** `?id=<segment id>&lang=<kk|ru|en>[&check=1]`, or null when either parameter is missing or malformed. */
export function parseNarrationQuery(params: URLSearchParams): NarrationQuery | null {
  const id = params.get("id") ?? "";
  const lang = params.get("lang");
  if (!id || id.length > MAX_SEGMENT_ID_LENGTH || !SEGMENT_ID.test(id)) return null;
  if (!isLang(lang)) return null;
  return { id, lang, check: params.get("check") === "1" };
}
