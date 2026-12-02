import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/locales";
import { cropToCss, cropToUv, getLivePortrait, LIVE_PORTRAITS, portraitAspect } from "@/lib/live/portraits";

const publicFile = (src: string) => path.join(process.cwd(), "public", src);

/** Width and height from a PNG header (bytes 16–23). */
function pngSize(file: string) {
  const buf = readFileSync(file);
  expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Width and height from a lossy WebP header (VP8 frame). */
function webpSize(file: string) {
  const buf = readFileSync(file);
  expect(buf.subarray(8, 12).toString("ascii")).toBe("WEBP");
  expect(buf.subarray(12, 16).toString("ascii")).toBe("VP8 ");
  return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
}

describe("live portraits data", () => {
  it("finds Abylai Khan and returns null for unknown ids", () => {
    expect(getLivePortrait("abylai-khan")?.name.kk).toBe("Абылай хан");
    expect(getLivePortrait("nobody")).toBeNull();
    expect(getLivePortrait("../abylai-khan")).toBeNull();
  });

  it("has a name and credits in every language and unique ids", () => {
    expect(new Set(LIVE_PORTRAITS.map((p) => p.id)).size).toBe(LIVE_PORTRAITS.length);
    for (const p of LIVE_PORTRAITS) {
      for (const lang of LANGS) {
        expect(p.name[lang].trim()).not.toBe("");
        expect(p.painting.credit[lang].trim()).not.toBe("");
        expect(p.reconstruction.credit[lang].trim()).not.toBe("");
        if (p.era) expect(p.era[lang].trim()).not.toBe("");
      }
    }
  });

  it("omits the era: no museum text states Abylai Khan's life dates", () => {
    expect(getLivePortrait("abylai-khan")?.era).toBeNull();
  });

  it("ships its committed assets with the sizes the data declares", () => {
    for (const p of LIVE_PORTRAITS) {
      expect(pngSize(publicFile(p.painting.src))).toEqual({ width: p.painting.width, height: p.painting.height });
      expect(webpSize(publicFile(p.reconstruction.src))).toEqual({ width: p.reconstruction.width, height: p.reconstruction.height });
      expect(existsSync(publicFile(p.depth.src))).toBe(true);
      const c = p.painting.crop;
      expect(c.x + c.width).toBeLessThanOrEqual(p.painting.width);
      expect(c.y + c.height).toBeLessThanOrEqual(p.painting.height);
      // Layer B must have the crop's shape, or the reveal would not line up.
      expect(p.reconstruction.width / p.reconstruction.height).toBeCloseTo(portraitAspect(p), 2);
    }
  });
});

describe("cropToUv", () => {
  it("is the identity for a full image", () => {
    expect(cropToUv({ x: 0, y: 0, width: 100, height: 50 }, 100, 50)).toEqual({ repeat: [1, 1], offset: [0, 0] });
  });
  it("flips v because WebGL textures start at the bottom", () => {
    const { repeat, offset } = cropToUv({ x: 10, y: 20, width: 80, height: 60 }, 100, 100);
    expect(repeat).toEqual([0.8, 0.6]);
    expect(offset[0]).toBeCloseTo(0.1);
    expect(offset[1]).toBeCloseTo(0.2);
  });
});

describe("cropToCss", () => {
  it("enlarges and shifts the image so only the crop fills the frame", () => {
    expect(cropToCss({ x: 10, y: 20, width: 80, height: 60 }, 100, 100)).toEqual({
      width: "125%",
      height: "166.6667%",
      left: "-12.5%",
      top: "-33.3333%",
    });
  });
});
