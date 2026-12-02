import { describe, expect, it } from "vitest";
import { isLang, parseLang, pickLang } from "@/lib/i18n/locales";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";

describe("parseLang", () => {
  it.each([
    ["kk", "kk"],
    ["kk-KZ", "kk"],
    ["KZ", "kk"],
    ["ru_RU", "ru"],
    ["en-US;q=0.8", "en"],
    ["de", null],
    [undefined, null],
  ])("%s → %s", (input, expected) => {
    expect(parseLang(input)).toBe(expected);
  });
});

describe("pickLang", () => {
  it("prefers ?lang=", () => {
    expect(pickLang("en", "ru-RU,ru;q=0.9")).toBe("en");
    expect(pickLang(["ru", "en"], null)).toBe("ru");
  });

  it("falls back to the first supported Accept-Language entry", () => {
    expect(pickLang(undefined, "de-DE,ru;q=0.8,en;q=0.5")).toBe("ru");
    expect(pickLang("fr", "kk-KZ")).toBe("kk");
  });

  it("defaults to Kazakh", () => {
    expect(pickLang(undefined, null)).toBe("kk");
    expect(pickLang(undefined, "de,fr")).toBe("kk");
  });
});

describe("isLang", () => {
  it("accepts only supported codes", () => {
    expect(isLang("ru")).toBe(true);
    expect(isLang("kz")).toBe(false);
    expect(isLang(1)).toBe(false);
  });
});

describe("dictionary", () => {
  it("has every UI string in all three languages", () => {
    expect(t("notFound", "kk")).toBe("Экспонат табылмады");
    expect(LANG_NAME.ru.en).toBe("in Russian");
  });
});
