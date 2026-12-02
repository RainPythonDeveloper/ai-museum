import type { Lang } from "@/lib/i18n/locales";

/** Pixel rectangle inside an image. */
export type Crop = { x: number; y: number; width: number; height: number };

/**
 * A "live portrait": a painting (layer A) over an AI reconstruction (layer B) that share one
 * layout, plus a depth map for the parallax. Assets are built once by
 * scripts/make-live-portrait.mjs and committed under public/live/<id>/.
 */
export type LivePortrait = {
  id: string;
  name: Record<Lang, string>;
  /** Life dates, only when a museum source text states them; otherwise null. */
  era: Record<Lang, string> | null;
  painting: {
    src: string;
    width: number;
    height: number;
    /** The canvas without the scan's frame; layer B and the depth map cover exactly this area. */
    crop: Crop;
    credit: Record<Lang, string>;
  };
  reconstruction: { src: string; width: number; height: number; credit: Record<Lang, string> };
  depth: { src: string };
};

export const LIVE_PORTRAITS: readonly LivePortrait[] = [
  {
    id: "abylai-khan",
    name: { kk: "Абылай хан", ru: "Абылай хан", en: "Abylai Khan" },
    // data/exhibits only mentions his death year (1781, Yasawi mausoleum text), not "1711–1781".
    era: null,
    painting: {
      // Provided by the team; the painting's original author is unknown.
      src: "/live/abylai-khan/portrait.png",
      width: 502,
      height: 610,
      crop: { x: 7, y: 7, width: 488, height: 596 },
      credit: {
        kk: "Портрет: команда материалдары (авторы белгісіз)",
        ru: "Портрет: материалы команды (автор неизвестен)",
        en: "Portrait: provided by the team (author unknown)",
      },
    },
    reconstruction: {
      src: "/live/abylai-khan/reconstruction.webp",
      width: 1024,
      height: 1248,
      credit: {
        kk: "ИИ-реконструкция: OpenAI gpt-image-2, портрет негізінде",
        ru: "ИИ-реконструкция: OpenAI gpt-image-2 по портрету",
        en: "AI reconstruction: OpenAI gpt-image-2 from the portrait",
      },
    },
    depth: { src: "/live/abylai-khan/depth.png" },
  },
];

export function getLivePortrait(id: string): LivePortrait | null {
  return LIVE_PORTRAITS.find((p) => p.id === id) ?? null;
}

/** Width / height of the visible canvas (the painting's crop). */
export function portraitAspect(p: LivePortrait): number {
  return p.painting.crop.width / p.painting.crop.height;
}

/**
 * Texture transform that shows only `crop` of an image: uv' = uv * repeat + offset, with v going
 * up from the bottom as in WebGL.
 */
export function cropToUv(crop: Crop, width: number, height: number) {
  return {
    repeat: [crop.width / width, crop.height / height] as const,
    offset: [crop.x / width, 1 - (crop.y + crop.height) / height] as const,
  };
}

/**
 * CSS box for an <img> inside a frame the size of `crop`, so only the crop shows (no-WebGL fallback).
 * Percentages are relative to the frame.
 */
export function cropToCss(crop: Crop, width: number, height: number) {
  const pct = (n: number) => `${+(n * 100).toFixed(4)}%`;
  return {
    width: pct(width / crop.width),
    height: pct(height / crop.height),
    left: pct(-crop.x / crop.width),
    top: pct(-crop.y / crop.height),
  };
}
