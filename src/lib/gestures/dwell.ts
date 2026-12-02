/** How long the air cursor must rest on a button to click it. */
export const DWELL_MS = 1500;

export type DwellUpdate<T> = {
  /** 0..1 for the filling ring; 0 when there is no target or it was just clicked. */
  progress: number;
  /** The target to click on this update, if the dwell completed. */
  fire: T | null;
  /** True when the hovered target changed on this update. */
  changed: boolean;
};

/**
 * Dwell-to-click: resting on the same target for `durationMs` fires it once. Moving to another
 * target restarts the timer; staying after a click does not click again until the cursor leaves.
 */
export class DwellTimer<T> {
  private target: T | null = null;
  private start = 0;
  private fired = false;

  constructor(private readonly durationMs = DWELL_MS) {}

  update(target: T | null, t: number): DwellUpdate<T> {
    const changed = target !== this.target;
    if (changed) {
      this.target = target;
      this.start = t;
      this.fired = false;
    }
    if (target === null || this.fired) return { progress: 0, fire: null, changed };
    const progress = Math.min(1, (t - this.start) / this.durationMs);
    if (progress < 1) return { progress, fire: null, changed };
    this.fired = true;
    return { progress: 0, fire: target, changed };
  }

  /** Forget the current target (pointer gone). Returns the target that was hovered, if any. */
  reset(): T | null {
    const previous = this.target;
    this.target = null;
    this.fired = false;
    return previous;
  }
}
