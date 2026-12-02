import { describe, expect, it } from "vitest";
import { analysisScale, assessQuality, DEFAULT_THRESHOLDS, histogramStats } from "@/lib/cv/quality";

/** Histogram with `count` pixels at each given grey level. */
function hist(levels: Record<number, number>): number[] {
  const h = new Array<number>(256).fill(0);
  for (const [level, count] of Object.entries(levels)) h[Number(level)] = count;
  return h;
}

describe("histogramStats", () => {
  it("computes mean and clipped shares", () => {
    const stats = histogramStats(hist({ 0: 25, 128: 50, 255: 25 }));
    expect(stats.total).toBe(100);
    expect(stats.mean).toBeCloseTo(127.75);
    expect(stats.darkClip).toBeCloseTo(0.25);
    expect(stats.brightClip).toBeCloseTo(0.25);
  });

  it("returns zeros for an empty histogram instead of NaN", () => {
    expect(histogramStats(hist({}))).toEqual({ total: 0, mean: 0, darkClip: 0, brightClip: 0 });
  });

  it("rejects a histogram that is not 256 bins", () => {
    expect(() => histogramStats([1, 2, 3])).toThrow(/256-bin/);
  });
});

describe("assessQuality", () => {
  const wellExposed = hist({ 60: 30, 128: 40, 200: 30 });

  it("passes a sharp, well exposed frame", () => {
    const report = assessQuality(250, wellExposed);
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
  });

  it("flags blur with the measured value and the threshold", () => {
    const report = assessQuality(12.4, wellExposed);
    expect(report.ok).toBe(false);
    expect(report.issues.map((i) => i.kind)).toEqual(["blur"]);
    expect(report.issues[0].message).toContain("Размыто");
    expect(report.issues[0].message).toContain("12");
    expect(report.issues[0].message).toContain(String(DEFAULT_THRESHOLDS.minSharpness));
  });

  it("treats NaN sharpness (failed measurement) as blurred, not as passing", () => {
    expect(assessQuality(Number.NaN, wellExposed).ok).toBe(false);
  });

  it("flags a dark frame", () => {
    const report = assessQuality(300, hist({ 5: 60, 40: 40 }));
    expect(report.issues.map((i) => i.kind)).toEqual(["dark"]);
    expect(report.issues[0].message).toMatch(/Темно: средняя яркость \d+ из 255/);
  });

  it("flags an overexposed frame by blown highlights even when the mean is fine", () => {
    const report = assessQuality(300, hist({ 90: 60, 255: 40 }));
    expect(report.stats.mean).toBeLessThan(DEFAULT_THRESHOLDS.maxMean);
    expect(report.issues.map((i) => i.kind)).toEqual(["overexposed"]);
    expect(report.issues[0].message).toContain("40%");
  });

  it("reports several problems at once", () => {
    const report = assessQuality(5, hist({ 250: 100 }));
    expect(report.issues.map((i) => i.kind)).toEqual(["blur", "overexposed"]);
  });
});

describe("analysisScale", () => {
  it("shrinks large photos to the analysis size and never upscales", () => {
    expect(analysisScale(4032, 3024)).toBeCloseTo(1024 / 4032);
    expect(analysisScale(800, 600)).toBe(1);
  });
});
