import { describe, expect, it } from "vitest";
import { normalizeForMatch, verifyClaims } from "@/lib/guide/verify-claims";

const SOURCE_RU =
  "«Золотой человек» — останки сакского воина, обнаруженные в 1969 году в кургане Иссык. " +
  "Костюм воина украшен более чем четырьмя тысячами золотых пластин.";

const SOURCE_KK = "Алтын адам 1969 жылы Есік қорғанынан табылған сақ жауынгерінің мәйіті.";

describe("normalizeForMatch", () => {
  it("ignores case, quote styles, dash variants, ё/е and extra whitespace", () => {
    expect(normalizeForMatch("  «Золотой   ЧЕЛОВЕК» — найдён.  ")).toBe("золотой человек - найден");
  });

  it("keeps Kazakh letters intact", () => {
    expect(normalizeForMatch("ӘҒҚҢӨҰҮҺІ")).toBe("әғқңөұүһі");
  });
});

describe("verifyClaims", () => {
  it("keeps claims whose quote is in the source, even with different formatting", () => {
    const claims = [
      { text: "Его нашли в 1969 году.", quote: "обнаруженные в 1969 году в кургане Иссык" },
      { text: "На костюме тысячи пластин.", quote: "Костюм воина украшен более чем четырьмя  тысячами" },
    ];
    expect(verifyClaims(claims, SOURCE_RU).supported).toEqual(claims);
  });

  it("supports Kazakh sources", () => {
    const claim = { text: "Алтын адам Есікте табылды.", quote: "1969 жылы Есік қорғанынан табылған" };
    expect(verifyClaims([claim], SOURCE_KK).supported).toEqual([claim]);
  });

  it("drops an invented fact with a made-up quote", () => {
    const invented = { text: "Его нашёл Кемаль Акишев.", quote: "раскопки возглавлял Кемаль Акишев" };
    const result = verifyClaims([invented], SOURCE_RU);
    expect(result.supported).toEqual([]);
    expect(result.rejected).toEqual([{ claim: invented, reason: "quote_not_in_source" }]);
  });

  it("drops a quote that was subtly altered (wrong number)", () => {
    const altered = { text: "Пластин больше пяти тысяч.", quote: "более чем пятью тысячами золотых пластин" };
    expect(verifyClaims([altered], SOURCE_RU).rejected[0].reason).toBe("quote_not_in_source");
  });

  it("drops claims with empty text, empty quotes or quotes too short to prove anything", () => {
    const result = verifyClaims(
      [
        { text: " ", quote: "останки сакского воина" },
        { text: "Факт.", quote: "" },
        { text: "Это было в 1969.", quote: "1969 году" },
      ],
      SOURCE_RU,
    );
    expect(result.supported).toEqual([]);
    expect(result.rejected.map((r) => r.reason)).toEqual(["empty_text", "empty_quote", "quote_too_short"]);
  });

  it("lets the caller relax the minimum quote length", () => {
    expect(verifyClaims([{ text: "1969.", quote: "1969 году" }], SOURCE_RU, { minQuoteWords: 2 }).supported).toHaveLength(1);
  });

  it("handles malformed model output without throwing", () => {
    const malformed = [{ text: "x" } as unknown as { text: string; quote: string }];
    expect(verifyClaims(malformed, SOURCE_RU).rejected[0].reason).toBe("empty_quote");
  });
});
