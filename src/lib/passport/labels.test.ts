import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/locales";
import { PASSPORT_LABELS, formatDay, pl } from "@/lib/passport/labels";

describe("passport labels", () => {
  it("has a non-empty kk, ru and en string for every key", () => {
    for (const [key, entry] of Object.entries(PASSPORT_LABELS)) {
      for (const lang of LANGS) expect(entry[lang].trim(), `${key}.${lang}`).not.toBe("");
    }
  });

  it("uses the same placeholders in every language", () => {
    for (const [key, entry] of Object.entries(PASSPORT_LABELS)) {
      const holes = LANGS.map((l) => (entry[l].match(/\{\w+\}/g) ?? []).sort().join());
      expect(new Set(holes).size, key).toBe(1);
    }
  });

  it("never mentions the shanyrak", () => {
    expect(JSON.stringify(PASSPORT_LABELS).toLowerCase()).not.toMatch(/шаңырақ|шанырак|shanyrak/);
  });

  it("fills placeholders and leaves unknown ones visible", () => {
    expect(pl("toastCount", "kk", { n: 2, total: 5 })).toBe("Мөр 2 / 5");
    expect(pl("toastCount", "ru", { n: 2, total: 5 })).toBe("Печать 2 из 5");
    expect(pl("slotEmpty", "en", { name: "Khalwa" })).toBe("Khalwa: not sealed yet");
    expect(pl("toastCount", "en", { n: 1 })).toBe("Seal 1 of {total}");
  });
});

describe("formatDay", () => {
  const iso = "2026-12-02T10:30:00Z";

  it("spells the Kazakh month out instead of trusting browser locale data", () => {
    expect(formatDay(iso, "kk", "UTC")).toBe("2026 жылғы 2 желтоқсан");
    expect(formatDay("2027-01-15T00:00:00Z", "kk", "UTC")).toBe("2027 жылғы 15 қаңтар");
  });

  it("uses the visitor's time zone for the day", () => {
    expect(formatDay("2026-12-02T22:30:00Z", "kk", "Asia/Almaty")).toBe("2026 жылғы 3 желтоқсан");
  });

  it("formats Russian and English with Intl", () => {
    expect(formatDay(iso, "ru", "UTC")).toMatch(/^2 декабря 2026/);
    expect(formatDay(iso, "en", "UTC")).toBe("2 December 2026");
  });
});
