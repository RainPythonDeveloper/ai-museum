// "Continue on your phone": the URL the kiosk QR encodes. Same card the printed label opens,
// in the language the visitor chose at the kiosk. Pure and client-safe.
import type { Lang } from "@/lib/i18n/locales";

export function handoffUrl(baseUrl: string, exhibitId: string, lang: Lang): string {
  const base = baseUrl.replace(/\/+$/, "");
  return `${base}/e/${encodeURIComponent(exhibitId)}?lang=${lang}`;
}

/** Phones on the museum Wi-Fi cannot open "localhost": the kiosk warns staff instead of showing a dead QR. */
export function isLocalOnly(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  } catch {
    return true;
  }
}
