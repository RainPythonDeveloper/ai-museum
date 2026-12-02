import { describe, expect, it } from "vitest";
import { OneEuroFilter, OneEuroFilter2D } from "@/lib/gestures/one-euro";

const FRAME = 33;
// Deterministic "tracking noise" of ±0.01 screen widths.
const noise = (i: number) => (((i * 7919) % 13) / 13 - 0.5) * 0.02;
const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

describe("OneEuroFilter", () => {
  it("passes the first sample through", () => {
    expect(new OneEuroFilter().filter(0.42, 0)).toBe(0.42);
  });

  it("removes most jitter while the hand rests", () => {
    const f = new OneEuroFilter();
    const raw = Array.from({ length: 90 }, (_, i) => 0.5 + noise(i));
    const out = raw.map((v, i) => f.filter(v, i * FRAME)).slice(30);
    expect(spread(out)).toBeLessThan(spread(raw.slice(30)) * 0.35);
  });

  it("keeps up with a fast movement (small lag)", () => {
    const f = new OneEuroFilter();
    let last = 0;
    for (let i = 0; i <= 15; i++) last = f.filter(0.1 + i * 0.05, i * FRAME); // 0.1 → 0.85 in half a second
    expect(0.85 - last).toBeLessThan(0.08);
  });

  it("starts fresh after reset", () => {
    const f = new OneEuroFilter();
    f.filter(0.1, 0);
    f.filter(0.1, 33);
    f.reset();
    expect(f.filter(0.9, 66)).toBe(0.9);
  });
});

describe("OneEuroFilter2D", () => {
  it("filters both axes independently", () => {
    const f = new OneEuroFilter2D();
    expect(f.filter({ x: 0.2, y: 0.8 }, 0)).toEqual({ x: 0.2, y: 0.8 });
    const p = f.filter({ x: 0.21, y: 0.8 }, 33);
    expect(p.y).toBeCloseTo(0.8);
    expect(p.x).toBeGreaterThan(0.2);
    expect(p.x).toBeLessThan(0.21);
  });
});
