// Timeline math for the journey: eras sit on a straight line (no wrap-around, unlike the gallery ring).
/** A full-width pinch-drag moves this many eras. */
export const ERAS_PER_SCREEN = 2.5;
/** Share of the release velocity (screens/s) carried on as extra travel, and its cap in eras. */
const FLING_GAIN = 0.3;
const MAX_FLING_ERAS = 2;
/** How far past the first/last era the timeline may be dragged before it resists (rubber band). */
const OVERSCROLL = 0.35;

export const clampEra = (index: number, count: number) => Math.min(Math.max(0, Math.round(index)), Math.max(0, count - 1));

/** Continuous timeline position while dragging; resists past both ends like iOS scroll views. */
export function scrubPosition(start: number, dx: number, count: number): number {
  const raw = start - dx * ERAS_PER_SCREEN;
  const max = Math.max(0, count - 1);
  if (raw < 0) return -rubber(-raw);
  if (raw > max) return max + rubber(raw - max);
  return raw;
}
const rubber = (over: number) => OVERSCROLL * (1 - 1 / (1 + over / OVERSCROLL));

/** Era the timeline settles on after a release: follows the throw, never past the ends. */
export function settleEra(start: number, dx: number, vx: number, count: number): number {
  const dragged = start - dx * ERAS_PER_SCREEN;
  const carry = Math.max(-MAX_FLING_ERAS, Math.min(MAX_FLING_ERAS, -vx * FLING_GAIN * ERAS_PER_SCREEN));
  return clampEra(dragged + carry, count);
}

/** "c. 1910", "1872", "XII в." style label: negative years are BCE. */
export function yearLabel(year: number, circa: boolean, lang: "kk" | "ru" | "en"): string {
  const abs = Math.abs(year);
  const base = year < 0 ? `${abs} ${lang === "en" ? "BC" : lang === "ru" ? "до н. э." : "б.з.д."}` : String(abs);
  if (!circa) return base;
  return lang === "en" ? `c. ${base}` : lang === "ru" ? `ок. ${base}` : `шамамен ${base}`;
}
