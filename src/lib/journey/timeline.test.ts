import { describe, expect, it } from "vitest";
import { clampEra, ERAS_PER_SCREEN, scrubPosition, settleEra, yearLabel } from "@/lib/journey/timeline";

describe("scrubPosition", () => {
  it("moves later in time when the hand drags the timeline to the left", () => {
    expect(scrubPosition(1, -1 / ERAS_PER_SCREEN, 5)).toBeCloseTo(2);
    expect(scrubPosition(1, 1 / ERAS_PER_SCREEN, 5)).toBeCloseTo(0);
  });

  it("resists past both ends but never jumps", () => {
    const pastStart = scrubPosition(0, 2, 5);
    expect(pastStart).toBeLessThan(0);
    expect(pastStart).toBeGreaterThan(-0.35);
    const pastEnd = scrubPosition(4, -2, 5);
    expect(pastEnd).toBeGreaterThan(4);
    expect(pastEnd).toBeLessThan(4.35);
  });
});

describe("settleEra", () => {
  it("a slow drag of one era lands on the neighbour, a tiny one snaps back", () => {
    expect(settleEra(1, -1 / ERAS_PER_SCREEN, 0, 5)).toBe(2);
    expect(settleEra(1, -0.05, 0, 5)).toBe(1);
  });

  it("a throw carries further but stays inside the timeline", () => {
    expect(settleEra(0, -0.1, -3, 5)).toBe(2);
    expect(settleEra(3, -0.4, -20, 5)).toBe(4);
    expect(settleEra(1, 0.5, 20, 5)).toBe(0);
  });
});

describe("clampEra / yearLabel", () => {
  it("rounds and clamps", () => {
    expect(clampEra(2.6, 3)).toBe(2);
    expect(clampEra(-1, 3)).toBe(0);
    expect(clampEra(0, 0)).toBe(0);
  });

  it("labels approximate and BCE years in each language", () => {
    expect(yearLabel(1872, false, "en")).toBe("1872");
    expect(yearLabel(1910, true, "en")).toBe("c. 1910");
    expect(yearLabel(1910, true, "ru")).toBe("ок. 1910");
    expect(yearLabel(-500, false, "ru")).toBe("500 до н. э.");
    expect(yearLabel(1910, true, "kk")).toBe("шамамен 1910");
  });
});
