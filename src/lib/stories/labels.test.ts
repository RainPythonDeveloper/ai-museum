import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/locales";
import { factOf, quoteSourceOf, slideSeconds, STORY_LABELS, storyLabels } from "./labels";

describe("story labels", () => {
  it("has every string in kk, ru and en", () => {
    const keys = Object.keys(STORY_LABELS.en);
    for (const lang of LANGS) {
      expect(Object.keys(STORY_LABELS[lang]).sort()).toEqual([...keys].sort());
      const { from, ...rest } = storyLabels(lang);
      for (const value of [...Object.values(rest), ...Object.values(from)]) expect(value.trim()).not.toBe("");
    }
  });

  it("names the quote source honestly", () => {
    expect(quoteSourceOf("museum")).toBe("museum");
    expect(quoteSourceOf("curator")).toBe("museum");
    expect(quoteSourceOf("wikipedia")).toBe("wikipedia");
    expect(quoteSourceOf("machine_translation")).toBe("original");
    expect(STORY_LABELS.en.from.wikipedia).toBe("From the Wikipedia text");
  });

  it("fills the fact counter", () => {
    expect(factOf(STORY_LABELS.ru, 2, 4)).toBe("Факт 2 из 4");
    expect(factOf(STORY_LABELS.kk, 1, 3)).toBe("Факт 1 / 3");
  });

  it("keeps a slide on screen 6–11 s depending on length", () => {
    expect(slideSeconds("")).toBe(6);
    expect(slideSeconds("x".repeat(140))).toBeCloseTo(7);
    expect(slideSeconds("x".repeat(1000))).toBe(11);
  });
});
