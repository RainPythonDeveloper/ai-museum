import { describe, expect, it } from "vitest";
import { parseTextSize, shouldCollapse, splitAtRange } from "@/lib/exhibits/reading";
import { findQuote, splitParagraphs } from "@/lib/ui/source-anchor";

describe("parseTextSize", () => {
  it("accepts the three known sizes", () => {
    expect(parseTextSize("m")).toBe("m");
    expect(parseTextSize("l")).toBe("l");
    expect(parseTextSize("xl")).toBe("xl");
  });

  it("falls back to the default for missing or tampered values", () => {
    expect(parseTextSize(null)).toBe("m");
    expect(parseTextSize("huge")).toBe("m");
    expect(parseTextSize(3)).toBe("m");
  });
});

describe("shouldCollapse", () => {
  it("keeps short texts fully open", () => {
    expect(shouldCollapse(["a".repeat(500)], 650)).toBe(false);
    expect(shouldCollapse(["a".repeat(400), "b".repeat(400)], 650)).toBe(false);
  });

  it("collapses long texts", () => {
    expect(shouldCollapse(["a".repeat(600), "b".repeat(600)], 650)).toBe(true);
  });

  it("handles an empty text", () => expect(shouldCollapse([], 650)).toBe(false));
});

describe("splitAtRange", () => {
  it("splits around a findQuote match (Kazakh text, dash variant)", () => {
    const [p] = splitParagraphs("Қожа Ахмет Ясауи кесенесі — Түркістан қаласында.");
    const loc = findQuote([p], "кесенесі - Түркістан")!;
    expect(splitAtRange(p, loc.start, loc.end)).toEqual({
      before: "Қожа Ахмет Ясауи ",
      match: "кесенесі — Түркістан",
      after: " қаласында.",
    });
  });

  it("clamps out-of-range bounds instead of throwing", () => {
    expect(splitAtRange("abc", -5, 99)).toEqual({ before: "", match: "abc", after: "" });
    expect(splitAtRange("abc", 2, 1)).toEqual({ before: "ab", match: "", after: "c" });
  });
});
