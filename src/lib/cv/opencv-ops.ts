/**
 * OpenCV.js image operations for the digitization wizard. `cv` is passed in (loaded lazily in the
 * browser by load-opencv.ts, or from the npm package in tests), so this module has no side effects.
 * Every Mat is freed in `finally`: OpenCV.js lives in WASM memory and is not garbage-collected.
 */
import { analysisScale } from "@/lib/cv/quality";
import { isUsableQuad, orderQuad, quadSize, quadToArray, type Point, type Quad } from "@/lib/cv/quad";
import { DHASH_HEIGHT, DHASH_WIDTH } from "@/lib/cv/phash";

export type OpenCV = typeof import("@techstark/opencv-js");
type Mat = InstanceType<OpenCV["Mat"]>;

/** RGBA pixels; browser ImageData satisfies it, tests build it by hand. */
export interface RgbaImage {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

function toMat(cv: OpenCV, image: RgbaImage): Mat {
  const mat = new cv.Mat(image.height, image.width, cv.CV_8UC4);
  mat.data.set(image.data);
  return mat;
}

function toRgba(cv: OpenCV, mat: Mat): RgbaImage {
  const rgba = new cv.Mat();
  try {
    if (mat.channels() === 1) cv.cvtColor(mat, rgba, cv.COLOR_GRAY2RGBA);
    else mat.copyTo(rgba);
    return { width: rgba.cols, height: rgba.rows, data: new Uint8ClampedArray(rgba.data) };
  } finally {
    rgba.delete();
  }
}

/** Grey copy scaled so the longest side is at most `maxSide` (INTER_AREA keeps edges honest). */
function grayScaled(cv: OpenCV, src: Mat, scale: number): Mat {
  const gray = new cv.Mat();
  cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
  if (scale === 1) return gray;
  const small = new cv.Mat();
  cv.resize(gray, small, new cv.Size(Math.round(src.cols * scale), Math.round(src.rows * scale)), 0, 0, cv.INTER_AREA);
  gray.delete();
  return small;
}

export interface QualityMeasurement {
  /** Variance of the Laplacian: high when there are crisp edges. */
  sharpness: number;
  /** 256-bin grey histogram. */
  histogram: number[];
}

export function measureQuality(cv: OpenCV, image: RgbaImage): QualityMeasurement {
  const src = toMat(cv, image);
  const gray = grayScaled(cv, src, analysisScale(image.width, image.height));
  const lap = new cv.Mat();
  const mean = new cv.Mat();
  const std = new cv.Mat();
  try {
    cv.Laplacian(gray, lap, cv.CV_64F);
    cv.meanStdDev(lap, mean, std);
    const sd = std.data64F[0];
    const histogram = new Array<number>(256).fill(0);
    const pixels = gray.data;
    for (let i = 0; i < pixels.length; i++) histogram[pixels[i]]++;
    return { sharpness: sd * sd, histogram };
  } finally {
    for (const m of [src, gray, lap, mean, std]) m.delete();
  }
}

/** Longest side of the flattened card sent to the vision model: enough for small print. */
const CARD_MAX_SIDE = 1800;
/** Card edges are searched on a smaller copy: faster and less distracted by text strokes. */
const DETECT_MAX_SIDE = 900;

export interface DocumentScan {
  /** Corners in source-image pixels, or null when no card outline was found (the whole frame is used). */
  quad: Quad | null;
  /** Perspective-corrected colour crop. */
  warped: RgbaImage;
  /** Grey + adaptive threshold: black text on white, what the vision model reads. */
  cleaned: RgbaImage;
}

/** Finds the largest plausible 4-corner contour, i.e. the card or label, in source pixels. */
export function findCardQuad(cv: OpenCV, image: RgbaImage): Quad | null {
  const scale = analysisScale(image.width, image.height, DETECT_MAX_SIDE);
  const src = toMat(cv, image);
  const gray = grayScaled(cv, src, scale);
  const blurred = new cv.Mat();
  const edges = new cv.Mat();
  const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  try {
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, 50, 150);
    cv.dilate(edges, edges, kernel); // closes small gaps in the card border
    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const candidates: { index: number; area: number }[] = [];
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      candidates.push({ index: i, area: cv.contourArea(c) });
      c.delete();
    }
    candidates.sort((a, b) => b.area - a.area);

    for (const { index } of candidates.slice(0, 8)) {
      const contour = contours.get(index);
      try {
        const perimeter = cv.arcLength(contour, true);
        // A slightly torn or rounded card needs a looser fit, so try two tolerances.
        for (const epsilon of [0.02, 0.04]) {
          const approx = new cv.Mat();
          try {
            cv.approxPolyDP(contour, approx, epsilon * perimeter, true);
            if (approx.rows !== 4) continue;
            const points: Point[] = [];
            for (let k = 0; k < 4; k++) points.push({ x: approx.data32S[k * 2] / scale, y: approx.data32S[k * 2 + 1] / scale });
            const quad = orderQuad(points);
            if (isUsableQuad(quad, image.width, image.height)) return quad;
          } finally {
            approx.delete();
          }
        }
      } finally {
        contour.delete();
      }
    }
    return null;
  } finally {
    for (const m of [src, gray, blurred, edges, kernel, hierarchy]) m.delete();
    contours.delete();
  }
}

export function scanDocument(cv: OpenCV, image: RgbaImage): DocumentScan {
  const quad = findCardQuad(cv, image);
  const src = toMat(cv, image);
  const warped = new cv.Mat();
  const gray = new cv.Mat();
  const cleaned = new cv.Mat();
  try {
    if (quad) {
      const size = quadSize(quad);
      const fit = analysisScale(size.width, size.height, CARD_MAX_SIDE);
      const width = Math.round(size.width * fit);
      const height = Math.round(size.height * fit);
      const from = cv.matFromArray(4, 1, cv.CV_32FC2, quadToArray(quad));
      const to = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]);
      const transform = cv.getPerspectiveTransform(from, to);
      cv.warpPerspective(src, warped, transform, new cv.Size(width, height), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
      for (const m of [from, to, transform]) m.delete();
    } else {
      const fit = analysisScale(image.width, image.height, CARD_MAX_SIDE);
      cv.resize(src, warped, new cv.Size(Math.round(image.width * fit), Math.round(image.height * fit)), 0, 0, cv.INTER_AREA);
    }
    cv.cvtColor(warped, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(3, 3), 0);
    // Block size tracks the card size so it spans a few letters: removes shadows, keeps strokes.
    const block = Math.max(15, Math.round(Math.max(gray.cols, gray.rows) / 50) | 1);
    cv.adaptiveThreshold(gray, cleaned, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, block, 12);
    return { quad, warped: toRgba(cv, warped), cleaned: toRgba(cv, cleaned) };
  } finally {
    for (const m of [src, warped, gray, cleaned]) m.delete();
  }
}

/** 9×8 grey thumbnail for dHash (phash.ts). */
export function hashThumbnail(cv: OpenCV, image: RgbaImage): number[] {
  const src = toMat(cv, image);
  const gray = new cv.Mat();
  const small = new cv.Mat();
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.resize(gray, small, new cv.Size(DHASH_WIDTH, DHASH_HEIGHT), 0, 0, cv.INTER_AREA);
    return Array.from(small.data);
  } finally {
    for (const m of [src, gray, small]) m.delete();
  }
}
