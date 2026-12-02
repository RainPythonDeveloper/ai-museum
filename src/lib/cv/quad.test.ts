import { describe, expect, it } from "vitest";
import { isConvex, isUsableQuad, orderQuad, quadArea, quadSize, quadToArray, type Point, type Quad } from "@/lib/cv/quad";

const rect: Quad = [
  { x: 10, y: 20 },
  { x: 210, y: 20 },
  { x: 210, y: 120 },
  { x: 10, y: 120 },
];

function rotate(points: Point[], degrees: number, cx = 500, cy = 500): Point[] {
  const a = (degrees * Math.PI) / 180;
  return points.map(({ x, y }) => ({
    x: cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a),
    y: cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a),
  }));
}

describe("orderQuad", () => {
  it("orders shuffled corners as top-left, top-right, bottom-right, bottom-left", () => {
    const shuffled = [rect[2], rect[0], rect[3], rect[1]];
    expect(orderQuad(shuffled)).toEqual(rect);
  });

  it("orders a perspective-skewed card (as photographed at an angle)", () => {
    const skewed = [
      { x: 620, y: 410 }, // br
      { x: 90, y: 60 }, // tl
      { x: 40, y: 450 }, // bl
      { x: 560, y: 30 }, // tr
    ];
    expect(orderQuad(skewed)).toEqual([skewed[1], skewed[3], skewed[0], skewed[2]]);
  });

  it("keeps a consistent clockwise order for a card turned 40°", () => {
    const square = [
      { x: 400, y: 400 },
      { x: 600, y: 400 },
      { x: 600, y: 600 },
      { x: 400, y: 600 },
    ];
    const turned = rotate(square, 40);
    const ordered = orderQuad([turned[3], turned[1], turned[0], turned[2]]);
    // Whatever corner starts, the sequence must follow the original clockwise cycle.
    const start = turned.indexOf(ordered[0]);
    expect(ordered).toEqual([0, 1, 2, 3].map((k) => turned[(start + k) % 4]));
    expect(isConvex(ordered)).toBe(true);
  });

  it("starts at the top-left even when another corner comes first by angle (diamond-like card)", () => {
    const left = { x: 200, y: 510 }; // far left, slightly below the centre: smallest x + y
    const top = { x: 500, y: 450 };
    const right = { x: 800, y: 500 };
    const bottom = { x: 500, y: 560 };
    expect(orderQuad([bottom, right, top, left])).toEqual([left, top, right, bottom]);
  });

  it("requires exactly four points", () => {
    expect(() => orderQuad(rect.slice(0, 3))).toThrow(/4 points/);
  });
});

describe("quad measurements", () => {
  it("sizes the warp by the longer opposite edges", () => {
    expect(quadSize(rect)).toEqual({ width: 200, height: 100 });
    const trapezoid: Quad = [
      { x: 50, y: 0 },
      { x: 150, y: 0 },
      { x: 200, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(quadSize(trapezoid).width).toBe(200);
  });

  it("computes the area and flattens for OpenCV", () => {
    expect(quadArea(rect)).toBe(20_000);
    expect(quadToArray(rect)).toEqual([10, 20, 210, 20, 210, 120, 10, 120]);
  });

  it("detects a self-intersecting (bow-tie) quad as not convex", () => {
    expect(isConvex([rect[0], rect[2], rect[1], rect[3]])).toBe(false);
  });
});

describe("isUsableQuad", () => {
  it("accepts a card covering a good part of the frame", () => {
    expect(isUsableQuad(rect, 250, 150)).toBe(true);
  });

  it("rejects a quad that is too small for a card", () => {
    expect(isUsableQuad(rect, 2000, 2000)).toBe(false);
  });

  it("rejects a degenerate sliver", () => {
    const sliver: Quad = [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(isUsableQuad(sliver, 300, 10)).toBe(false);
  });
});
