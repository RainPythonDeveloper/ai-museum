// Pointer / gyroscope → a small, eased tilt of the 3D portrait.
import type { Point, Rect } from "@/lib/live/brush";

/** Normalised tilt target: x, y in [-1, 1]; (0, 0) = facing the visitor. */
export type Tilt = { x: number; y: number };

export const MAX_TILT_RAD = 0.14;
/** Time for the tilt to cover half the remaining distance: smooth but not laggy. */
export const TILT_HALF_LIFE_MS = 140;
/** Device tilt in degrees that maps to a full tilt. */
export const GYRO_RANGE_DEG = 25;

const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** Pointer anywhere on the stage → target tilt; the stage's centre is (0, 0). */
export function pointerTilt(client: Point, stage: Rect): Tilt {
  if (stage.width <= 0 || stage.height <= 0) return { x: 0, y: 0 };
  return {
    x: clamp1(((client.x - stage.left) / stage.width) * 2 - 1),
    y: clamp1(((client.y - stage.top) / stage.height) * 2 - 1),
  };
}

/**
 * DeviceOrientation angles → target tilt. `beta` is measured from `restBeta`, the way the phone was
 * held when the page opened, so a phone held at 50° does not start fully tilted.
 */
export function gyroTilt(beta: number | null, gamma: number | null, restBeta: number, range = GYRO_RANGE_DEG): Tilt {
  if (beta == null || gamma == null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return { x: 0, y: 0 };
  return { x: clamp1(gamma / range), y: clamp1((beta - restBeta) / range) };
}

/** Frame-rate independent exponential easing of one value toward its target. */
export function easeToward(current: number, target: number, dtMs: number, halfLifeMs = TILT_HALF_LIFE_MS): number {
  if (halfLifeMs <= 0 || dtMs <= 0) return dtMs <= 0 ? current : target;
  const k = 1 - Math.pow(2, -dtMs / halfLifeMs);
  const next = current + (target - current) * k;
  return Math.abs(target - next) < 1e-4 ? target : next;
}

export function easeTilt(current: Tilt, target: Tilt, dtMs: number, halfLifeMs = TILT_HALF_LIFE_MS): Tilt {
  return { x: easeToward(current.x, target.x, dtMs, halfLifeMs), y: easeToward(current.y, target.y, dtMs, halfLifeMs) };
}

/**
 * Tilt → mesh rotation in radians. Moving the pointer right turns the face to the right (positive
 * rotation about Y); moving it down tips the top towards the viewer (positive rotation about X).
 */
export function tiltToRotation(tilt: Tilt, max = MAX_TILT_RAD): { x: number; y: number } {
  return { x: tilt.y * max, y: tilt.x * max };
}
