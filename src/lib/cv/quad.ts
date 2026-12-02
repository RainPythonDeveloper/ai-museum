/**
 * Geometry for the inventory-card scan: OpenCV finds a 4-point contour, these helpers order its
 * corners and size the perspective warp. Pure, so the tricky parts are unit-tested without OpenCV.
 */

export interface Point {
  x: number;
  y: number;
}

/** Corners in the order the warp needs: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

/**
 * Orders four corners clockwise starting at the top-left. Sorting by angle around the centroid
 * works for any rotation; the classic x+y / x−y trick breaks when the card is turned ~45°.
 */
export function orderQuad(points: readonly Point[]): Quad {
  if (points.length !== 4) throw new Error(`A quad needs 4 points, got ${points.length}`);
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  // Image y grows downwards, so increasing atan2 goes clockwise on screen.
  const clockwise = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  let start = 0;
  for (let i = 1; i < 4; i++) {
    const p = clockwise[i];
    const best = clockwise[start];
    if (p.x + p.y < best.x + best.y || (p.x + p.y === best.x + best.y && p.x < best.x)) start = i;
  }
  return [0, 1, 2, 3].map((k) => clockwise[(start + k) % 4]) as Quad;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Output size of the flattened card: the longer of each pair of opposite edges. */
export function quadSize([tl, tr, br, bl]: Quad): { width: number; height: number } {
  return {
    width: Math.round(Math.max(dist(tl, tr), dist(bl, br))),
    height: Math.round(Math.max(dist(tl, bl), dist(tr, br))),
  };
}

/** Shoelace area (absolute). */
export function quadArea(quad: Quad): number {
  let twice = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    twice += a.x * b.y - b.x * a.y;
  }
  return Math.abs(twice) / 2;
}

export function isConvex(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

/** A card must cover a fair share of the frame; smaller quads are usually a stamp or a shadow. */
export const MIN_CARD_AREA_RATIO = 0.15;

export function isUsableQuad(quad: Quad, imageWidth: number, imageHeight: number, minAreaRatio = MIN_CARD_AREA_RATIO): boolean {
  if (!isConvex(quad)) return false;
  const { width, height } = quadSize(quad);
  if (width < 32 || height < 32) return false;
  return quadArea(quad) >= minAreaRatio * imageWidth * imageHeight;
}

/** Flat list [x0, y0, x1, y1, …] in quad order, as cv.matFromArray(4, 1, CV_32FC2, …) expects. */
export const quadToArray = (quad: Quad): number[] => quad.flatMap((p) => [p.x, p.y]);
