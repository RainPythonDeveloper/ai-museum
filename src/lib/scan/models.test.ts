/** Suggestions, translation and the JSON-answer parser: model answers are stubbed, no network. */
import { describe, expect, it } from "vitest";
import { BadModelOutputError, parseJsonAnswer, type JsonChat } from "@/lib/scan/json-chat";
import { MAX_TAGS, parseSuggestions, suggestFromPhoto } from "@/lib/scan/suggest";
import { parseTranslations, targetLangs, translateText } from "@/lib/scan/translate";

const stub = (answer: unknown): { chat: JsonChat; calls: Parameters<JsonChat>[0][] } => {
  const calls: Parameters<JsonChat>[0][] = [];
  return {
    calls,
    chat: async (request) => {
      calls.push(request);
      return typeof answer === "string" ? answer : JSON.stringify(answer);
    },
  };
};

describe("parseJsonAnswer", () => {
  it("parses plain JSON and JSON wrapped in fences or prose", () => {
    expect(parseJsonAnswer('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonAnswer('```json\n{"a": "ә"}\n```')).toEqual({ a: "ә" });
    expect(parseJsonAnswer('Here you go: {"a": 2}. Done')).toEqual({ a: 2 });
  });

  it("throws BadModelOutputError for non-JSON", () => {
    expect(() => parseJsonAnswer("I cannot read this card")).toThrow(BadModelOutputError);
  });
});

describe("suggestions", () => {
  it("cleans, de-duplicates and caps the tags", () => {
    const s = parseSuggestions(
      JSON.stringify({ objectType: " кувшин ", material: "x".repeat(80), tags: ["медь", "медь", " орнамент ", "", ...Array(10).fill("t").map((t, i) => t + i)] }),
    );
    expect(s.objectType).toBe("кувшин");
    expect(s.material).toBeNull(); // too long to be a keyword: dropped rather than shown
    expect(s.tags.slice(0, 2)).toEqual(["медь", "орнамент"]);
    expect(s.tags).toHaveLength(MAX_TAGS);
  });

  it("asks in the card's language and forbids history guesses", async () => {
    const { chat, calls } = stub({ objectType: "домбыра", material: "ағаш", tags: [] });
    const s = await suggestFromPhoto(chat, "data:image/jpeg;base64,AA", "kk");
    expect(s).toEqual({ objectType: "домбыра", material: "ағаш", tags: [] });
    expect(calls[0].system).toContain("Kazakh");
    expect(calls[0].system).toMatch(/Do not guess dates/);
  });

  it("rejects an answer with the wrong shape", () => {
    expect(() => parseSuggestions('{"objectType": 3}')).toThrow(BadModelOutputError);
  });
});

describe("translation", () => {
  it("targets the other two languages", () => {
    expect(targetLangs("ru")).toEqual(["kk", "en"]);
    expect(targetLangs("kk")).toEqual(["ru", "en"]);
  });

  it("returns one text per target in a fixed order", async () => {
    const { chat, calls } = stub({
      translations: [
        { lang: "en", name: "Kobyz", description: "A two-string bowed instrument.", era: "19th century" },
        { lang: "kk", name: "Қобыз", description: "Екі ішекті ысқышты аспап.", era: "XIX ғасыр" },
      ],
    });
    const result = await translateText(chat, { lang: "ru", name: "Қобыз", description: "Двухструнный смычковый инструмент.", era: "XIX век" });
    expect(result.map((t) => t.lang)).toEqual(["kk", "en"]);
    expect(result[0].era).toBe("XIX ғасыр");
    expect(calls[0].text).toContain('"kk" and "en"');
    expect(calls[0].imageDataUrl).toBeUndefined();
  });

  it("fails when a language is missing, duplicated or empty", () => {
    const one = { lang: "kk", name: "А", description: "Б", era: null };
    expect(() => parseTranslations(JSON.stringify({ translations: [one] }), ["kk", "en"])).toThrow(/en/);
    expect(() => parseTranslations(JSON.stringify({ translations: [one, one] }), ["kk"])).toThrow(/kk/);
    expect(() => parseTranslations(JSON.stringify({ translations: [{ ...one, name: " " }] }), ["kk"])).toThrow(/Пустой/);
  });

  it("turns a blank era into null", () => {
    const [t] = parseTranslations(JSON.stringify({ translations: [{ lang: "en", name: "A", description: "B", era: "  " }] }), ["en"]);
    expect(t.era).toBeNull();
  });
});
