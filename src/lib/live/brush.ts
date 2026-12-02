// Math of the reveal brush: the visitor paints white into a small grey mask canvas; the shader
// shows the reconstruction where the mask is white. Pure functions, so they run in Vitest.

export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Long side of the mask canvas in pixels: soft edges hide the low resolution and painting stays cheap. */
export const MASK_LONG_SIDE = 384;

/** Idle time before the mask starts to heal, and how long healing takes. */
export const HEAL_DELAY_MS = 4000;
export const HEAL_DURATION_MS = 1600;

/** Mask canvas size with the portrait's aspect ratio (width / height). */
export function maskSize(aspect: number, longSide = MASK_LONG_SIDE): Size {
  if (!(aspect > 0) || !Number.isFinite(aspect)) throw new Error(`invalid aspect ratio: ${aspect}`);
  return aspect >= 1
    ? { width: longSide, height: Math.max(1, Math.round(longSide / aspect)) }
    : { width: Math.max(1, Math.round(longSide * aspect)), height: longSide };
}

/** Brush radius in mask pixels: ~14% of the short side, so one finger stroke uncovers a feature. */
export function brushRadius(mask: Size, fraction = 0.14): number {
  return Math.max(2, Math.min(mask.width, mask.height) * fraction);
}

/**
 * A texture coordinate on the portrait (from a raycast; v grows upwards as in WebGL) → mask pixels
 * (y grows downwards as in a 2D canvas). Null when the pointer missed the portrait.
 */
export function uvToMaskPoint(uv: Point | null | undefined, mask: Size): Point | null {
  if (!uv || !Number.isFinite(uv.x) || !Number.isFinite(uv.y)) return null;
  return { x: uv.x * mask.width, y: (1 - uv.y) * mask.height };
}

/** Brush radius in mask pixels → CSS pixels on a portrait drawn `frameWidth` wide (for the cursor ring). */
export function radiusOnScreen(radius: number, mask: Size, frameWidth: number): number {
  return mask.width > 0 ? (radius / mask.width) * frameWidth : 0;
}

/**
 * Brush stamps from `from` to `to`, spaced at most `spacing` apart, excluding `from` (it was
 * stamped by the previous event) and always ending at `to`. A fast drag stays a continuous stroke.
 */
export function strokeStamps(from: Point | null, to: Point, spacing: number): Point[] {
  if (!from) return [to];
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(spacing, 0.5)));
  // Cap the work for a pointer that jumped across the screen.
  const n = Math.min(steps, 64);
  return Array.from({ length: n }, (_, i) => ({ x: from.x + (dx * (i + 1)) / n, y: from.y + (dy * (i + 1)) / n }));
}

/**
 * Opacity of the brush at distance `d` from its centre: solid core, smooth fall-off to 0 at `radius`.
 * Used to build the radial gradient's colour stops.
 */
export function brushFalloff(d: number, radius: number, hardness = 0.35): number {
  if (d >= radius) return 0;
  const core = radius * hardness;
  if (d <= core) return 1;
  const t = (d - core) / (radius - core);
  return 1 - t * t * (3 - 2 * t);
}

/** Colour stops [offset 0..1, alpha] for a CanvasGradient that matches brushFalloff. */
export function brushGradientStops(hardness = 0.35, count = 6): Array<[number, number]> {
  const stops: Array<[number, number]> = [[0, 1]];
  for (let i = 0; i <= count; i++) {
    const offset = hardness + ((1 - hardness) * i) / count;
    stops.push([offset, brushFalloff(offset, 1, hardness)]);
  }
  return stops;
}

/** Per-stamp opacity: a single stamp is soft, overlapping stamps build up to full reveal. */
export const STAMP_ALPHA = 0.55;

export type HealStep = { kind: "wait" } | { kind: "fade"; alpha: number } | { kind: "clear" };

/**
 * What to do to the mask this frame after `idleMs` without painting: nothing before HEAL_DELAY_MS,
 * then fade it out over HEAL_DURATION_MS (destination-out with `alpha`), then clear it. The final
 * clear matters: 8-bit canvas pixels stop shrinking under a small fade and would never reach 0.
 */
export function healStep(idleMs: number, dtMs: number, delay = HEAL_DELAY_MS, duration = HEAL_DURATION_MS): HealStep {
  if (idleMs < delay) return { kind: "wait" };
  if (idleMs >= delay + duration) return { kind: "clear" };
  const alpha = Math.min(1, Math.max(0.04, (3 * Math.max(dtMs, 0)) / duration));
  return { kind: "fade", alpha };
}
