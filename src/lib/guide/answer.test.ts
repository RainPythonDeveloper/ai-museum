import { describe, expect, it } from "vitest";
import { askGuide, filterAnswer, guideSource, namesIn, namesSupported, numbersSupported, parseGuideResponse } from "@/lib/guide/answer";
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
