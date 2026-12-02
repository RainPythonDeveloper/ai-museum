import { describe, expect, it } from "vitest";
import type { HandFrame } from "@/lib/gestures/interpreter";
import { HandPointer, pinchRatio, POINTER_BOX, toScreen, type PointerEvent } from "@/lib/gestures/hand-pointer";

const FRAME = 33;
const SCALE = 0.2;
/** A hand at camera position (x, y) whose fingertips are `gap` × hand size apart. */
const hand = (t: number, x: number, y: number, gap: number): HandFrame => ({
  t,
  gesture: "None",
  score: 0.9,
  wrist: { x, y: y + 0.25 },
  indexTip: { x: x + (gap * SCALE) / 2, y },
  thumbTip: { x: x - (gap * SCALE) / 2, y },
  scale: SCALE,
});
const OPEN = 0.8;
const CLOSED = 0.1;

function run(frames: (HandFrame | null)[]) {
  const p = new HandPointer();
  return frames.flatMap((f) => p.update(f));
}
const of = <T extends PointerEvent["type"]>(events: PointerEvent[], type: T) =>
  events.filter((e): e is Extract<PointerEvent, { type: T }> => e.type === type);

describe("pointer mapping", () => {
  it("maps the comfortable camera box to the full screen and clamps outside it", () => {
    expect(toScreen({ x: POINTER_BOX.x0, y: POINTER_BOX.y0 })).toEqual({ x: 0, y: 0 });
    expect(toScreen({ x: POINTER_BOX.x1, y: POINTER_BOX.y1 })).toEqual({ x: 1, y: 1 });
    expect(toScreen({ x: 0, y: 1 })).toEqual({ x: 0, y: 1 });
  });

  it("measures the pinch relative to hand size, so distance from the camera does not matter", () => {
    expect(pinchRatio(hand(0, 0.5, 0.4, 0.5))).toBeCloseTo(0.5);
    const far = { ...hand(0, 0.5, 0.4, 0.5), scale: SCALE / 2 };
    far.indexTip = { x: 0.5 + (0.5 * SCALE) / 4, y: 0.4 };
    far.thumbTip = { x: 0.5 - (0.5 * SCALE) / 4, y: 0.4 };
    expect(pinchRatio(far)).toBeCloseTo(0.5);
    expect(pinchRatio({ ...hand(0, 0.5, 0.4, 0.5), thumbTip: undefined })).toBeNull();
  });
});

describe("HandPointer", () => {
  it("hovers while the hand is visible and ends hover when it is lost", () => {
    const out = run([hand(0, 0.5, 0.42, OPEN), hand(FRAME, 0.5, 0.42, OPEN), null]);
    expect(out.map((e) => e.type)).toEqual(["hover", "hover", "hover-end"]);
    const first = out[0] as Extract<PointerEvent, { type: "hover" }>;
    expect(first.x).toBeCloseTo(0.5);
    expect(first.y).toBeCloseTo(0.5);
  });

  it("a quick pinch in place is a tap", () => {
    const out = run([
      ...[0, 1, 2].map((i) => hand(i * FRAME, 0.5, 0.4, OPEN)),
      ...[3, 4, 5, 6].map((i) => hand(i * FRAME, 0.5, 0.4, CLOSED)),
      ...[7, 8, 9].map((i) => hand(i * FRAME, 0.5, 0.4, OPEN)),
    ]);
    expect(of(out, "pinch-start")).toHaveLength(1);
    expect(of(out, "pinch-end")).toEqual([expect.objectContaining({ tap: true })]);
  });

  it("needs two closed frames to start (a one-frame blip is not a pinch)", () => {
    const out = run([hand(0, 0.5, 0.4, OPEN), hand(33, 0.5, 0.4, CLOSED), hand(66, 0.5, 0.4, OPEN), hand(99, 0.5, 0.4, OPEN)]);
    expect(of(out, "pinch-start")).toEqual([]);
  });

  it("hysteresis: a half-open pinch keeps dragging, a brief dropout does not end it", () => {
    const frames = [
      hand(0, 0.5, 0.4, CLOSED),
      hand(33, 0.5, 0.4, CLOSED),
      hand(66, 0.5, 0.4, 0.38), // between the thresholds
      hand(99, 0.5, 0.4, 0.9), // one open frame
      hand(132, 0.5, 0.4, CLOSED),
    ];
    const out = run(frames);
    expect(of(out, "pinch-end")).toEqual([]);
    expect(of(out, "pinch-move")).toHaveLength(3);
  });

  it("a moving pinch is a drag with displacement and release velocity, not a tap", () => {
    const frames: HandFrame[] = [hand(0, 0.7, 0.4, CLOSED), hand(FRAME, 0.7, 0.4, CLOSED)];
    for (let i = 2; i < 14; i++) frames.push(hand(i * FRAME, 0.7 - (i - 1) * 0.025, 0.4, CLOSED));
    for (let i = 14; i < 17; i++) frames.push(hand(i * FRAME, 0.4, 0.4, OPEN));
    const out = run(frames);
    const moves = of(out, "pinch-move");
    expect(moves.at(-1)!.dx).toBeLessThan(-0.3);
    const [end] = of(out, "pinch-end");
    expect(end.tap).toBe(false);
    expect(end.dx).toBeLessThan(-0.3);
    expect(end.vx).toBeLessThan(0);
  });

  it("losing the hand mid-pinch ends the drag without a tap", () => {
    const out = run([hand(0, 0.5, 0.4, CLOSED), hand(33, 0.5, 0.4, CLOSED), hand(66, 0.5, 0.4, CLOSED), null]);
    expect(out.slice(-2)).toEqual([expect.objectContaining({ type: "pinch-end", tap: false }), { type: "hover-end" }]);
  });

  it("without thumb landmarks it still hovers from the index fingertip but never pinches", () => {
    const f = { ...hand(0, 0.5, 0.42, CLOSED), thumbTip: undefined };
    const out = run([f, { ...f, t: 33 }, { ...f, t: 66 }]);
    expect(out.every((e) => e.type === "hover")).toBe(true);
  });
});
