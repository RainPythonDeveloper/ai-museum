import { describe, expect, it } from "vitest";
import { dHash, DUPLICATE_MAX_DISTANCE, findDuplicates, hammingDistance } from "@/lib/cv/phash";

/** 9×8 thumbnail from a function of (x, y). */
const thumb = (f: (x: number, y: number) => number) =>
  Array.from({ length: 72 }, (_, i) => f(i % 9, Math.floor(i / 9)));

describe("dHash", () => {
  it("sets every bit for a gradient that darkens to the right", () => {
    expect(dHash(thumb((x) => 255 - x * 20))).toBe("ffffffffffffffff");
  });

  it("clears every bit for a gradient that brightens to the right (and for a flat image)", () => {
    expect(dHash(thumb((x) => x * 20))).toBe("0000000000000000");
    expect(dHash(thumb(() => 128))).toBe("0000000000000000");
  });

  it("is stable under a global brightness change (same object, different lighting)", () => {
    const base = thumb((x, y) => (x * 37 + y * 91) % 200);
    const brighter = base.map((v) => v + 40);
    expect(dHash(brighter)).toBe(dHash(base));
  });

  it("rejects a thumbnail of the wrong size", () => {
    expect(() => dHash(new Array(64).fill(0))).toThrow(/9×8/);
  });
});

describe("hammingDistance", () => {
  it("counts differing bits", () => {
    expect(hammingDistance("0000000000000000", "0000000000000000")).toBe(0);
    expect(hammingDistance("0000000000000000", "ffffffffffffffff")).toBe(64);
    expect(hammingDistance("000000000000000f", "0000000000000001")).toBe(3);
  });

  it("rejects malformed hashes", () => {
    expect(() => hammingDistance("xyz", "0000000000000000")).toThrow(/16 lowercase hex/);
  });
});

describe("findDuplicates", () => {
  const existing = [
    { id: "far", name: "Далёкий", hash: "ffffffff00000000" },
    { id: "near", name: "Почти такой же", hash: "0000000000000003" },
    { id: "same", name: "Тот же", hash: "0000000000000000" },
  ];

  it("returns close matches, closest first", () => {
    expect(findDuplicates("0000000000000000", existing).map((m) => [m.id, m.distance])).toEqual([
      ["same", 0],
      ["near", 2],
    ]);
  });

  it("uses an inclusive threshold", () => {
    const edge = [{ id: "edge", name: "x", hash: "00000000000003ff" }];
    expect(hammingDistance("0000000000000000", edge[0].hash)).toBe(DUPLICATE_MAX_DISTANCE);
    expect(findDuplicates("0000000000000000", edge)).toHaveLength(1);
    expect(findDuplicates("0000000000000000", edge, DUPLICATE_MAX_DISTANCE - 1)).toHaveLength(0);
  });
});
