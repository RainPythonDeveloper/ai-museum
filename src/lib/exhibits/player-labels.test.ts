import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/locales";
import { PLAYER_LABELS, sentenceOf } from "./player-labels";

describe("PLAYER_LABELS", () => {
  it("has every string, non-empty, in kk, ru and en", () => {
    const keys = Object.keys(PLAYER_LABELS.en).sort();
    for (const lang of LANGS) {
      expect(Object.keys(PLAYER_LABELS[lang]).sort()).toEqual(keys);
      for (const value of Object.values(PLAYER_LABELS[lang])) expect(value.trim()).not.toBe("");
    }
  });
  it("fills the sentence counter", () => {
    expect(sentenceOf(PLAYER_LABELS.en, 3, 18)).toBe("Sentence 3 of 18");
    expect(sentenceOf(PLAYER_LABELS.kk, 3, 18)).toBe("3-сөйлем, барлығы 18");
  });
});
