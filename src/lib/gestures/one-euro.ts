/**
 * One Euro filter (Casiez et al., CHI 2012): an adaptive low-pass filter for noisy pointer input.
 * At rest the cutoff is low, so hand-tracking jitter disappears; when the hand moves fast the cutoff
 * rises, so the cursor follows without the lag a plain moving average would add.
 */

const alpha = (cutoffHz: number, dtSec: number) => {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
};

export type OneEuroOptions = {
  /** Cutoff at rest, Hz. Lower = steadier but laggier when moving slowly. */
  minCutoff: number;
  /** How fast the cutoff grows with speed. Units match the signal (here: screen fraction per second). */
  beta: number;
  /** Cutoff for the speed estimate, Hz. */
  dCutoff: number;
};

/** Tuned for a cursor in normalized screen units (0..1) fed at ~30 fps by MediaPipe. */
export const POINTER_FILTER: OneEuroOptions = { minCutoff: 1.1, beta: 6, dCutoff: 1 };

export class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  constructor(private readonly options: OneEuroOptions = POINTER_FILTER) {}

  /** `t` in ms, strictly increasing. Returns the filtered value. */
  filter(value: number, t: number): number {
    if (this.x === null) {
      this.x = value;
      this.t = t;
      return value;
    }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.options.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.options.minCutoff + this.options.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }

  reset() {
    this.x = null;
    this.dx = 0;
  }
}

/** The same filter on x and y. */
export class OneEuroFilter2D {
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;

  constructor(options: OneEuroOptions = POINTER_FILTER) {
    this.fx = new OneEuroFilter(options);
    this.fy = new OneEuroFilter(options);
  }

  filter(p: { x: number; y: number }, t: number) {
    return { x: this.fx.filter(p.x, t), y: this.fy.filter(p.y, t) };
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }
}
