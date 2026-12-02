import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeForMatch } from "@/lib/guide/verify-claims";
import { LANGS } from "@/lib/i18n/locales";
import { findQuote, splitParagraphs } from "@/lib/ui/source-anchor";
import { FACT_MAX_CHARS, FACT_MIN_CHARS, isShowable, pickStoryFacts, sentencesOf, splitSentences } from "./pick-story-facts";

const DATA = path.resolve(import.meta.dirname, "../../../data/exhibits");
const exhibits = readdirSync(DATA)
  .filter((d) => statSync(path.join(DATA, d)).isDirectory())
  .map((d) => JSON.parse(readFileSync(path.join(DATA, d, "exhibit.json"), "utf8")) as {
    id: string;
    texts: Partial<Record<string, { description: string }>>;
  });

const cases = exhibits.flatMap((ex) =>
  LANGS.filter((lang) => ex.texts[lang]).map((lang) => ({ id: ex.id, lang, description: ex.texts[lang]!.description })),
);

describe("pickStoryFacts on the real museum texts", () => {
  it("covers every exhibit and language that has a text", () => {
    expect(exhibits.length).toBeGreaterThanOrEqual(5);
    expect(cases.length).toBeGreaterThanOrEqual(10);
  });

  it.each(cases)("$id/$lang: ≥3 verbatim, distinct, ordered facts", ({ description }) => {
    const facts = pickStoryFacts(description);
    expect(facts.length).toBeGreaterThanOrEqual(3);
    expect(facts.length).toBeLessThanOrEqual(4);

    const paragraphs = splitParagraphs(description);
    const positions = facts.map((fact) => {
      expect(fact.length).toBeGreaterThanOrEqual(FACT_MIN_CHARS);
      expect(fact.length).toBeLessThanOrEqual(FACT_MAX_CHARS);
      // Verbatim: an exact substring of the text, and found by the card's highlighter.
      expect(description.includes(fact)).toBe(true);
      expect(findQuote(paragraphs, fact)).not.toBeNull();
      return description.indexOf(fact);
    });
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(new Set(facts.map(normalizeForMatch)).size).toBe(facts.length);
  });

  it.each(cases)("$id/$lang: every fact is a whole sentence of the text", ({ description }) => {
    const sentences = new Set(sentencesOf(description).map((s) => s.text));
    for (const fact of pickStoryFacts(description)) expect(sentences.has(fact)).toBe(true);
  });

  it.each(cases)("$id/$lang: facts are spread over the text, not bunched at the start", ({ description }) => {
    const facts = pickStoryFacts(description);
    const last = description.indexOf(facts[facts.length - 1]);
    expect(last).toBeGreaterThan(description.length / 3);
  });

  it("is deterministic", () => {
    for (const { description } of cases) expect(pickStoryFacts(description)).toEqual(pickStoryFacts(description));
  });
});

describe("pickStoryFacts edge cases", () => {
  it("returns nothing for empty or blank text", () => {
    expect(pickStoryFacts("")).toEqual([]);
    expect(pickStoryFacts("   \n\n  ")).toEqual([]);
  });

  it("returns the single sentence of a one-sentence text", () => {
    const one = "В 1397 году по приказу Тамерлана на месте старого мавзолея началось строительство.";
    expect(pickStoryFacts(one)).toEqual([one]);
  });

  it("never cuts a sentence that is too long; it is skipped instead", () => {
    const long = `В 1397 году ${"очень ".repeat(50)}длинное предложение о мавзолее Ясави.`;
    expect(long.length).toBeGreaterThan(FACT_MAX_CHARS);
    expect(pickStoryFacts(long)).toEqual([]);
    const short = "В 1405 году Тимур умер, и строительство мавзолея остановилось.";
    expect(pickStoryFacts(`${long} ${short}`)).toEqual([short]);
  });

  it("handles Kazakh text and keeps periods inside quotes and dates", () => {
    const kk =
      '1397 жылы Ақсақ Темір Қожа Ахмет Ясауидің ескі мазарының орнына жаңа кесене салу жайлы бұйрық береді. ' +
      'Сонда бір ақсақал аян беріп, "Арыстан атты ұстазы болған. Сондықтан әуелі Арыстанға кесене салыңдар" депті. ' +
      "Археологтардың зерттеуі бойынша монша 1580-1590 жж. Абдулла хан тұсында салынған.";
    const facts = pickStoryFacts(kk);
    expect(facts).toHaveLength(3);
    expect(facts[1]).toBe('Сонда бір ақсақал аян беріп, "Арыстан атты ұстазы болған. Сондықтан әуелі Арыстанға кесене салыңдар" депті.');
    expect(facts[2]).toBe("Археологтардың зерттеуі бойынша монша 1580-1590 жж. Абдулла хан тұсында салынған.");
  });

  it("does not split after initials or abbreviations", () => {
    const p = "Проект разработан на основе воспоминаний О. Дастанова, который видел усыпальницу. Затем т.д. Конец.";
    const parts = splitSentences(p).map(({ start, end }) => p.slice(start, end));
    expect(parts[0]).toBe("Проект разработан на основе воспоминаний О. Дастанова, который видел усыпальницу.");
  });

  it("skips fragments that do not read as a sentence", () => {
    expect(isShowable("Согласно одной из версий, существовало много преданий о семье Ясави:")).toBe(false);
    expect(isShowable("Координаттары: 43˚17.787΄,068˚16.331΄ Теңіз деңгейінен биіктігі 207 м.")).toBe(false);
    expect(isShowable("и далее строители продолжили работу над куполом мавзолея в 1400 году.")).toBe(false);
  });

  it("prefers sentences with dates and names, but falls back to plain ones", () => {
    const text =
      "Здание стоит на холме и видно издалека в ясную погоду. " +
      "В 1979 году здание было преобразовано в музей Әзірет Сұлтан. " +
      "Стены сложены из жжёного кирпича, а купола покрыты плиткой.";
    expect(pickStoryFacts(text, { count: 1 })).toEqual(["В 1979 году здание было преобразовано в музей Әзірет Сұлтан."]);
    expect(pickStoryFacts(text, { count: 3 })).toHaveLength(3);
  });

  it("does not repeat a sentence that occurs twice", () => {
    const s = "В 1405 году Тимур умер, и строительство мавзолея остановилось.";
    expect(pickStoryFacts(`${s}\n\n${s}`)).toEqual([s]);
  });

  it("respects count", () => {
    expect(pickStoryFacts(cases[0].description, { count: 2 })).toHaveLength(2);
    expect(pickStoryFacts(cases[0].description, { count: 0 })).toEqual([]);
  });
});
