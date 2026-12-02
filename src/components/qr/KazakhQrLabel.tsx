"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

// Shanyrak (yurt crown) mark for the centre of the QR code. White disc hides the modules under it;
// error correction level H (30%) keeps the code readable.
const SHANYRAK = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<circle cx="50" cy="50" r="48" fill="#ffffff"/>
<circle cx="50" cy="50" r="40" fill="none" stroke="#b8872a" stroke-width="7"/>
<g fill="none" stroke="#1d3f72" stroke-width="5" stroke-linecap="round">
<path d="M36 13 Q26 50 36 87"/><path d="M50 10 V90"/><path d="M64 13 Q74 50 64 87"/>
<path d="M13 36 Q50 26 87 36"/><path d="M10 50 H90"/><path d="M13 64 Q50 74 87 64"/>
</g></svg>`)}`;

type Check = { state: "pending" } | { state: "ok"; small: boolean; style: string } | { state: "fail"; reason: string };

// Tried in order: the most decorative style first, then safer ones. The first style whose finished
// label decodes back to the exact URL is used, so a printed label is never unreadable.
const STYLES = [
  { name: "орнамент", dots: "rounded", corners: "extra-rounded", cornerDots: "dot", logo: 0.3 },
  { name: "орнамент, строгие углы", dots: "rounded", corners: "square", cornerDots: "square", logo: 0.26 },
  { name: "классический", dots: "square", corners: "square", cornerDots: "square", logo: 0.22 },
] as const;
const QR_SIZE = 720;

const W = 1200;
const H = 1650;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, "") + "…";
    return kept;
  }
  return lines;
}

function decode(canvas: HTMLCanvasElement, scale: number): string | null {
  const c = document.createElement("canvas");
  c.width = Math.round(canvas.width * scale);
  c.height = Math.round(canvas.height * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  return jsQR(data.data, data.width, data.height)?.data ?? null;
}

/**
 * Printable exhibit label: Kazakh-styled QR (ornament frame, shanyrak, tile colours) that is
 * verified by decoding the finished label at full size and at 25% (a small print / far phone).
 */
export function KazakhQrLabel({ url, title, subtitle, fileName }: { url: string; title: string; subtitle?: string | null; fileName: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const serifRef = useRef<HTMLSpanElement>(null);
  const [check, setCheck] = useState<Check>({ state: "pending" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCheck({ state: "pending" });
      const { default: QRCodeStyling } = await import("qr-code-styling");
      const makeQr = async (style: (typeof STYLES)[number]) => {
        const qr = new QRCodeStyling({
          type: "canvas",
          width: QR_SIZE,
          height: QR_SIZE,
          margin: 0,
          data: url,
          qrOptions: { errorCorrectionLevel: "H" },
          dotsOptions: { type: style.dots, color: "#142c52" },
          cornersSquareOptions: { type: style.corners, color: "#12808a" },
          cornersDotOptions: { type: style.cornerDots, color: "#142c52" },
          backgroundOptions: { color: "#ffffff" },
          image: SHANYRAK,
          imageOptions: { hideBackgroundDots: true, imageSize: style.logo, margin: 6 },
        });
        return createImageBitmap((await qr.getRawData("png")) as Blob);
      };
      const ornament = await loadImage("/ornament.svg");
      await document.fonts.ready;
      if (cancelled || !canvasRef.current) return;

      const serif = serifRef.current ? getComputedStyle(serifRef.current).fontFamily : "Georgia, serif";
      const sans = getComputedStyle(document.body).fontFamily;
      const canvas = canvasRef.current;
      let lastFail = "QR не распознан";
      for (const style of STYLES) {
      const qrImg = await makeQr(style);
      if (cancelled) return;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      // Background and double frame
      ctx.fillStyle = "#f6f1e7";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#1d3f72";
      ctx.lineWidth = 14;
      ctx.strokeRect(30, 30, W - 60, H - 60);
      ctx.strokeStyle = "#b8872a";
      ctx.lineWidth = 4;
      ctx.strokeRect(54, 54, W - 108, H - 108);

      // Ornament bands (qoshqar muiz) top and bottom
      const bandH = 48;
      const tileW = (ornament.width / ornament.height) * bandH;
      for (const y of [80, H - 80 - bandH]) {
        for (let x = 80; x + tileW <= W - 80; x += tileW) ctx.drawImage(ornament, x, y, tileW, bandH);
      }

      // Title
      ctx.fillStyle = "#1c1a17";
      ctx.textAlign = "center";
      ctx.font = `600 64px ${serif}`;
      const lines = wrapLines(ctx, title, W - 220, 2);
      lines.forEach((l, i) => ctx.fillText(l, W / 2, 230 + i * 76));
      if (subtitle) {
        ctx.fillStyle = "#5b544a";
        ctx.font = `500 34px ${sans}`;
        ctx.fillText(subtitle, W / 2, 230 + lines.length * 76 + 10);
      }

      // QR on a white tile with a quiet zone of at least 4 modules (QR spec)
      const qrSize = QR_SIZE;
      const qx = (W - qrSize) / 2;
      const qy = 440;
      const quiet = 80;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(qx - quiet, qy - quiet, qrSize + quiet * 2, qrSize + quiet * 2, 36);
      ctx.fill();
      ctx.drawImage(qrImg, qx, qy, qrSize, qrSize);

      // Call to action in three languages
      ctx.fillStyle = "#1d3f72";
      ctx.font = `700 46px ${sans}`;
      ctx.fillText("Сканерлеңіз · Отсканируйте · Scan", W / 2, qy + qrSize + 160);
      ctx.fillStyle = "#5b544a";
      ctx.font = `400 32px ${sans}`;
      ctx.fillText("Тарих · История · Story  —  ҚАЗ / РУС / ENG", W / 2, qy + qrSize + 215);

      // Verify: the finished label must decode to exactly this URL, also when printed small.
      const full = decode(canvas, 1);
      if (full === url) {
        setCheck({ state: "ok", small: decode(canvas, 0.25) === url, style: style.name });
        return;
      }
      lastFail = full ? `читается другой адрес: ${full}` : "QR не распознан";
      }
      setCheck({ state: "fail", reason: lastFail });
    })().catch((e) => !cancelled && setCheck({ state: "fail", reason: String(e?.message ?? e) }));
    return () => {
      cancelled = true;
    };
  }, [url, title, subtitle]);

  const download = () => {
    canvasRef.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${fileName}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <span ref={serifRef} className="font-serif" aria-hidden style={{ position: "absolute", visibility: "hidden" }}>
        Ә
      </span>
      <canvas ref={canvasRef} className="w-full max-w-sm rounded-xl shadow-lg print:max-w-none print:shadow-none" aria-label={`QR: ${url}`} />
      <div className="no-print flex w-full max-w-sm flex-col gap-3">
        {check.state === "pending" && <p className="rounded-xl bg-white px-4 py-3 text-sm text-ink-soft">Проверяем, что QR читается…</p>}
        {check.state === "ok" && (
          <p className="rounded-xl bg-turquoise-soft px-4 py-3 text-sm text-ink">
            ✓ QR проверен (стиль «{check.style}»): декодируется в <span className="font-mono break-all">{url}</span>
            {check.small ? " — в том числе при печати в 4 раза меньше." : ". При сильном уменьшении может не читаться — печатайте не меньше 5 см."}
          </p>
        )}
        {check.state === "fail" && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-danger">✗ QR не прошёл проверку ({check.reason}). Этикетку печатать нельзя.</p>
        )}
        <div className="flex gap-3">
          <button
            onClick={download}
            disabled={check.state !== "ok"}
            className="flex-1 rounded-xl bg-lapis px-4 py-3 text-sm font-semibold text-white transition hover:bg-lapis-deep disabled:opacity-40"
          >
            Скачать PNG
          </button>
          <button
            onClick={() => window.print()}
            disabled={check.state !== "ok"}
            className="flex-1 rounded-xl border border-lapis px-4 py-3 text-sm font-semibold text-lapis transition hover:bg-white disabled:opacity-40"
          >
            Печать
          </button>
        </div>
      </div>
    </div>
  );
}
