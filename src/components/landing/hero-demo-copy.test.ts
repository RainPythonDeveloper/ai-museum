import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { verifyClaims } from "@/lib/guide/verify-claims";
import { LANGS } from "@/lib/i18n/locales";
import { HERO_DEMO_COPY } from "./hero-demo-copy";

type ExhibitJson = { era: Record<string, string>; texts: Record<string, { name: string; description: string }> };
const exhibit = JSON.parse(
  readFileSync(join(process.cwd(), "data/exhibits/yasawi-mausoleum/exhibit.json"), "utf8"),
) as ExhibitJson;

describe("landing hero demo copy", () => {
  it.each(LANGS)("%s: the guide's answer is a verbatim quote from the exhibit text", (lang) => {
    const { answer } = HERO_DEMO_COPY[lang];
    const { supported, rejected } = verifyClaims([{ text: answer, quote: answer }], exhibit.texts[lang].description);
    expect(rejected).toEqual([]);
    expect(supported).toHaveLength(1);
  });

  it.each(LANGS)("%s: title and era match the exhibit", (lang) => {
    expect(HERO_DEMO_COPY[lang].title).toBe(exhibit.texts[lang].name);
    expect(HERO_DEMO_COPY[lang].era).toBe(exhibit.era[lang]);
  });

  it("a paraphrase is rejected (the check is not vacuous)", () => {
    const paraphrase = "1397 жылы Ақсақ Темір жаңа кесене салу жайлы бұйрық береді.";
    const { rejected } = verifyClaims([{ text: paraphrase, quote: paraphrase }], exhibit.texts.kk.description);
    expect(rejected[0]?.reason).toBe("quote_not_in_source");
  });
});
