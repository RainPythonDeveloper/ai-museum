/**
 * Photo quality gate for the digitization wizard (brief 3.1). OpenCV.js measures the frame in the
 * browser (variance of the Laplacian, 256-bin grey histogram); these pure functions turn the numbers
 * into a verdict with a message the curator understands. The curator may still override it.
 */

export interface QualityThresholds {
  /** Variance of the Laplacian on a frame scaled to ANALYSIS_MAX_SIDE. Below it the photo is blurred. */
  minSharpness: number;
  /** Mean grey level (0–255). Below: too dark; above maxMean: overexposed. Calibrated on the demo photos: a dim underground room (mean ~52) still passes. */
  minMean: number;
  maxMean: number;
  /** Share of pixels at the extremes of the histogram (crushed blacks / blown highlights). */
  maxDarkClip: number;
  maxBrightClip: number;
}

/** Frames are scaled so the longest side is this many pixels before measuring: thresholds depend on size. */
export const ANALYSIS_MAX_SIDE = 1024;

export const DEFAULT_THRESHOLDS: QualityThresholds = {
  minSharpness: 60,
  minMean: 40,
  maxMean: 215,
  maxDarkClip: 0.35,
  maxBrightClip: 0.25,
};

/** Grey levels at or below / at or above these count as clipped. */
const DARK_LEVEL = 15;
const BRIGHT_LEVEL = 245;

export interface HistogramStats {
  total: number;
  mean: number;
  darkClip: number;
  brightClip: number;
}

export function histogramStats(hist: ArrayLike<number>): HistogramStats {
  if (hist.length !== 256) throw new Error(`Expected a 256-bin histogram, got ${hist.length} bins`);
  let total = 0;
  let sum = 0;
  let dark = 0;
  let bright = 0;
  for (let level = 0; level < 256; level++) {
    const count = hist[level];
    total += count;
    sum += level * count;
    if (level <= DARK_LEVEL) dark += count;
    if (level >= BRIGHT_LEVEL) bright += count;
  }
  if (total === 0) return { total: 0, mean: 0, darkClip: 0, brightClip: 0 };
  return { total, mean: sum / total, darkClip: dark / total, brightClip: bright / total };
}

export type QualityIssueKind = "blur" | "dark" | "overexposed";

export interface QualityIssue {
  kind: QualityIssueKind;
  /** Short Russian verdict for the curator, with the measured value. */
  message: string;
}

export interface QualityReport {
  ok: boolean;
  sharpness: number;
  stats: HistogramStats;
  issues: QualityIssue[];
}

const pct = (share: number) => `${Math.round(share * 100)}%`;

export function assessQuality(
  sharpness: number,
  hist: ArrayLike<number>,
  thresholds: QualityThresholds = DEFAULT_THRESHOLDS,
): QualityReport {
  const stats = histogramStats(hist);
  const issues: QualityIssue[] = [];
  if (!(sharpness >= thresholds.minSharpness)) {
    issues.push({
      kind: "blur",
      message: `Размыто: резкость ${Math.round(sharpness)} при норме от ${thresholds.minSharpness}. Держите телефон неподвижно и коснитесь экрана для фокуса.`,
    });
  }
  if (stats.mean < thresholds.minMean || stats.darkClip > thresholds.maxDarkClip) {
    issues.push({
      kind: "dark",
      message: `Темно: средняя яркость ${Math.round(stats.mean)} из 255 (норма от ${thresholds.minMean}), чёрных пикселей ${pct(stats.darkClip)}. Добавьте света.`,
    });
  }
  if (stats.mean > thresholds.maxMean || stats.brightClip > thresholds.maxBrightClip) {
    issues.push({
      kind: "overexposed",
      message: `Пересвет: средняя яркость ${Math.round(stats.mean)} из 255 (норма до ${thresholds.maxMean}), белых пикселей ${pct(stats.brightClip)}. Уберите блик или вспышку.`,
    });
  }
  return { ok: issues.length === 0, sharpness, stats, issues };
}

/** Scale factor that fits an image into ANALYSIS_MAX_SIDE (never upscales). */
export function analysisScale(width: number, height: number, maxSide = ANALYSIS_MAX_SIDE): number {
  const side = Math.max(width, height);
  return side > maxSide ? maxSide / side : 1;
}
