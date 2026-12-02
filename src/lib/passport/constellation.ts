/**
 * Layout of the seal slots on the passport page: a winding "constellation" path in list order.
 * It is deliberately abstract (even spacing, zigzag): we have no coordinates of the monuments,
 * so the drawing must not suggest real positions or distances.
 */

export const CONSTELLATION_WIDTH = 100;
export const ROW_HEIGHT = 52;
const HIGH = 14;
const LOW = 36;

export interface Point {
  x: number;
  y: number;
}

export interface Constellation {
  width: number;
  height: number;
  points: Point[];
  /** SVG path data from point i to point i + 1. */
  segments: string[];
}

const r = (v: number) => Math.round(v * 100) / 100;

export function constellationLayout(count: number, perRow = 5): Constellation {
  const n = Math.max(0, Math.floor(count));
  const cols = Math.max(1, Math.min(n, Math.max(1, Math.floor(perRow))));
  const step = CONSTELLATION_WIDTH / cols;
  const points: Point[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const fromLeft = row % 2 === 0 ? col : cols - 1 - col; // boustrophedon: the path snakes back
    points.push({ x: r((fromLeft + 0.5) * step), y: row * ROW_HEIGHT + (i % 2 === 0 ? HIGH : LOW) });
  }

  const segments: string[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (Math.floor(i / cols) === Math.floor((i + 1) / cols)) {
      const mx = r((a.x + b.x) / 2);
      segments.push(`M${a.x} ${a.y}C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`);
    } else {
      // Turning into the next row: bow outward past the edge seal.
      const side = a.x > CONSTELLATION_WIDTH / 2 ? 1 : -1;
      const bow = r(step * 0.6 * side);
      segments.push(`M${a.x} ${a.y}C${r(a.x + bow)} ${a.y} ${r(b.x + bow)} ${b.y} ${b.x} ${b.y}`);
    }
  }

  const rows = Math.ceil(n / cols);
  return { width: CONSTELLATION_WIDTH, height: rows * ROW_HEIGHT, points, segments };
}
