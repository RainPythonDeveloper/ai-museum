/**
 * visionOS-style input from one hand: the point between the thumb and index fingertips is a smoothed
 * cursor, and bringing the two fingertips together is a pinch. A short pinch is a tap (click); a pinch
 * that moves is a drag with a release velocity, used to fling the gallery.
 * Pure and framework-free: fed with HandFrame objects, tested with synthetic frames.
 */
import type { HandFrame, Point } from "@/lib/gestures/interpreter";
import { OneEuroFilter2D } from "@/lib/gestures/one-euro";

/** Part of the camera frame mapped to the whole screen, so reaching a screen edge needs no arm stretching. */
export const POINTER_BOX = { x0: 0.18, x1: 0.82, y0: 0.12, y1: 0.72 } as const;

/** Fingertip gap divided by hand size (wrist → middle-finger knuckle). Hysteresis avoids chatter. */
export const PINCH_ENTER = 0.3;
export const PINCH_EXIT = 0.45;
/** Frames the pinch must be seen before it starts, and frames it may drop out before it ends. */
const ENTER_FRAMES = 2;
const EXIT_FRAMES = 3;
/** A pinch shorter and smaller than this is a tap. */
export const TAP_MAX_MS = 450;
export const TAP_MAX_TRAVEL = 0.035;
const VELOCITY_WINDOW_MS = 120;

export type PointerEvent =
  | { type: "hover"; x: number; y: number }
  | { type: "hover-end" }
  | { type: "pinch-start"; x: number; y: number }
  | { type: "pinch-move"; x: number; y: number; dx: number; dy: number }
  | { type: "pinch-end"; x: number; y: number; dx: number; dy: number; vx: number; vy: number; tap: boolean };
type PinchEnd = Extract<PointerEvent, { type: "pinch-end" }>;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function toScreen(p: Point): Point {
  return {
    x: clamp01((p.x - POINTER_BOX.x0) / (POINTER_BOX.x1 - POINTER_BOX.x0)),
    y: clamp01((p.y - POINTER_BOX.y0) / (POINTER_BOX.y1 - POINTER_BOX.y0)),
  };
}

/** Fingertip gap relative to hand size, or null when the frame lacks the landmarks. */
export function pinchRatio(frame: HandFrame): number | null {
  if (!frame.thumbTip || !frame.scale || frame.scale <= 0) return null;
  return dist(frame.thumbTip, frame.indexTip) / frame.scale;
}

export class HandPointer {
  private filter = new OneEuroFilter2D();
  private cursor: Point | null = null;
  private pinching = false;
  private enterCount = 0;
  private exitCount = 0;
  private start: { t: number; p: Point } | null = null;
  private travel = 0;
  private trail: { t: number; p: Point }[] = [];

  get isPinching() {
    return this.pinching;
  }

  /** Feed one frame (null = no hand). Returns the events this frame produced. */
  update(frame: HandFrame | null): PointerEvent[] {
    if (!frame) return this.lost();
    const events: PointerEvent[] = [];
    const raw = frame.thumbTip
      ? { x: (frame.thumbTip.x + frame.indexTip.x) / 2, y: (frame.thumbTip.y + frame.indexTip.y) / 2 }
      : frame.indexTip;
    const p = this.filter.filter(toScreen(raw), frame.t);
    this.cursor = p;
    events.push({ type: "hover", ...p });

    const ratio = pinchRatio(frame);
    const closed = ratio !== null && ratio < PINCH_ENTER;
    const open = ratio === null || ratio > PINCH_EXIT;

    if (!this.pinching) {
      this.enterCount = closed ? this.enterCount + 1 : 0;
      if (this.enterCount >= ENTER_FRAMES) {
        this.pinching = true;
        this.exitCount = 0;
        this.start = { t: frame.t, p };
        this.travel = 0;
        this.trail = [{ t: frame.t, p }];
        events.push({ type: "pinch-start", ...p });
      }
      return events;
    }

    this.exitCount = open ? this.exitCount + 1 : 0;
    const origin = this.start!.p;
    this.travel = Math.max(this.travel, dist(p, origin));
    this.trail.push({ t: frame.t, p });
    while (this.trail.length > 2 && frame.t - this.trail[0].t > VELOCITY_WINDOW_MS) this.trail.shift();

    if (this.exitCount >= EXIT_FRAMES) {
      events.push(this.endEvent(frame.t, p));
    } else {
      events.push({ type: "pinch-move", ...p, dx: p.x - origin.x, dy: p.y - origin.y });
    }
    return events;
  }

  private endEvent(t: number, p: Point): PinchEnd {
    const origin = this.start!.p;
    const first = this.trail[0];
    const span = Math.max(1, t - first.t) / 1000;
    const event: PinchEnd = {
      type: "pinch-end",
      x: p.x,
      y: p.y,
      dx: p.x - origin.x,
      dy: p.y - origin.y,
      vx: (p.x - first.p.x) / span,
      vy: (p.y - first.p.y) / span,
      tap: t - this.start!.t <= TAP_MAX_MS && this.travel <= TAP_MAX_TRAVEL,
    };
    this.pinching = false;
    this.enterCount = 0;
    this.start = null;
    this.trail = [];
    return event;
  }

  private lost(): PointerEvent[] {
    const events: PointerEvent[] = [];
    // Losing the hand mid-pinch ends the drag (never a tap: the visitor did not release on purpose).
    if (this.pinching && this.cursor) events.push({ ...this.endEvent(this.trail.at(-1)?.t ?? 0, this.cursor), tap: false });
    if (this.cursor) events.push({ type: "hover-end" });
    this.cursor = null;
    this.pinching = false;
    this.enterCount = 0;
    this.filter.reset();
    return events;
  }
}
