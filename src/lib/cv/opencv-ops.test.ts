/**
 * Runs the real OpenCV.js (WASM) on synthetic images, so the pipeline the browser runs is tested
 * end to end: quality measurement, card detection + perspective warp, and the hash thumbnail.
 */
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { findCardQuad, hashThumbnail, measureQuality, scanDocument, type OpenCV, type RgbaImage } from "@/lib/cv/opencv-ops";
import { assessQuality } from "@/lib/cv/quality";
import { dHash, hammingDistance } from "@/lib/cv/phash";
import type { Point } from "@/lib/cv/quad";

let cv: OpenCV;

beforeAll(async () => {
  // The package's CommonJS export is a Promise; `import()` would wrap it in a namespace object.
  const loaded = createRequire(import.meta.url)("@techstark/opencv-js") as OpenCV | Promise<OpenCV>;
  cv = await loaded;
}, 60_000);

function image(width: number, height: number, pixel: (x: number, y: number) => number): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = pixel(x, y);
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

function inside(poly: Point[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** A light card photographed at an angle on a dark table, with stripes standing in for text. */
const CARD: Point[] = [
  { x: 140, y: 90 },
  { x: 690, y: 130 },
  { x: 650, y: 540 },
  { x: 100, y: 500 },
];
const cardPhoto = () =>
  image(800, 600, (x, y) => (inside(CARD, x, y) ? (y % 24 < 4 && x % 60 < 45 ? 40 : 225) : 35));

describe("measureQuality", () => {
  it("scores a crisp checkerboard as sharp and a flat grey frame as blurred", () => {
    const crisp = measureQuality(cv, image(400, 300, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 200 : 60));
    const flat = measureQuality(cv, image(400, 300, () => 128));
    expect(assessQuality(crisp.sharpness, crisp.histogram).issues.map((i) => i.kind)).not.toContain("blur");
    expect(assessQuality(flat.sharpness, flat.histogram).issues.map((i) => i.kind)).toContain("blur");
  });

  it("builds a histogram that counts every analysed pixel", () => {
    const { histogram } = measureQuality(cv, image(200, 100, (x) => (x < 100 ? 10 : 250)));
    expect(histogram.reduce((s, n) => s + n, 0)).toBe(200 * 100);
    expect(histogram[10]).toBe(100 * 100);
  });
});

describe("findCardQuad / scanDocument", () => {
  it("finds the card corners in a skewed photo", () => {
    const quad = findCardQuad(cv, cardPhoto());
    expect(quad).not.toBeNull();
    quad!.forEach((corner, i) => {
      expect(Math.abs(corner.x - CARD[i].x)).toBeLessThan(12);
      expect(Math.abs(corner.y - CARD[i].y)).toBeLessThan(12);
    });
  });

  it("flattens the card and binarizes it to black and white", () => {
    const scan = scanDocument(cv, cardPhoto());
    expect(scan.quad).not.toBeNull();
    expect(scan.warped.width).toBeGreaterThan(500);
    expect(scan.warped.height).toBeGreaterThan(380);
    const values = new Set<number>();
    for (let i = 0; i < scan.cleaned.data.length; i += 4) values.add(scan.cleaned.data[i]);
    expect([...values].sort((a, b) => a - b)).toEqual([0, 255]);
  });

  it("falls back to the whole frame when there is no card outline", () => {
    const scan = scanDocument(cv, image(300, 200, () => 128));
    expect(scan.quad).toBeNull();
    expect(scan.warped).toMatchObject({ width: 300, height: 200 });
  });
});

describe("hashThumbnail", () => {
  it("gives near-identical hashes for the same scene at different sizes and brightness", () => {
    const scene = (scale: number, lift: number) =>
      image(180 * scale, 160 * scale, (x, y) => Math.min(255, ((x / scale) * 1.3 + (y / scale) * 0.4 + ((x / scale) > 90 ? 60 : 0)) + lift));
    const a = dHash(hashThumbnail(cv, scene(1, 0)));
    const b = dHash(hashThumbnail(cv, scene(2, 20)));
    const other = dHash(hashThumbnail(cv, image(180, 160, (x, y) => 255 - ((x * 1.1 + y * 0.9) % 256))));
    expect(hammingDistance(a, b)).toBeLessThanOrEqual(4);
    expect(hammingDistance(a, other)).toBeGreaterThan(20);
  });
});
