import { describe, expect, it } from "vitest";
import { easeTilt, easeToward, gyroTilt, MAX_TILT_RAD, pointerTilt, tiltToRotation } from "@/lib/live/parallax";

const stage = { left: 0, top: 0, width: 200, height: 100 };

describe("pointerTilt", () => {
  it("is zero in the centre and ±1 at the edges", () => {
    expect(pointerTilt({ x: 100, y: 50 }, stage)).toEqual({ x: 0, y: 0 });
    expect(pointerTilt({ x: 0, y: 0 }, stage)).toEqual({ x: -1, y: -1 });
    expect(pointerTilt({ x: 200, y: 100 }, stage)).toEqual({ x: 1, y: 1 });
  });
  it("clamps a pointer outside the stage", () => {
    expect(pointerTilt({ x: 900, y: -900 }, stage)).toEqual({ x: 1, y: -1 });
  });
  it("is neutral for an empty stage", () => {
    expect(pointerTilt({ x: 5, y: 5 }, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe("gyroTilt", () => {
  it("measures beta from the resting angle", () => {
    expect(gyroTilt(50, 0, 50)).toEqual({ x: 0, y: 0 });
    expect(gyroTilt(62.5, 12.5, 50)).toEqual({ x: 0.5, y: 0.5 });
  });
  it("clamps and survives missing sensor values", () => {
    expect(gyroTilt(180, -90, 0)).toEqual({ x: -1, y: 1 });
    expect(gyroTilt(null, 10, 0)).toEqual({ x: 0, y: 0 });
    expect(gyroTilt(Number.NaN, 10, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("easeToward", () => {
  it("covers half the distance in one half-life, independent of frame rate", () => {
    expect(easeToward(0, 1, 140, 140)).toBeCloseTo(0.5);
    let v = 0;
    for (let i = 0; i < 14; i++) v = easeToward(v, 1, 10, 140);
    expect(v).toBeCloseTo(0.5, 5);
  });
  it("never overshoots and snaps when close", () => {
    expect(easeToward(0, 1, 10_000, 140)).toBe(1);
    expect(easeToward(0.99995, 1, 1, 140)).toBe(1);
  });
  it("does not move on a zero or negative frame time", () => {
    expect(easeToward(0.3, 1, 0)).toBe(0.3);
    expect(easeToward(0.3, 1, -5)).toBe(0.3);
  });
  it("eases both axes", () => {
    const t = easeTilt({ x: 0, y: 0 }, { x: 1, y: -1 }, 140, 140);
    expect(t.x).toBeCloseTo(0.5);
    expect(t.y).toBeCloseTo(-0.5);
  });
});

describe("tiltToRotation", () => {
  it("maps horizontal pointer to rotation about Y and vertical to X, within the max", () => {
    expect(tiltToRotation({ x: 1, y: 0 })).toEqual({ x: 0, y: MAX_TILT_RAD });
    expect(tiltToRotation({ x: 0, y: -1 })).toEqual({ x: -MAX_TILT_RAD, y: 0 });
  });
});
