import { describe, expect, it } from "vitest";
import {
  brushFalloff,
  brushGradientStops,
  brushRadius,
  HEAL_DELAY_MS,
  HEAL_DURATION_MS,
  healStep,
  maskSize,
  radiusOnScreen,
  strokeStamps,
  uvToMaskPoint,
} from "@/lib/live/brush";

describe("maskSize", () => {
  it("keeps the portrait's aspect ratio on the long side", () => {
    expect(maskSize(488 / 596)).toEqual({ width: 314, height: 384 });
    expect(maskSize(2)).toEqual({ width: 384, height: 192 });
    expect(maskSize(1, 100)).toEqual({ width: 100, height: 100 });
  });
  it("rejects a broken aspect ratio", () => {
    expect(() => maskSize(0)).toThrow(/aspect/);
    expect(() => maskSize(Number.NaN)).toThrow(/aspect/);
    expect(() => maskSize(Infinity)).toThrow(/aspect/);
  });
});

describe("brushRadius", () => {
  it("scales with the short side and never collapses", () => {
    expect(brushRadius({ width: 300, height: 400 })).toBeCloseTo(42);
    expect(brushRadius({ width: 4, height: 4 })).toBe(2);
  });
});

describe("uvToMaskPoint", () => {
  const mask = { width: 100, height: 200 };
  it("flips v: the top of the portrait is row 0 of the mask canvas", () => {
    expect(uvToMaskPoint({ x: 0, y: 1 }, mask)).toEqual({ x: 0, y: 0 });
    expect(uvToMaskPoint({ x: 0.5, y: 0.5 }, mask)).toEqual({ x: 50, y: 100 });
    expect(uvToMaskPoint({ x: 1, y: 0 }, mask)).toEqual({ x: 100, y: 200 });
  });
  it("returns null when the raycast missed or gave garbage", () => {
    expect(uvToMaskPoint(null, mask)).toBeNull();
    expect(uvToMaskPoint(undefined, mask)).toBeNull();
    expect(uvToMaskPoint({ x: Number.NaN, y: 0 }, mask)).toBeNull();
  });
});

describe("radiusOnScreen", () => {
  it("scales the brush to the drawn portrait", () => {
    expect(radiusOnScreen(10, { width: 100, height: 120 }, 500)).toBe(50);
    expect(radiusOnScreen(10, { width: 0, height: 0 }, 500)).toBe(0);
  });
});

describe("strokeStamps", () => {
  it("stamps once at the first point of a stroke", () => {
    expect(strokeStamps(null, { x: 5, y: 5 }, 2)).toEqual([{ x: 5, y: 5 }]);
  });
  it("fills a fast drag with evenly spaced stamps ending at the pointer", () => {
    const stamps = strokeStamps({ x: 0, y: 0 }, { x: 10, y: 0 }, 2);
    expect(stamps).toHaveLength(5);
    expect(stamps.at(-1)).toEqual({ x: 10, y: 0 });
    for (let i = 1; i < stamps.length; i++) expect(stamps[i].x - stamps[i - 1].x).toBeCloseTo(2);
  });
  it("caps the number of stamps for a jump across the screen", () => {
    expect(strokeStamps({ x: 0, y: 0 }, { x: 10_000, y: 0 }, 1)).toHaveLength(64);
  });
  it("still stamps when the pointer did not move", () => {
    expect(strokeStamps({ x: 3, y: 3 }, { x: 3, y: 3 }, 2)).toEqual([{ x: 3, y: 3 }]);
  });
});

describe("brushFalloff", () => {
  it("is solid in the core, soft at the edge and zero outside", () => {
    expect(brushFalloff(0, 10)).toBe(1);
    expect(brushFalloff(3, 10)).toBe(1);
    const mid = brushFalloff(6.75, 10);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    expect(brushFalloff(10, 10)).toBe(0);
    expect(brushFalloff(15, 10)).toBe(0);
  });
  it("decreases monotonically", () => {
    let prev = 1;
    for (let d = 0; d <= 10; d += 0.5) {
      const a = brushFalloff(d, 10);
      expect(a).toBeLessThanOrEqual(prev);
      prev = a;
    }
  });
  it("gives gradient stops from opaque to transparent", () => {
    const stops = brushGradientStops();
    expect(stops[0]).toEqual([0, 1]);
    expect(stops.at(-1)).toEqual([1, 0]);
    for (let i = 1; i < stops.length; i++) expect(stops[i][0]).toBeGreaterThanOrEqual(stops[i - 1][0]);
  });
});

describe("healStep", () => {
  it("waits while the visitor is still exploring", () => {
    expect(healStep(0, 16)).toEqual({ kind: "wait" });
    expect(healStep(HEAL_DELAY_MS - 1, 16)).toEqual({ kind: "wait" });
  });
  it("fades after ~4 s idle with a frame-rate aware but never tiny alpha", () => {
    const step = healStep(HEAL_DELAY_MS + 100, 16);
    expect(step.kind).toBe("fade");
    if (step.kind === "fade") expect(step.alpha).toBeGreaterThanOrEqual(0.04);
    const slow = healStep(HEAL_DELAY_MS + 100, 100);
    if (slow.kind === "fade" && step.kind === "fade") expect(slow.alpha).toBeGreaterThan(step.alpha);
  });
  it("clears completely at the end so 8-bit leftovers cannot stay forever", () => {
    expect(healStep(HEAL_DELAY_MS + HEAL_DURATION_MS, 16)).toEqual({ kind: "clear" });
  });
});
