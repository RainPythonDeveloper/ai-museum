import { describe, expect, it } from "vitest";
import { DWELL_MS, DwellTimer } from "@/lib/gestures/dwell";

describe("DwellTimer", () => {
  it("fills over 1.5 s and fires once", () => {
    const d = new DwellTimer<string>();
    expect(DWELL_MS).toBe(1500);
    expect(d.update("next", 0)).toEqual({ progress: 0, fire: null, changed: true });
    expect(d.update("next", 750).progress).toBeCloseTo(0.5);
    expect(d.update("next", 1500).fire).toBe("next");
    expect(d.update("next", 2000)).toEqual({ progress: 0, fire: null, changed: false });
    expect(d.update("next", 5000).fire).toBeNull();
  });

  it("restarts when the cursor moves to another target", () => {
    const d = new DwellTimer<string>();
    d.update("a", 0);
    d.update("a", 1400);
    const moved = d.update("b", 1450);
    expect(moved.changed).toBe(true);
    expect(moved.progress).toBe(0);
    expect(d.update("b", 2900).fire).toBeNull();
    expect(d.update("b", 2950).fire).toBe("b");
  });

  it("no target means no progress, and leaving re-arms the same target", () => {
    const d = new DwellTimer<string>(100);
    expect(d.update(null, 0).progress).toBe(0);
    d.update("a", 0);
    expect(d.update("a", 100).fire).toBe("a");
    d.update(null, 150);
    d.update("a", 200);
    expect(d.update("a", 300).fire).toBe("a");
  });

  it("reset returns the hovered target", () => {
    const d = new DwellTimer<string>();
    d.update("a", 0);
    expect(d.reset()).toBe("a");
    expect(d.reset()).toBeNull();
  });
});
