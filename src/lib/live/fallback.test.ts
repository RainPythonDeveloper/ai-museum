import { describe, expect, it } from "vitest";
import { chooseRenderMode, detectWebGL, prefersReducedMotion, sliderPercent } from "@/lib/live/fallback";

describe("detectWebGL", () => {
  it("accepts WebGL2 or WebGL1", () => {
    expect(detectWebGL(() => ({ getContext: (id: string) => (id === "webgl2" ? {} : null) }))).toBe(true);
    expect(detectWebGL(() => ({ getContext: (id: string) => (id === "webgl" ? {} : null) }))).toBe(true);
  });
  it("is false when no context can be created, no canvas exists, or creation throws", () => {
    expect(detectWebGL(() => ({ getContext: () => null }))).toBe(false);
    expect(detectWebGL(() => null)).toBe(false);
    expect(
      detectWebGL(() => {
        throw new Error("blocked");
      }),
    ).toBe(false);
  });
});

describe("prefersReducedMotion", () => {
  it("reads the media query and tolerates a missing or broken matchMedia", () => {
    expect(prefersReducedMotion((q) => ({ matches: q.includes("reduce") }))).toBe(true);
    expect(prefersReducedMotion(() => ({ matches: false }))).toBe(false);
    expect(prefersReducedMotion(undefined)).toBe(false);
    expect(
      prefersReducedMotion(() => {
        throw new Error("nope");
      }),
    ).toBe(false);
  });
});

describe("chooseRenderMode", () => {
  it("uses WebGL with parallax by default", () => {
    expect(chooseRenderMode({ webgl: true, reducedMotion: false })).toEqual({ renderer: "webgl", parallax: true });
  });
  it("keeps the reveal but drops parallax for reduced motion", () => {
    expect(chooseRenderMode({ webgl: true, reducedMotion: true })).toEqual({ renderer: "webgl", parallax: false });
  });
  it("falls back to the CSS slider without WebGL", () => {
    expect(chooseRenderMode({ webgl: false, reducedMotion: false })).toEqual({ renderer: "slider", parallax: false });
  });
});

describe("sliderPercent", () => {
  it("maps and clamps the pointer", () => {
    expect(sliderPercent(150, 100, 200)).toBe(25);
    expect(sliderPercent(0, 100, 200)).toBe(0);
    expect(sliderPercent(900, 100, 200)).toBe(100);
    expect(sliderPercent(10, 0, 0)).toBe(50);
  });
});
