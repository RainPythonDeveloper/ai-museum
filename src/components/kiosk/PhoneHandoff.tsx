"use client";
import { useEffect, useState } from "react";
import jsQR from "jsqr";
import type { Lang } from "@/lib/i18n/locales";
import { K } from "@/lib/gestures/labels";
import { isLocalOnly } from "@/lib/gestures/handoff";
import { UiIcon } from "@/components/kiosk/Glyph";

// Shanyrak mark in the centre, as on the printed labels (src/components/qr/KazakhQrLabel.tsx).
const SHANYRAK = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<circle cx="50" cy="50" r="48" fill="#ffffff"/>
<circle cx="50" cy="50" r="40" fill="none" stroke="#b8872a" stroke-width="7"/>
<g fill="none" stroke="#1d3f72" stroke-width="5" stroke-linecap="round">
<path d="M36 13 Q26 50 36 87"/><path d="M50 10 V90"/><path d="M64 13 Q74 50 64 87"/>
<path d="M13 36 Q50 26 87 36"/><path d="M10 50 H90"/><path d="M13 64 Q50 74 87 64"/>
</g></svg>`)}`;

// Most decorative first; the first one that decodes back to the exact URL (also at half size) wins.
const STYLES = [
  { dots: "rounded", corners: "extra-rounded", cornerDots: "dot", logo: 0.26 },
  { dots: "rounded", corners: "square", cornerDots: "square", logo: 0.2 },
  { dots: "square", corners: "square", cornerDots: "square", logo: 0 },
] as const;
const SIZE = 480;

const cache = new Map<string, Promise<string | null>>();

function decodes(img: ImageBitmap, url: string, scale: number): boolean {
  const c = document.createElement("canvas");
  const pad = Math.round(SIZE * 0.1 * scale); // quiet zone, as on the white tile
  c.width = c.height = Math.round(SIZE * scale) + pad * 2;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, pad, pad, c.width - pad * 2, c.height - pad * 2);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  return jsQR(data.data, data.width, data.height)?.data === url;
}

/** Styled QR as a PNG object URL, or null if no style decodes reliably (then the card is hidden). */
function verifiedQr(url: string): Promise<string | null> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const { default: QRCodeStyling } = await import("qr-code-styling");
      for (const style of STYLES) {
        const qr = new QRCodeStyling({
          type: "canvas",
          width: SIZE,
          height: SIZE,
          margin: 0,
          data: url,
          qrOptions: { errorCorrectionLevel: style.logo ? "H" : "Q" },
          dotsOptions: { type: style.dots, color: "#142c52" },
          cornersSquareOptions: { type: style.corners, color: "#12808a" },
          cornersDotOptions: { type: style.cornerDots, color: "#142c52" },
          backgroundOptions: { color: "#ffffff" },
          ...(style.logo ? { image: SHANYRAK, imageOptions: { hideBackgroundDots: true, imageSize: style.logo, margin: 4 } } : {}),
        });
        const blob = (await qr.getRawData("png")) as Blob | null;
        if (!blob) continue;
        const bitmap = await createImageBitmap(blob);
        if (decodes(bitmap, url, 1) && decodes(bitmap, url, 0.5)) return URL.createObjectURL(blob);
      }
      return null;
    })().catch(() => null);
    cache.set(url, p);
  }
  return p;
}

/** ArtLens-style handoff: scan to open the same exhibit card on your phone, in the kiosk language. */
export function PhoneHandoff({ url, baseUrl, lang }: { url: string; baseUrl: string; lang: Lang }) {
  const [qr, setQr] = useState<{ url: string; src: string | null } | null>(null);

  useEffect(() => {
    let live = true;
    verifiedQr(url).then((src) => live && setQr({ url, src }));
    return () => {
      live = false;
    };
  }, [url]);

  const ready = qr?.url === url ? qr.src : undefined;
  if (ready === null) return null; // failed verification: no unreadable code on screen

  return (
    <div className="kiosk-handoff flex items-center gap-[clamp(1rem,1.4vw,1.75rem)] rounded-[1.75rem] p-[clamp(0.75rem,0.9vw,1.1rem)] pr-[clamp(1.25rem,1.8vw,2.25rem)]">
      <div className="grid aspect-square w-[clamp(8.5rem,10vw,12.5rem)] shrink-0 place-items-center rounded-[1.25rem] bg-white p-[clamp(0.6rem,0.75vw,0.9rem)]">
        {ready ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ready} alt="" data-handoff-url={url} className="kiosk-qr-in h-full w-full" />
        ) : (
          <span className="kiosk-qr-wait h-full w-full rounded-lg" />
        )}
      </div>
      <div className="min-w-0 max-w-[19rem]">
        <span className="mb-2 grid h-[2.4em] w-[2.4em] place-items-center rounded-full bg-gold/20 text-[clamp(0.9rem,1vw,1.25rem)] text-gold-soft">
          <UiIcon name="phone" className="h-[55%] w-[55%]" />
        </span>
        <p className="font-serif text-[clamp(1.3rem,1.7vw,2.15rem)] leading-tight font-semibold">{K.phoneTitle[lang]}</p>
        <p className="mt-1.5 text-[clamp(0.9rem,1vw,1.3rem)] leading-snug text-white/75">{K.phoneHint[lang]}</p>
        {isLocalOnly(baseUrl) && <p className="mt-2 text-[clamp(0.7rem,0.72vw,0.9rem)] text-white/45">{K.phoneLocal[lang]}</p>}
      </div>
    </div>
  );
}
