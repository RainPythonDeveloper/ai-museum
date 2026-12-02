import { describe, expect, it } from "vitest";
import {
  IDLE_CONFIG,
  attractSlide,
  createIdle,
  inputAllowed,
  isDeliberateMove,
  onActivity,
  onHand,
  tick,
} from "@/lib/gestures/idle";

const { idleMs, handConfirmMs, settleMs, exitGraceMs } = IDLE_CONFIG;

/** Feed a hand every 33 ms (30 fps) from `from` to `to`. */
function handFrames(s: ReturnType<typeof createIdle>, from: number, to: number, present = true) {
  for (let t = from; t <= to; t += 33) s = onHand(s, present, t);
  return s;
}

describe("attract mode timing", () => {
  it("starts in attract mode on first load", () => {
    expect(createIdle(0).attract).toBe(true);
    expect(inputAllowed(createIdle(0), 0)).toBe(false);
  });

  it("a key or mouse move exits instantly (after the settle window)", () => {
    const s = onActivity(createIdle(0), settleMs + 1);
    expect(s.attract).toBe(false);
    expect(s.exitedAt).toBe(settleMs + 1);
  });

  it("ignores activity right as attract starts, so the layout change cannot flap it", () => {
    const s = onActivity(createIdle(1000), 1000 + settleMs - 1);
    expect(s.attract).toBe(true);
  });

  it("a single false-positive hand frame does not wake it, a hand held briefly does", () => {
    let s = createIdle(0);
    s = onHand(s, true, 1000);
    s = onHand(s, false, 1033);
    expect(s.attract).toBe(true);
    s = handFrames(s, 2000, 2000 + handConfirmMs + 33);
    expect(s.attract).toBe(false);
  });

  it("enters attract only after idleMs without activity", () => {
    let s = onActivity(createIdle(0), 1000);
    expect(tick(s, 1000 + idleMs - 1).attract).toBe(false);
    s = tick(s, 1000 + idleMs);
    expect(s.attract).toBe(true);
    expect(s.enteredAt).toBe(1000 + idleMs);
  });

  it("a hand in view keeps the kiosk awake", () => {
    let s = onActivity(createIdle(0), 1000);
    s = handFrames(s, 1000, 1000 + idleMs + 5000);
    expect(tick(s, 1000 + idleMs + 5000).attract).toBe(false);
  });

  it("supports a longer threshold while reading", () => {
    const s = onActivity(createIdle(0), 1000);
    expect(tick(s, 1000 + idleMs + 1, 60_000).attract).toBe(false);
    expect(tick(s, 1000 + 60_000, 60_000).attract).toBe(true);
  });

  it("blocks gestures during the grace period after waking, so the waving hand is not a swipe", () => {
    const woke = onActivity(createIdle(0), 1000);
    expect(inputAllowed(woke, 1000 + exitGraceMs - 1)).toBe(false);
    expect(inputAllowed(woke, 1000 + exitGraceMs)).toBe(true);
    expect(inputAllowed(createIdle(0, false), 0)).toBe(true);
  });

  it("does not restart the hand timer when the hand stays across attract re-entry", () => {
    let s = onActivity(createIdle(0), 1000);
    s = tick(s, 1000 + idleMs);
    expect(s.handSince).toBeNull();
    s = handFrames(s, 1000 + idleMs + settleMs, 1000 + idleMs + settleMs + handConfirmMs + 40);
    expect(s.attract).toBe(false);
  });

  it("returns the same object when nothing changes (no extra renders)", () => {
    const s = createIdle(0, false);
    expect(onHand(s, false, 10)).toBe(s);
    expect(tick(s, 10)).toBe(s);
  });
});

describe("helpers", () => {
  it("treats tiny mouse moves as jitter", () => {
    expect(isDeliberateMove(2, 3)).toBe(false);
    expect(isDeliberateMove(5, 5)).toBe(true);
  });

  it("cycles slides", () => {
    expect(attractSlide(0, 5, 8000)).toBe(0);
    expect(attractSlide(8000, 5, 8000)).toBe(1);
    expect(attractSlide(8000 * 5 + 1, 5, 8000)).toBe(0);
    expect(attractSlide(100, 0, 8000)).toBe(0);
    expect(attractSlide(-50, 3, 8000)).toBe(0);
  });
});
