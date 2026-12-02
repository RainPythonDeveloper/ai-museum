import { describe, expect, it } from "vitest";
import { CONSTELLATION_WIDTH, ROW_HEIGHT, constellationLayout } from "@/lib/passport/constellation";

describe("constellationLayout", () => {
  it("is empty for no exhibits (and for nonsense counts)", () => {
    for (const n of [0, -3, Number.NaN]) {
      const c = constellationLayout(n);
      expect(c.points).toEqual([]);
      expect(c.segments).toEqual([]);
    }
  });

  it("centres a single seal", () => {
    const c = constellationLayout(1);
    expect(c.points).toEqual([{ x: 50, y: 14 }]);
    expect(c.segments).toEqual([]);
    expect(c.height).toBe(ROW_HEIGHT);
  });

  it("spaces five seals evenly in one zigzag row", () => {
    const c = constellationLayout(5);
    expect(c.points.map((p) => p.x)).toEqual([10, 30, 50, 70, 90]);
    expect(c.points.map((p) => p.y)).toEqual([14, 36, 14, 36, 14]);
    expect(c.segments).toHaveLength(4);
    expect(c.segments[0]).toBe("M10 14C20 14 20 36 30 36");
  });

  it("snakes back on the next row and bows outward at the turn", () => {
    const c = constellationLayout(7, 5);
    expect(c.height).toBe(2 * ROW_HEIGHT);
    expect(c.points[5]).toEqual({ x: 90, y: ROW_HEIGHT + 36 });
    expect(c.points[6]).toEqual({ x: 70, y: ROW_HEIGHT + 14 });
    expect(c.segments[4]).toBe(`M90 14C102 14 102 ${ROW_HEIGHT + 36} 90 ${ROW_HEIGHT + 36}`);
  });

  it("keeps every seal inside the drawing", () => {
    for (let n = 1; n <= 23; n++) {
      for (const p of constellationLayout(n, 4).points) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(CONSTELLATION_WIDTH);
      }
    }
  });
});
