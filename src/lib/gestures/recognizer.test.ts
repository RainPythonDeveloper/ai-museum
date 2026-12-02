import { describe, expect, it } from "vitest";
import type { GestureRecognizerResult } from "@mediapipe/tasks-vision";
import { MODEL_URL, TASKS_VISION_VERSION, WASM_BASE, toHandFrame } from "@/lib/gestures/recognizer";
import { readFileSync } from "node:fs";
import path from "node:path";

// The package's exports map hides package.json, so read the installed version from disk.
const pkg = JSON.parse(readFileSync(path.resolve("node_modules/@mediapipe/tasks-vision/package.json"), "utf8")) as { version: string };

const hand = (x: number) => Array.from({ length: 21 }, (_, i) => ({ x: i === 8 ? x + 0.1 : x, y: 0.4, z: 0, visibility: 1 }));
const result = (hands: ReturnType<typeof hand>[], gestures: { categoryName: string; score: number }[][]): GestureRecognizerResult =>
  ({ landmarks: hands, worldLandmarks: [], handedness: [], handednesses: [], gestures }) as unknown as GestureRecognizerResult;

describe("toHandFrame", () => {
  it("returns null without a hand", () => {
    expect(toHandFrame(result([], []), 0)).toBeNull();
  });

  it("mirrors x so the frame matches the mirrored preview and uses the first hand", () => {
    const f = toHandFrame(result([hand(0.2), hand(0.9)], [[{ categoryName: "Victory", score: 0.8 }], []]), 42);
    expect(f).toMatchObject({ t: 42, gesture: "Victory", score: 0.8 });
    expect(f!.wrist.x).toBeCloseTo(0.8);
    expect(f!.indexTip.x).toBeCloseTo(0.7);
  });

  it("maps unknown or missing categories to None", () => {
    expect(toHandFrame(result([hand(0.5)], [[{ categoryName: "Wave", score: 0.9 }]]), 0)?.gesture).toBe("None");
    expect(toHandFrame(result([hand(0.5)], []), 0)).toMatchObject({ gesture: "None", score: 0 });
  });
});

describe("model assets", () => {
  it("CDN wasm version matches the installed package", () => {
    expect(pkg.version).toBe(TASKS_VISION_VERSION);
    expect(WASM_BASE).toContain(`@${TASKS_VISION_VERSION}/`);
    expect(MODEL_URL).toMatch(/^https:\/\/storage\.googleapis\.com\/mediapipe-models\/gesture_recognizer\//);
  });
});

describe("toHandFrame pinch landmarks", () => {
  it("adds the mirrored thumb tip and the hand size", () => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
    lm[0] = { x: 0.5, y: 0.8, z: 0, visibility: 1 }; // wrist
    lm[9] = { x: 0.5, y: 0.6, z: 0, visibility: 1 }; // middle-finger knuckle
    lm[4] = { x: 0.3, y: 0.5, z: 0, visibility: 1 }; // thumb tip
    const f = toHandFrame(result([lm], [[{ categoryName: "None", score: 0.9 }]]), 0)!;
    expect(f.thumbTip!.x).toBeCloseTo(0.7);
    expect(f.scale).toBeCloseTo(0.2);
  });
});
