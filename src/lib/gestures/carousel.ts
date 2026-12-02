/** Math for the endless cover-flow gallery. Positions are continuous (1.5 = halfway between cards). */

/** Signed distance from the gallery position to card `i`, wrapped into [-n/2, n/2). */
export function wrappedOffset(i: number, position: number, count: number): number {
  if (count <= 0) return 0;
  const d = (((i - position) % count) + count) % count;
  return d >= count / 2 ? d - count : d;
}

/** Index in 0..count-1 for a continuous position. */
export function indexAt(position: number, count: number): number {
  if (count <= 0) return 0;
  return ((Math.round(position) % count) + count) % count;
}

/** The continuous position nearest to `from` that shows card `index` (so the gallery never spins the long way). */
export function nearestPosition(index: number, from: number, count: number): number {
  if (count <= 0) return 0;
  return from + wrappedOffset(index, from, count);
}

/** Gallery cards per screen width dragged; tuned so one comfortable hand move flips about two cards. */
export const DRAG_CARDS_PER_SCREEN = 3.2;
/** How far a fling carries, in cards per (screen width per second) of release velocity. */
export const FLING_GAIN = 0.35;
export const MAX_FLING_CARDS = 3;

/** Where a drag that started at `startPosition` lands after release. */
export function flingTarget(startPosition: number, dx: number, vx: number): number {
  const dragged = startPosition - dx * DRAG_CARDS_PER_SCREEN;
  const carry = Math.max(-MAX_FLING_CARDS, Math.min(MAX_FLING_CARDS, -vx * FLING_GAIN * DRAG_CARDS_PER_SCREEN));
  return Math.round(dragged + carry);
}
