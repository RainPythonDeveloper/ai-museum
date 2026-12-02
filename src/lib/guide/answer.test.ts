import { describe, expect, it } from "vitest";
import {
  askGuide,
  filterAnswer,
  guideSource,
  namesIn,
  namesSupported,
  numbersSupported,
  parseGuideResponse,
  quoteFragments,
  verifyQuotes,
} from "@/lib/guide/answer";
import { NOT_IN_MUSEUM_DATA } from "@/lib/guide/messages";
import type { Exhibit, ExhibitText } from "@/lib/exhibits/types";
import type { JsonChat, JsonChatRequest } from "@/lib/scan/json-chat";

const SOURCE_KK =
  "Қожа Ахмет Ясауи кесенесі Түркістан қаласында орналасқан. Кесене 1389 жылы Әмір Темірдің бұйрығымен салына бастады. " +
  "Ғимараттың күмбезі Орта Азиядағы ең үлкен күмбездердің бірі.";

const text = (lang: ExhibitText["lang"], description: string, origin: ExhibitText["origin"] = "museum", verified = true): ExhibitText => ({
  lang,
  name: "Кесене",
  description,
  source: null,
  origin,
  verified,
});

const exhibit = (texts: Exhibit["texts"]): Exhibit => ({
  id: "yasawi",
  status: "published",
  category: "monument",
  era: null,
  inventoryNo: null,
  photo: null,
  photoCredit: null,
  photoLicense: null,
  photoSource: null,
  model: null,
  modelIos: null,
  tourScene: null,
  createdAt: "",
  updatedAt: "",
  texts,
});

describe("parseGuideResponse", () => {
  it("parses a valid answer", () => {
    expect(parseGuideResponse('{"claims":[{"text":"a","quote":"b"}],"notInSource":false}')).toEqual({
      claims: [{ text: "a", quote: "b" }],
      notInSource: false,
    });
  });

  it("accepts JSON wrapped in a code fence", () => {
    expect(parseGuideResponse('```json\n{"claims":[],"notInSource":true}\n```').notInSource).toBe(true);
  });

  it("rejects text that is not JSON or has the wrong shape", () => {
    expect(() => parseGuideResponse("Мен білмеймін")).toThrow(/JSON/);
    expect(() => parseGuideResponse('{"claims":"none"}')).toThrow(/формате/);
  });
});

describe("numbersSupported", () => {
  it("keeps sentences whose numbers are all in the quote", () => {
    expect(numbersSupported({ text: "Built from 1389.", quote: "1389 жылы Әмір Темірдің бұйрығымен" })).toBe(true);
    expect(numbersSupported({ text: "No numbers here.", quote: "Түркістан қаласында орналасқан" })).toBe(true);
  });

  it("rejects a number that the quote does not contain", () => {
    expect(numbersSupported({ text: "Its dome is 18 metres wide.", quote: "ең үлкен күмбездердің бірі" })).toBe(false);
  });
});

describe("verifyQuotes", () => {
  it("accepts a quote that skips words when every fragment is verbatim", () => {
    const claim = { text: "Темір кесене салуды бұйырды.", quote: "Кесене 1389 жылы … Әмір Темірдің бұйрығымен салына бастады" };
    expect(quoteFragments(claim.quote)).toEqual(["Кесене 1389 жылы", "Әмір Темірдің бұйрығымен салына бастады"]);
    expect(verifyQuotes([claim], SOURCE_KK).supported).toEqual([claim]);
  });

  it("rejects it when one fragment is invented or too short", () => {
    const invented = { text: "x", quote: "Кесене 1389 жылы ... сәулетші Ахмет салды" };
    const short = { text: "x", quote: "Кесене ... Әмір Темірдің бұйрығымен салына бастады" };
    const { rejected } = verifyQuotes([invented, short], SOURCE_KK);
    expect(rejected.map((r) => r.reason)).toEqual(["quote_not_in_source", "quote_too_short"]);
  });

  it("rejects real fragments glued out of order or from far-apart passages", () => {
    const reversed = { text: "x", quote: "Әмір Темірдің бұйрығымен салына бастады … Түркістан қаласында орналасқан" };
    const far = { text: "x", quote: "Түркістан қаласында орналасқан … ең үлкен күмбездердің бірі" };
    const longSource = SOURCE_KK.replace("Ғимараттың", `${"сөз ".repeat(150)}Ғимараттың`);
    expect(verifyQuotes([reversed], SOURCE_KK).rejected).toHaveLength(1);
    expect(verifyQuotes([far], SOURCE_KK).supported).toHaveLength(1);
    expect(verifyQuotes([far], longSource).rejected).toHaveLength(1);
  });
});

describe("namesSupported", () => {
  it("finds names that do not start a sentence", () => {
    expect(namesIn("Бұл кесенеге Ясауи және Арыстанбаб жерленген. Кейін Темір келді.")).toEqual(["Ясауи", "Арыстанбаб", "Темір"]);
  });

  it("matches names with case endings against the quote", () => {
    expect(namesSupported({ text: "Кесене Түркістанда тұр.", quote: "Түркістан қаласында орналасқан" })).toBe(true);
    expect(namesSupported({ text: "Его построили по приказу Тамерлана.", quote: "по приказу Тамерлан" })).toBe(true);
  });

  it("rejects a name glued onto a quote that does not mention it (seen in a real child story)", () => {
    expect(
      namesSupported({
        text: "Бұл жерге Қожа Ахмет Ясауи және оның ұстазы Арыстанбаб жерленген.",
        quote: "Қожа Ахмет Ясауи дүние салғаннан кейін халықтың көп жиылуымен өзіне арнап соғылған кішкене мазарға жерленеді",
      }),
    ).toBe(false);
  });

  it("allows the exhibit's own name when the quote uses a pronoun (real false refusal: «Он умер в 1166»)", () => {
    const claim = { text: "Ходжа Ахмед Ясави умер в 1166 году.", quote: "Он умер в 1166 (67) и был похоронен" };
    expect(namesSupported(claim)).toBe(false);
    expect(namesSupported(claim, "Мавзолей Ходжи Ахмеда Ясави")).toBe(true);
    const source = "Он умер в 1166 (67) и был похоронен с большой честью в маленьком мавзолее.";
    const model = { claims: [claim], notInSource: false };
    expect(filterAnswer(model, source, "ru", "ask", true, undefined, "Мавзолей Ходжи Ахмеда Ясави").kind).toBe("answer");
  });

  it("still rejects a foreign name even with the subject's title known", () => {
    expect(
      namesSupported(
        {
          text: "Бұл жерге Қожа Ахмет Ясауи және оның ұстазы Арыстанбаб жерленген.",
          quote: "Қожа Ахмет Ясауи дүние салғаннан кейін халықтың көп жиылуымен өзіне арнап соғылған кішкене мазарға жерленеді",
        },
        "Қожа Ахмет Ясауи кесенесі",
      ),
    ).toBe(false);
  });

  it("is applied only when the answer is in the source's language", () => {
    const model = { claims: [{ text: "It was built by Timur in Turkistan.", quote: "Түркістан қаласында орналасқан" }], notInSource: false };
    expect(filterAnswer(model, SOURCE_KK, "en", "story", false).kind).toBe("answer");
    const kk = { claims: [{ text: "Оны Темір Түркістанда салған.", quote: "Түркістан қаласында орналасқан" }], notInSource: false };
    expect(filterAnswer(kk, SOURCE_KK, "kk", "story", true)).toMatchObject({ kind: "refusal", dropped: 1 });
  });
});

describe("filterAnswer", () => {
  it("keeps verified claims and counts the dropped ones", () => {
    const answer = filterAnswer(
      {
        claims: [
          { text: "Кесене Түркістанда тұр.", quote: "Түркістан қаласында орналасқан" },
          { text: "Оны Ахмет салған.", quote: "кесенені сәулетші Ахмет салды" },
          { text: "Күмбезі 18 метр.", quote: "ең үлкен күмбездердің бірі" },
        ],
        notInSource: false,
      },
      SOURCE_KK,
      "kk",
      "story",
    );
    expect(answer).toEqual({
      kind: "answer",
      claims: [{ text: "Кесене Түркістанда тұр.", quote: "Түркістан қаласында орналасқан" }],
      dropped: 2,
    });
  });

  it("refuses in the visitor's language when nothing is verified", () => {
    const answer = filterAnswer({ claims: [{ text: "Бағасы 1 млн.", quote: "бағасы бір миллион теңге" }], notInSource: false }, SOURCE_KK, "ru", "ask");
    expect(answer).toMatchObject({ kind: "refusal", message: NOT_IN_MUSEUM_DATA.ru, reason: "nothing_verified", dropped: 1 });
  });

  it("refuses a question the model marked as not in the source, even with stray claims", () => {
    const answer = filterAnswer(
      { claims: [{ text: "Кесене Түркістанда.", quote: "Түркістан қаласында орналасқан" }], notInSource: true },
      SOURCE_KK,
      "kk",
      "ask",
    );
    expect(answer).toMatchObject({ kind: "refusal", message: NOT_IN_MUSEUM_DATA.kk, reason: "not_in_source" });
  });
});

describe("guideSource", () => {
  it("uses the visitor's language when it is authoritative", () => {
    expect(guideSource(exhibit({ kk: text("kk", "kk"), ru: text("ru", "ru") }), "kk")?.lang).toBe("kk");
  });

  it("skips an unchecked machine translation for the original text", () => {
    const ex = exhibit({ kk: text("kk", "mt", "machine_translation", false), ru: text("ru", "ru") });
    expect(guideSource(ex, "kk")?.lang).toBe("ru");
  });

  it("never uses an unchecked machine translation, even when it is the only text", () => {
    expect(guideSource(exhibit({ kk: text("kk", "mt", "machine_translation", false) }), "kk")).toBeNull();
  });

  it("reports every dropped sentence with its reason", () => {
    const drops: string[] = [];
    filterAnswer(
      {
        claims: [
          { text: "Оны Ахмет салған.", quote: "кесенені сәулетші Ахмет салды" },
          { text: "Күмбезі 18 метр.", quote: "ең үлкен күмбездердің бірі" },
          { text: "Оны Бабыр салған.", quote: "Түркістан қаласында орналасқан" },
        ],
        notInSource: false,
      },
      SOURCE_KK,
      "kk",
      "story",
      true,
      (_, reason) => drops.push(reason),
    );
    expect(drops).toEqual(["quote_not_in_source", "number_not_in_quote", "name_not_in_quote"]);
  });

  it("falls back to another language when the visitor's is missing", () => {
    expect(guideSource(exhibit({ ru: text("ru", "ru", "wikipedia") }), "en")?.lang).toBe("ru");
  });

  it("returns null for an exhibit without texts", () => {
    expect(guideSource(exhibit({}), "kk")).toBeNull();
  });
});

describe("askGuide", () => {
  it("sends the source in the prompt and returns only verified claims", async () => {
    const requests: JsonChatRequest[] = [];
    const chat: JsonChat = async (request) => {
      requests.push(request);
      return JSON.stringify({
        claims: [
          { text: "The mausoleum stands in Turkistan.", quote: "Түркістан қаласында орналасқан" },
          { text: "Its architect was Ustad Hoja.", quote: "сәулетшісі Устад Қожа" },
        ],
        notInSource: false,
      });
    };
    const answer = await askGuide(chat, text("kk", SOURCE_KK), { mode: "ask", age: "child", lang: "en", question: "Where is it?" });
    expect(answer).toEqual({
      kind: "answer",
      claims: [{ text: "The mausoleum stands in Turkistan.", quote: "Түркістан қаласында орналасқан" }],
      dropped: 1,
    });
    expect(requests[0].text).toContain(SOURCE_KK);
    expect(requests[0].text).toContain("Where is it?");
    expect(requests[0].system).toContain("English");
    expect(requests[0].schemaName).toBe("guide_answer");
  });
});
