import { describe, expect, it } from "vitest";
import { GestureInterpreter, type CannedGesture, type GestureEvent, type HandFrame } from "@/lib/gestures/interpreter";

const FRAME_MS = 33;
const frame = (t: number, gesture: CannedGesture, x = 0.5, y = 0.5, score = 0.9): HandFrame => ({
  t,
  gesture,
  score,
  wrist: { x, y },
  indexTip: { x, y: y - 0.2 },
});
const frames = (n: number, from: number, make: (i: number, t: number) => HandFrame | null) =>
  Array.from({ length: n }, (_, i) => make(i, from + i * FRAME_MS));

function run(input: (HandFrame | null)[]): GestureEvent[] {
  const g = new GestureInterpreter();
  return input.flatMap((f) => g.update(f));
}
const withoutPointer = (events: GestureEvent[]) => events.filter((e) => e.type !== "pointer");

describe("swipe", () => {
  it("fast palm motion to the left is a left swipe", () => {
    expect(run(frames(10, 0, (i, t) => frame(t, "Open_Palm", 0.75 - i * 0.05)))).toEqual([{ type: "swipe", dir: "left" }]);
  });

  it("fires once per motion and ignores the slow return of the hand", () => {
    const out = run([
      ...frames(10, 0, (i, t) => frame(t, "Open_Palm", 0.3 + i * 0.05)),
      ...frames(40, 330, (i, t) => frame(t, "Open_Palm", 0.75 - i * 0.01)),
    ]);
    expect(out).toEqual([{ type: "swipe", dir: "right" }]);
  });

  it("ignores slow drift and mostly vertical motion", () => {
    expect(run(frames(30, 0, (i, t) => frame(t, "Open_Palm", 0.3 + i * 0.005)))).toEqual([]);
    expect(run(frames(10, 0, (i, t) => frame(t, "Open_Palm", 0.5 + i * 0.03, 0.2 + i * 0.06)))).toEqual([]);
  });

  it("only an open palm swipes: a relaxed hand steering the cursor does not", () => {
    expect(run(frames(10, 0, (i, t) => frame(t, "None", 0.75 - i * 0.05)))).toEqual([]);
    expect(run(frames(10, 0, (i, t) => frame(t, "Closed_Fist", 0.75 - i * 0.05))).some((e) => e.type === "swipe")).toBe(false);
  });

  it("does not fire while pointing, nor when a fast pointer movement stops", () => {
    const out = run([
      ...frames(20, 0, (i, t) => frame(t, "Pointing_Up", 0.3 + i * 0.03)),
      ...frames(15, 660, (_, t) => frame(t, "None", 0.87)),
    ]);
    expect(out.some((e) => e.type === "swipe")).toBe(false);
  });
});

describe("holds", () => {
  it("a fist held for 0.9 s fires once", () => {
    const out = run(frames(60, 0, (_, t) => frame(t, "Closed_Fist")));
    expect(out).toEqual([{ type: "hold", gesture: "Closed_Fist" }]);
  });

  it("does not fire before the hold time", () => {
    expect(run(frames(20, 0, (_, t) => frame(t, "Closed_Fist")))).toEqual([]);
  });

  it("a resting open palm is the cursor pose, never a hold", () => {
    const g = new GestureInterpreter();
    const out = frames(90, 0, (_, t) => frame(t, "Open_Palm")).flatMap((f) => g.update(f));
    expect(out).toEqual([]);
    expect(g.snapshot.hold).toBeNull();
  });

  it("re-arms after the gesture changes", () => {
    const out = run([
      ...frames(30, 0, (_, t) => frame(t, "Victory")),
      ...frames(10, 1000, (_, t) => frame(t, "None")),
      ...frames(30, 1400, (_, t) => frame(t, "Victory")),
    ]);
    expect(out).toEqual([
      { type: "hold", gesture: "Victory" },
      { type: "hold", gesture: "Victory" },
    ]);
  });

  it("tolerates single-frame flicker of the classifier", () => {
    const out = run(frames(40, 0, (i, t) => frame(t, i % 7 === 3 ? "None" : "Closed_Fist")));
    expect(out).toEqual([{ type: "hold", gesture: "Closed_Fist" }]);
  });

  it("switching gestures fires the new one", () => {
    const out = run([...frames(30, 0, (_, t) => frame(t, "Victory")), ...frames(40, 1000, (_, t) => frame(t, "Closed_Fist"))]);
    expect(out).toEqual([
      { type: "hold", gesture: "Victory" },
      { type: "hold", gesture: "Closed_Fist" },
    ]);
  });

  it("ignores low-confidence and one-frame blips", () => {
    expect(run(frames(40, 0, (_, t) => frame(t, "Victory", 0.5, 0.5, 0.3)))).toEqual([]);
    expect(run([...frames(10, 0, (_, t) => frame(t, "None")), frame(340, "Victory"), ...frames(30, 373, (_, t) => frame(t, "None"))])).toEqual([]);
  });

  it("reports hold progress for the UI", () => {
    const g = new GestureInterpreter();
    for (const f of frames(18, 0, (_, t) => frame(t, "Closed_Fist"))) g.update(f);
    expect(g.snapshot.hold).toBe("Closed_Fist");
    expect(g.snapshot.holdProgress).toBeGreaterThan(0.2);
    expect(g.snapshot.holdProgress).toBeLessThan(1);
  });
});

describe("air pointer", () => {
  it("follows the index fingertip mapped to the screen, clamped to 0..1", () => {
    const out = run([...frames(6, 0, (_, t) => frame(t, "Pointing_Up", 0.5, 0.5)), frame(200, "Pointing_Up", 0.99, 0.99)]);
    const pointers = out.filter((e) => e.type === "pointer");
    expect(pointers.length).toBeGreaterThan(1);
    if (pointers[0].type === "pointer") expect(pointers[0].x).toBeCloseTo(0.5);
    for (const p of pointers) {
      if (p.type !== "pointer") continue;
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1);
    }
  });

  it("does not appear on a one-frame blip", () => {
    expect(run([frame(0, "None"), frame(33, "Pointing_Up"), ...frames(10, 66, (_, t) => frame(t, "None"))])).toEqual([]);
  });

  it("ends when the hand is lost", () => {
    expect(withoutPointer(run([...frames(5, 0, (_, t) => frame(t, "Pointing_Up")), null]))).toEqual([{ type: "pointer-end" }]);
  });

  it("survives a short flicker but ends after the grace period", () => {
    const flicker = run([...frames(5, 0, (_, t) => frame(t, "Pointing_Up")), frame(170, "None"), frame(200, "Pointing_Up")]);
    expect(withoutPointer(flicker)).toEqual([]);
    const gone = run([...frames(5, 0, (_, t) => frame(t, "Pointing_Up")), ...frames(12, 170, (_, t) => frame(t, "None"))]);
    expect(withoutPointer(gone)).toEqual([{ type: "pointer-end" }]);
  });
});

describe("pinch suppression", () => {
  const pinched = (f: HandFrame): HandFrame => ({ ...f, pinching: true });

  it("a fast pinch-drag is not a swipe", () => {
    expect(run(frames(10, 0, (i, t) => pinched(frame(t, "None", 0.75 - i * 0.05))))).toEqual([]);
  });

  it("a pinch does not count as holding a gesture", () => {
    expect(run(frames(60, 0, (_, t) => pinched(frame(t, "Closed_Fist"))))).toEqual([]);
  });
});
