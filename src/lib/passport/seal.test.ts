import { describe, expect, it } from "vitest";
import { INK_HEX, SEAL_INKS, hashId, inkedSealMarkup, safeDomId, sealDesign, sealSvgDocument } from "@/lib/passport/seal";

const IDS = ["yasawi-mausoleum", "rabia-sultan-begim", "khilvet", "eastern-bath", "gauhar-ana"];

describe("hashId", () => {
  it("is FNV-1a 32-bit", () => {
    expect(hashId("")).toBe(0x811c9dc5);
    expect(hashId("a")).toBe(0xe40c292c);
  });
});

describe("sealDesign", () => {
  it("is deterministic for an id", () => {
    expect(sealDesign("khilvet")).toEqual(sealDesign("khilvet"));
  });

  it("gives every demo exhibit a different seal", () => {
    const markups = new Set(IDS.map((id) => JSON.stringify(sealDesign(id).paths)));
    expect(markups.size).toBe(IDS.length);
  });

  it("spreads the demo seals over more than one ink", () => {
    expect(new Set(IDS.map((id) => sealDesign(id).ink)).size).toBeGreaterThan(1);
  });

  it("stays inside the valid parameter ranges for many ids", () => {
    for (let i = 0; i < 300; i++) {
      const d = sealDesign(`ex-${i}-${(i * 7919).toString(36)}`);
      expect(SEAL_INKS).toContain(d.ink);
      expect([8, 12]).toContain(d.points);
      expect(Math.abs(d.rotation)).toBeLessThanOrEqual(7);
      expect(d.noiseSeed).toBeGreaterThanOrEqual(1);
      expect(d.paths.length).toBeGreaterThan(d.outline.length);
      for (const p of [...d.paths, ...d.outline]) expect(p.d).toMatch(/^M[-\d.\s MLQCZa-z]+$/);
    }
  });

  it("handles Kazakh and empty input without throwing", () => {
    expect(sealDesign("").paths.length).toBeGreaterThan(0);
    expect(sealDesign("қожа-ахмет").paths.length).toBeGreaterThan(0);
  });
});

describe("markup", () => {
  it("draws the seal in its ink through its own filter", () => {
    const d = sealDesign("khilvet");
    const svg = inkedSealMarkup(d, "seal-khilvet");
    expect(svg).toContain('<filter id="seal-khilvet"');
    expect(svg).toContain('filter="url(#seal-khilvet)"');
    expect(svg).toContain(INK_HEX[d.ink]);
    expect(svg).toContain(`seed="${d.noiseSeed}"`);
  });

  it("strips characters that could break out of the markup from the filter id", () => {
    expect(safeDomId('«r1»:"><script>')).toBe("r1script");
    expect(inkedSealMarkup(sealDesign("khilvet"), '"><x')).toContain('<filter id="x"');
  });

  it("builds a standalone SVG document of the given size", () => {
    const doc = sealSvgDocument(sealDesign("gauhar-ana"), 240);
    expect(doc.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">')).toBe(true);
    expect(doc.endsWith("</svg>")).toBe(true);
  });
});
