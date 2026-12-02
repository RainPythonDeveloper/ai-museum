import { describe, expect, it } from "vitest";
import {
  CARD_FIELDS,
  EXTRACTION_JSON_SCHEMA,
  extractCardFields,
  parseExtractionAnswer,
  verifyExtraction,
  type ExtractionAnswer,
} from "@/lib/scan/extraction";
import { BadModelOutputError, type JsonChat } from "@/lib/scan/json-chat";

const TRANSCRIPT = `ИНВЕНТАРНАЯ КАРТОЧКА
Инв. № КП-1187
Наименование: Қобыз, смычковый инструмент
Датировка: XIX век
Материал: дерево, кожа, конский волос
Размеры: 68 × 20 см
Описание: Двухструнный смычковый инструмент казахских баксы.`;

const noFields = Object.fromEntries(CARD_FIELDS.map((f) => [f, null])) as ExtractionAnswer["fields"];

function answer(fields: Partial<ExtractionAnswer["fields"]>, transcript = TRANSCRIPT): ExtractionAnswer {
  return { transcript, language: "ru", fields: { ...noFields, ...fields } };
}

describe("verifyExtraction", () => {
  it("keeps fields whose snippet is in the transcript (Kazakh letters, case and line breaks aside)", () => {
    const result = verifyExtraction(
      answer({
        name: { value: "Қобыз, смычковый инструмент", snippet: "Наименование: ҚОБЫЗ, смычковый инструмент" },
        inventoryNo: { value: "КП-1187", snippet: "Инв. № КП-1187" },
        dimensions: { value: "68 × 20 см", snippet: "Размеры: 68 × 20 см\nОписание" },
      }),
    );
    expect(result.rejected).toEqual([]);
    expect(result.fields.name?.value).toBe("Қобыз, смычковый инструмент");
    expect(result.fields.inventoryNo).toEqual({ value: "КП-1187", snippet: "Инв. № КП-1187" });
    expect(result.fields.dimensions?.value).toBe("68 × 20 см");
    expect(result.language).toBe("ru");
  });

  it("rejects an invented field whose snippet is not on the card", () => {
    const result = verifyExtraction(
      answer({
        era: { value: "XIX век", snippet: "Датировка: XIX век" },
        material: { value: "серебро", snippet: "Материал: серебро" },
      }),
    );
    expect(result.fields.era?.value).toBe("XIX век");
    expect(result.fields.material).toBeUndefined();
    expect(result.rejected).toEqual([{ field: "material", value: "серебро", reason: "snippet_not_in_transcript" }]);
  });

  it("rejects a field with a value but no snippet", () => {
    const result = verifyExtraction(answer({ description: { value: "Древний инструмент", snippet: "  " } }));
    expect(result.fields.description).toBeUndefined();
    expect(result.rejected[0]).toMatchObject({ field: "description", reason: "empty_snippet" });
  });

  it("replaces a reworded value with the verbatim snippet", () => {
    const result = verifyExtraction(answer({ era: { value: "1800-е годы", snippet: "XIX век" } }));
    expect(result.fields.era).toEqual({ value: "XIX век", snippet: "XIX век" });
  });

  it("leaves missing fields empty and maps unknown languages to null", () => {
    const result = verifyExtraction({ transcript: "Label", language: "other", fields: noFields });
    expect(result.fields).toEqual({});
    expect(result.rejected).toEqual([]);
    expect(result.language).toBeNull();
  });

  it("rejects everything when the transcript is empty", () => {
    const result = verifyExtraction(answer({ name: { value: "Қобыз", snippet: "Қобыз" } }, ""));
    expect(result.fields).toEqual({});
    expect(result.rejected).toHaveLength(1);
  });
});

describe("parseExtractionAnswer", () => {
  it("rejects JSON that does not match the schema", () => {
    expect(() => parseExtractionAnswer('{"transcript": 5}')).toThrow(BadModelOutputError);
  });

  it("strict schema lists every field as required (OpenAI structured output requirement)", () => {
    const fields = (EXTRACTION_JSON_SCHEMA.properties as Record<string, { required: string[] }>).fields;
    expect(fields.required).toEqual([...CARD_FIELDS]);
  });
});

describe("extractCardFields", () => {
  it("sends the image and the schema, then verifies the answer", async () => {
    const calls: Parameters<JsonChat>[0][] = [];
    const chat: JsonChat = async (request) => {
      calls.push(request);
      return JSON.stringify(
        answer({
          name: { value: "Қобыз", snippet: "Қобыз, смычковый" },
          era: { value: "XVIII век", snippet: "Датировка: XVIII век" },
        }),
      );
    };
    const result = await extractCardFields(chat, "data:image/png;base64,AAAA");
    expect(calls[0].imageDataUrl).toBe("data:image/png;base64,AAAA");
    expect(calls[0].schema).toBe(EXTRACTION_JSON_SCHEMA);
    expect(Object.keys(result.fields)).toEqual(["name"]);
    expect(result.rejected.map((r) => r.field)).toEqual(["era"]);
  });
});
