import { describe, expect, it } from "vitest";
import { DRAG_CARDS_PER_SCREEN, flingTarget, indexAt, MAX_FLING_CARDS, nearestPosition, wrappedOffset } from "@/lib/gestures/carousel";

describe("wrappedOffset", () => {
  it("is the signed distance on an endless ring of cards", () => {
    expect(wrappedOffset(2, 0, 5)).toBe(2);
    expect(wrappedOffset(4, 0, 5)).toBe(-1); // the last card sits to the left of the first
    expect(wrappedOffset(0, 4, 5)).toBe(1);
    expect(wrappedOffset(1, 0.5, 5)).toBeCloseTo(0.5);
    expect(wrappedOffset(0, 12, 5)).toBe(-2);
  });

  it("handles empty and single-card galleries", () => {
    expect(wrappedOffset(0, 3, 0)).toBe(0);
    expect(wrappedOffset(0, 3.4, 1)).toBeCloseTo(0.6 - 1);
  });
});

describe("indexAt / nearestPosition", () => {
  it("rounds and wraps a continuous position to a card index", () => {
    expect(indexAt(0.4, 5)).toBe(0);
    expect(indexAt(5.6, 5)).toBe(1);
    expect(indexAt(-1.2, 5)).toBe(4);
  });

  it("takes the short way round", () => {
    expect(nearestPosition(4, 0, 5)).toBe(-1);
    expect(nearestPosition(1, 9, 5)).toBe(11);
    expect(indexAt(nearestPosition(3, 17.2, 5), 5)).toBe(3);
  });
});

describe("flingTarget", () => {
  it("a slow drag of one card width settles on the neighbouring card", () => {
    expect(flingTarget(0, -1 / DRAG_CARDS_PER_SCREEN, 0)).toBe(1);
    expect(flingTarget(3, 1 / DRAG_CARDS_PER_SCREEN, 0)).toBe(2);
  });

  it("a fast release carries further, but never more than the cap", () => {
    expect(flingTarget(0, -0.05, -1.5)).toBeGreaterThan(1);
    expect(flingTarget(0, 0, -100)).toBe(MAX_FLING_CARDS);
    expect(flingTarget(0, 0, 100)).toBe(-MAX_FLING_CARDS);
  });

  it("a tiny drag snaps back", () => {
    expect(flingTarget(2, -0.02, 0)).toBe(2);
  });
});
