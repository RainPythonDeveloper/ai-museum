import { describe, expect, it } from "vitest";
import { findQuote, paragraphId, splitParagraphs } from "./source-anchor";

const TEXT = "Первый абзац.\n\nВ 1397 году по приказу «Тамерлана» заложили ханака.\n\n\nҚожа Ахмет Ясауи кесенесі — Түркістан қаласында.";

describe("splitParagraphs", () => {
  it("splits on blank lines and drops empties", () => {
    expect(splitParagraphs(TEXT)).toHaveLength(3);
    expect(splitParagraphs("  \n\n  ")).toEqual([]);
  });
});

describe("paragraphId", () => {
  it("is stable", () => expect(paragraphId(2)).toBe("src-p-2"));
});

describe("findQuote", () => {
  const ps = splitParagraphs(TEXT);

  it("maps a match back to the original characters, ignoring quote marks and case", () => {
    const loc = findQuote(ps, "по приказу тамерлана заложили");
    expect(loc).not.toBeNull();
    expect(loc!.paragraph).toBe(1);
    expect(ps[1].slice(loc!.start, loc!.end)).toBe("по приказу «Тамерлана» заложили");
  });

  it("finds Kazakh text and tolerates dash variants", () => {
    const loc = findQuote(ps, "кесенесі - Түркістан");
    expect(loc?.paragraph).toBe(2);
    expect(ps[2].slice(loc!.start, loc!.end)).toBe("кесенесі — Түркістан");
  });

  it("returns null for a quote that is not in the text", () => {
    expect(findQuote(ps, "построен инопланетянами")).toBeNull();
    expect(findQuote(ps, "   ")).toBeNull();
  });
});
