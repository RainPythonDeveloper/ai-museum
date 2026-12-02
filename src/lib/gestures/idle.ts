// Attract-mode timing for the kiosk. Pure: the component feeds it timestamps and input, and reads
// `attract` / `inputAllowed`. Keeps the screen from flapping between the attract loop and the
// normal view on a single noisy hand frame or a twitch of the mouse.

export type IdleConfig = {
  /** No activity for this long → attract mode. */
  idleMs: number;
  /** A hand must be seen continuously this long to count (one false-positive frame is not a visitor). */
  handConfirmMs: number;
  /** Right after attract starts, activity is ignored for this long (the layout change itself can emit events). */
  settleMs: number;
  /** After leaving attract, gestures are not turned into actions for this long (the wave that woke the kiosk is not a swipe). */
  exitGraceMs: number;
};

export const IDLE_CONFIG: IdleConfig = { idleMs: 30_000, handConfirmMs: 150, settleMs: 400, exitGraceMs: 1200 };

/** Someone reading the full story keeps their hands down: allow longer before the attract loop returns. */
export const READING_IDLE_MS = 60_000;

/** Mouse moves smaller than this (px) are sensor jitter, not a visitor. */
export const POINTER_JITTER_PX = 6;

export type IdleState = {
  attract: boolean;
  lastActivity: number;
  enteredAt: number;
  exitedAt: number | null;
  handSince: number | null;
};

/** The kiosk starts in attract mode: the camera is not ready yet and nobody has interacted. */
export function createIdle(now: number, attract = true): IdleState {
  return { attract, lastActivity: now, enteredAt: now, exitedAt: null, handSince: null };
}

function wake(s: IdleState, now: number, cfg: IdleConfig): IdleState {
  if (!s.attract) return s.lastActivity === now ? s : { ...s, lastActivity: now };
  if (now - s.enteredAt < cfg.settleMs) return s;
  return { ...s, attract: false, lastActivity: now, exitedAt: now };
}

/** Key press, click or a deliberate mouse move. */
export function onActivity(s: IdleState, now: number, cfg: IdleConfig = IDLE_CONFIG): IdleState {
  return wake(s, now, cfg);
}

/** One camera frame: `present` = a hand was detected in it. */
export function onHand(s: IdleState, present: boolean, now: number, cfg: IdleConfig = IDLE_CONFIG): IdleState {
  if (!present) return s.handSince === null ? s : { ...s, handSince: null };
  const since = s.handSince ?? now;
  const next = s.handSince === null ? { ...s, handSince: since } : s;
  if (now - since < cfg.handConfirmMs) return next;
  return wake(next, now, cfg);
}

/** Call periodically; enters attract mode once nothing has happened for `idleMs`. */
export function tick(s: IdleState, now: number, idleMs: number = IDLE_CONFIG.idleMs): IdleState {
  if (s.attract || now - s.lastActivity < idleMs) return s;
  return { ...s, attract: true, enteredAt: now, handSince: null };
}

/** Whether gestures may drive the kiosk now (not in attract mode, not in the grace period after it). */
export function inputAllowed(s: IdleState, now: number, cfg: IdleConfig = IDLE_CONFIG): boolean {
  if (s.attract) return false;
  return s.exitedAt === null || now - s.exitedAt >= cfg.exitGraceMs;
}

export function isDeliberateMove(dx: number, dy: number, threshold = POINTER_JITTER_PX): boolean {
  return Math.hypot(dx, dy) >= threshold;
}

/** Index of the attract slide shown `elapsedMs` after the loop started. */
export function attractSlide(elapsedMs: number, count: number, slideMs: number): number {
  if (count <= 0) return 0;
  return Math.floor(Math.max(0, elapsedMs) / slideMs) % count;
}
