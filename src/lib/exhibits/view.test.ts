import { describe, expect, it } from "vitest";
import type { Exhibit } from "@/lib/exhibits/types";
import { displayName, eraFor, textFor, tourUrl } from "@/lib/exhibits/view";
import { createTestDb, newExhibit } from "@/test/helpers";
import { createExhibit, getExhibit } from "@/lib/exhibits/repository";

function exhibit(overrides: Parameters<typeof newExhibit>[0] = {}): Exhibit {
  const db = createTestDb();
  createExhibit(db, newExhibit(overrides));
  return getExhibit(db, "yasawi")!;
}

describe("textFor", () => {
  it("returns the visitor's language when present", () => {
    expect(textFor(exhibit(), "kk")).toMatchObject({ text: { lang: "kk" }, isFallback: false });
  });

  it("falls back and says so: en → ru first", () => {
    expect(textFor(exhibit(), "en")).toMatchObject({ text: { lang: "ru" }, isFallback: true });
  });

  it("uses any available language as the last resort", () => {
    const onlyEn = exhibit({ texts: [{ lang: "en", name: "Yasawi", description: "Built in the 14th century.", origin: "museum", verified: true }] });
    expect(textFor(onlyEn, "kk")).toMatchObject({ text: { lang: "en" }, isFallback: true });
  });
});

describe("eraFor / displayName / tourUrl", () => {
  it("picks the era in the visitor's language or the first available", () => {
    expect(eraFor(exhibit(), "kk")).toBe("XIV ғ.");
    expect(eraFor(exhibit(), "en")).toBe("XIV в.");
    expect(eraFor(exhibit({ era: null }), "ru")).toBeNull();
  });

  it("names the exhibit kk-first by default, or in a given order", () => {
    expect(displayName(exhibit())).toBe("Қожа Ахмет Ясауи кесенесі");
    expect(displayName(exhibit(), ["ru", "kk"])).toBe("Мавзолей Ходжи Ахмеда Ясави");
  });

  it("links to the tour only when a scene is set", () => {
    expect(tourUrl("Мавзолей Ахмеда Ясави")).toMatch(/^https:\/\/vrmir3d\.com\//);
    expect(tourUrl(null)).toBeNull();
  });
});
