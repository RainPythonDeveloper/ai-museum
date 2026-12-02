// Draws the "route complete" keepsake (1080×1920, story format) on a canvas: the visitor's seals on a
// winding trail, the monument names, the completion date and the museum's name. Browser-only.
import type { Lang } from "@/lib/i18n/locales";
import { formatDay, pl } from "@/lib/passport/labels";
import { sealDesign, sealSvgDocument } from "@/lib/passport/seal";
import { wrapLines } from "@/lib/passport/wrap";

export const KEEPSAKE_W = 1080;
export const KEEPSAKE_H = 1920;

const SAND = "#f4ecdc";
const INK = "#1c1a17";
const INK_SOFT = "#5b544a";
const LAPIS = "#1d3f72";
const GOLD = "#b8872a";

export interface KeepsakeInput {
  items: { id: string; name: string }[];
  lang: Lang;
  /** ISO time of the completing stamp. */
  completedAt: string;
}

function cssFont(variable: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v ? `${v}, ${fallback}` : fallback;
}

async function loadSeal(id: string, size: number): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sealSvgDocument(sealDesign(id), size))}`;
  await img.decode();
  return img;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tracking: number) {
  // Centre a letter-spaced line by measuring glyph by glyph (canvas letterSpacing is not everywhere).
  const chars = [...text];
  const width = chars.reduce((w, c) => w + ctx.measureText(c).width, 0) + tracking * (chars.length - 1);
  let cx = x - width / 2;
  ctx.textAlign = "left";
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + tracking;
  }
  ctx.textAlign = "center";
}

export async function renderKeepsake({ items, lang, completedAt }: KeepsakeInput): Promise<Blob> {
  const serif = cssFont("--font-lora", "Georgia, serif");
  const sans = cssFont("--font-inter", "system-ui, sans-serif");
  await Promise.all([
    document.fonts.load(`600 72px ${serif}`),
    document.fonts.load(`400 34px ${serif}`),
    document.fonts.load(`600 30px ${sans}`),
  ]).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = KEEPSAKE_W;
  canvas.height = KEEPSAKE_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");

  // Paper with a soft vignette and faint guilloche rings.
  ctx.fillStyle = SAND;
  ctx.fillRect(0, 0, KEEPSAKE_W, KEEPSAKE_H);
  const glow = ctx.createRadialGradient(540, 820, 100, 540, 960, 1150);
  glow.addColorStop(0, "rgba(255,255,255,0.55)");
  glow.addColorStop(1, "rgba(184,135,42,0.10)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, KEEPSAKE_W, KEEPSAKE_H);
  ctx.strokeStyle = "rgba(184,135,42,0.09)";
  ctx.lineWidth = 1.5;
  for (let r = 60; r < 1300; r += 22) {
    ctx.beginPath();
    ctx.arc(540, 2050, r, Math.PI, 2 * Math.PI);
    ctx.stroke();
  }

  // Double gold frame.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, KEEPSAKE_W - 96, KEEPSAKE_H - 96);
  ctx.lineWidth = 1;
  ctx.strokeRect(64, 64, KEEPSAKE_W - 128, KEEPSAKE_H - 128);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = GOLD;
  ctx.font = `600 30px ${sans}`;
  spaced(ctx, pl("brand", lang).toUpperCase(), 540, 190, 12);

  ctx.fillStyle = LAPIS;
  ctx.font = `600 76px ${serif}`;
  ctx.fillText(pl("completeEyebrow", lang), 540, 290);

  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 32px ${sans}`;
  wrapLines(pl("museumName", lang), 820, (s) => ctx.measureText(s).width, 2).forEach((line, i) => ctx.fillText(line, 540, 360 + i * 44));

  // Seals on a vertical zigzag trail.
  const n = items.length;
  const top = 560;
  const bottom = 1530;
  const step = n > 1 ? (bottom - top) / (n - 1) : 0;
  const size = Math.min(250, Math.max(120, step * 1.15 || 250));
  const pos = items.map((_, i) => ({ x: n === 1 ? 540 : i % 2 === 0 ? 330 : 750, y: n === 1 ? (top + bottom) / 2 : top + i * step }));

  ctx.strokeStyle = "rgba(184,135,42,0.65)";
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 14]);
  ctx.lineCap = "round";
  ctx.beginPath();
  pos.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else {
      const a = pos[i - 1];
      const my = (a.y + p.y) / 2;
      ctx.bezierCurveTo(a.x, my, p.x, my, p.x, p.y);
    }
  });
  ctx.stroke();
  ctx.setLineDash([]);

  const seals = await Promise.all(items.map((it) => loadSeal(it.id, Math.round(size * 2))));
  items.forEach((it, i) => {
    const { x, y } = pos[i];
    ctx.fillStyle = "rgba(244,236,220,0.92)";
    ctx.beginPath();
    ctx.arc(x, y, size / 2 + 6, 0, 2 * Math.PI);
    ctx.fill();
    ctx.drawImage(seals[i], x - size / 2, y - size / 2, size, size);

    const left = x < 540;
    const textX = left ? x + size / 2 + 34 : x - size / 2 - 34;
    const maxW = left ? KEEPSAKE_W - 110 - textX : textX - 110;
    ctx.textAlign = left ? "left" : "right";
    ctx.fillStyle = GOLD;
    ctx.font = `600 24px ${sans}`;
    ctx.fillText(String(i + 1).padStart(2, "0"), textX, y - 34);
    ctx.fillStyle = INK;
    ctx.font = `600 36px ${serif}`;
    wrapLines(it.name, maxW, (s) => ctx.measureText(s).width, 3).forEach((line, li) => ctx.fillText(line, textX, y + 12 + li * 46));
  });

  ctx.textAlign = "center";
  const date = formatDay(completedAt, lang);
  ctx.fillStyle = INK_SOFT;
  ctx.font = `400 28px ${sans}`;
  ctx.fillText(pl("completedOn", lang), 540, 1680);
  ctx.fillStyle = LAPIS;
  ctx.font = `600 44px ${serif}`;
  ctx.fillText(date, 540, 1740);
  ctx.fillStyle = GOLD;
  ctx.font = `600 22px ${sans}`;
  spaced(ctx, "AI MUSEUM", 540, 1808, 8);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"));
}

export const keepsakeFileName = (lang: Lang) => `zholzhazba-${lang}.png`;
