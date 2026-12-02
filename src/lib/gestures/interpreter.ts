// Turns per-frame MediaPipe output into kiosk events (swipe, hold, air pointer).
// Pure and framework-free, so it can be fed synthetic frames in tests or from the dev console.

export const CANNED_GESTURES = [
  "None",
  "Closed_Fist",
  "Open_Palm",
  "Pointing_Up",
  "Thumb_Down",
  "Thumb_Up",
  "Victory",
  "ILoveYou",
] as const;
export type CannedGesture = (typeof CANNED_GESTURES)[number];

export type HoldGesture = "Open_Palm" | "Victory" | "Closed_Fist" | "Thumb_Up" | "Thumb_Down";

export type Point = { x: number; y: number };

/**
 * One video frame for the first detected hand. Coordinates are normalized 0..1 and already
 * mirrored to screen space (x = 0 is the left edge of the screen as the visitor sees it).
 */
export type HandFrame = {
  t: number; // ms, monotonic
  gesture: CannedGesture;
  score: number;
  wrist: Point;
  indexTip: Point;
};

export type GestureEvent =
  | { type: "swipe"; dir: "left" | "right" }
  | { type: "hold"; gesture: HoldGesture }
  | { type: "pointer"; x: number; y: number } // screen-normalized 0..1, smoothed
  | { type: "pointer-end" };

export const HOLD_MS: Record<HoldGesture, number> = {
  Open_Palm: 1000,
  Victory: 700,
  Closed_Fist: 900,
  Thumb_Up: 700,
  Thumb_Down: 700,
};

const MIN_SCORE = 0.55;
/** A gesture may flicker to another class for this long without breaking a hold or the pointer. */
const GRACE_MS = 220;
/** A new gesture must be seen this long before it becomes the current one. */
const ENTER_MS = 120;
const SWIPE_WINDOW_MS = 420;
const SWIPE_MIN_DX = 0.2; // share of the frame width
const SWIPE_MAX_SLOPE = 0.6; // |dy| / |dx|
const SWIPE_COOLDOWN_MS = 900;
/** Open palm must stay roughly still to count as "hold", otherwise it is a swipe in progress. */
const PALM_STILL_RADIUS = 0.08;
/** Camera area mapped to the whole screen: reaching the screen edge needs no arm stretching. */
const POINTER_BOX = { x0: 0.2, x1: 0.8, y0: 0.15, y1: 0.7 };
const POINTER_SMOOTHING = 0.35; // EMA factor for the new sample

const isHold = (g: CannedGesture): g is HoldGesture => g in HOLD_MS;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type InterpreterSnapshot = {
  gesture: CannedGesture;
  hold: HoldGesture | null;
  holdProgress: number; // 0..1
  pointing: boolean;
};

export class GestureInterpreter {
  private history: { t: number; x: number; y: number }[] = [];
  private cooldownUntil = 0;

  private stable: CannedGesture = "None";
  private stableSeen = 0; // last time the stable gesture was observed
  private candidate: CannedGesture | null = null;
  private candidateSince = 0;
  private holdGesture: HoldGesture | null = null;
  private holdStart = 0;
  private holdOrigin: Point = { x: 0, y: 0 };
  private fired: HoldGesture | null = null; // latch: one action per hold, re-armed when the gesture changes

  private pointer: Point | null = null;
  private pointerSeen = 0;

  snapshot: InterpreterSnapshot = { gesture: "None", hold: null, holdProgress: 0, pointing: false };

  reset(): GestureEvent[] {
    const out: GestureEvent[] = this.pointer ? [{ type: "pointer-end" }] : [];
    this.history = [];
    this.stable = "None";
    this.candidate = null;
    this.holdGesture = null;
    this.fired = null;
    this.pointer = null;
    this.snapshot = { gesture: "None", hold: null, holdProgress: 0, pointing: false };
    return out;
  }

  /** Feed one frame (or null when no hand is visible). Returns the events this frame produced. */
  update(frame: HandFrame | null): GestureEvent[] {
    if (!frame) return this.reset();
    const { t } = frame;
    const events: GestureEvent[] = [];
    const g: CannedGesture = frame.score >= MIN_SCORE ? frame.gesture : "None";

    // Stable gesture with flicker tolerance. A confident class must repeat for ENTER_MS to take over
    // (single "None" frames in between do not reset it); the stable class is dropped only after it
    // has been missing for GRACE_MS.
    if (g === this.stable) {
      this.stableSeen = t;
      this.candidate = null;
    } else if (g !== "None") {
      if (this.candidate !== g) {
        this.candidate = g;
        this.candidateSince = t;
      } else if (t - this.candidateSince >= ENTER_MS) {
        this.stable = g;
        this.stableSeen = t;
        this.candidate = null;
      }
    } else if (t - this.stableSeen > GRACE_MS) {
      this.stable = "None";
      this.stableSeen = t;
    }
    const current = this.stable;

    // --- Swipe: fast horizontal wrist motion. Pointing moves the hand on purpose, so it clears the
    // motion history (otherwise stopping a fast pointer movement would read as a swipe).
    if (current === "Pointing_Up" || g === "Pointing_Up") this.history = [];
    else this.history.push({ t, x: frame.wrist.x, y: frame.wrist.y });
    while (this.history.length && t - this.history[0].t > SWIPE_WINDOW_MS) this.history.shift();
    if (t >= this.cooldownUntil && this.history.length >= 3) {
      const first = this.history[0];
      const dx = frame.wrist.x - first.x;
      const dy = frame.wrist.y - first.y;
      if (Math.abs(dx) >= SWIPE_MIN_DX && Math.abs(dy) <= SWIPE_MAX_SLOPE * Math.abs(dx)) {
        events.push({ type: "swipe", dir: dx < 0 ? "left" : "right" });
        this.cooldownUntil = t + SWIPE_COOLDOWN_MS;
        this.history = [];
        this.holdGesture = null;
      }
    }
    const swiping = t < this.cooldownUntil;

    // --- Holds.
    if (isHold(current) && !swiping) {
      if (this.holdGesture !== current) {
        this.holdGesture = current;
        this.holdStart = t;
        this.holdOrigin = { ...frame.wrist };
      }
      if (current === "Open_Palm") {
        const moved = Math.hypot(frame.wrist.x - this.holdOrigin.x, frame.wrist.y - this.holdOrigin.y);
        if (moved > PALM_STILL_RADIUS) {
          this.holdStart = t;
          this.holdOrigin = { ...frame.wrist };
        }
      }
      if (this.fired !== current && t - this.holdStart >= HOLD_MS[current]) {
        events.push({ type: "hold", gesture: current });
        this.fired = current;
      }
    } else {
      this.holdGesture = null;
    }
    if (this.fired && this.fired !== current) this.fired = null;

    // --- Air pointer from the index fingertip.
    // Starts once pointing is stable (no cursor on one-frame blips), then follows every pointing frame
    // and survives GRACE_MS of misclassified frames.
    if (g === "Pointing_Up" && (this.pointer || current === "Pointing_Up")) {
      this.pointerSeen = t;
      const target = {
        x: clamp01((frame.indexTip.x - POINTER_BOX.x0) / (POINTER_BOX.x1 - POINTER_BOX.x0)),
        y: clamp01((frame.indexTip.y - POINTER_BOX.y0) / (POINTER_BOX.y1 - POINTER_BOX.y0)),
      };
      this.pointer = this.pointer
        ? {
            x: this.pointer.x + (target.x - this.pointer.x) * POINTER_SMOOTHING,
            y: this.pointer.y + (target.y - this.pointer.y) * POINTER_SMOOTHING,
          }
        : target;
      events.push({ type: "pointer", ...this.pointer });
    } else if (this.pointer && t - this.pointerSeen > GRACE_MS) {
      this.pointer = null;
      events.push({ type: "pointer-end" });
    }

    const holdProgress =
      this.holdGesture && this.fired !== this.holdGesture
        ? Math.min(1, (t - this.holdStart) / HOLD_MS[this.holdGesture])
        : 0;
    this.snapshot = { gesture: current, hold: this.holdGesture, holdProgress, pointing: this.pointer !== null };
    return events;
  }
}
