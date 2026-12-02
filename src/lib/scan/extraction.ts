/**
 * Reading an inventory card / museum label with a vision model (brief 3.1, PLAN 4.1 step 2).
 *
 * The model first transcribes the card verbatim, then fills each field together with the exact
 * snippet of the transcript it came from. A field survives only if its snippet really is in the
 * transcript, so the model cannot add facts the card does not contain. Missing fields stay empty.
 * (The transcript itself is still the model's reading of the image: the curator reviews every
 * field next to the cleaned card before publishing.)
 */
import { z } from "zod";
import { normalizeForMatch } from "@/lib/guide/verify-claims";
import { isLang, type Lang } from "@/lib/i18n/locales";
import { BadModelOutputError, parseJsonAnswer, type JsonChat } from "@/lib/scan/json-chat";

export const CARD_FIELDS = ["name", "era", "material", "dimensions", "inventoryNo", "description"] as const;
export type CardField = (typeof CARD_FIELDS)[number];

export const CARD_FIELD_LABEL: Record<CardField, string> = {
  name: "Название",
  era: "Датировка",
  material: "Материал",
  dimensions: "Размеры",
  inventoryNo: "Инв. №",
  description: "Описание",
};

const fieldSchema = z.object({ value: z.string(), snippet: z.string() }).nullable();

export const extractionAnswerSchema = z.object({
  transcript: z.string(),
  language: z.string(),
  fields: z.object(Object.fromEntries(CARD_FIELDS.map((f) => [f, fieldSchema])) as Record<CardField, typeof fieldSchema>),
});
export type ExtractionAnswer = z.infer<typeof extractionAnswerSchema>;

const nullableField = {
  anyOf: [
    {
      type: "object",
      properties: {
        value: { type: "string", description: "Field value exactly as written on the card" },
        snippet: { type: "string", description: "Verbatim fragment of `transcript` that contains the value" },
      },
      required: ["value", "snippet"],
      additionalProperties: false,
    },
    { type: "null" },
  ],
};

/** JSON Schema for OpenAI structured output (strict: every key required, nulls for absent fields). */
export const EXTRACTION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    transcript: { type: "string", description: "Full verbatim text of the card, line by line, no corrections" },
    language: { type: "string", enum: ["kk", "ru", "en", "other"] },
    fields: {
      type: "object",
      properties: Object.fromEntries(CARD_FIELDS.map((f) => [f, nullableField])),
      required: [...CARD_FIELDS],
      additionalProperties: false,
    },
  },
  required: ["transcript", "language", "fields"],
  additionalProperties: false,
};

export const EXTRACTION_SYSTEM_PROMPT = `You read museum inventory cards and exhibit labels for a Kazakhstan museum.
1. "transcript": copy ALL text visible on the card verbatim, in its original language (Kazakh, Russian or English), keeping line breaks. Do not translate, correct or complete words.
2. "language": the main language of the card.
3. "fields": for each field, give the value and "snippet", an exact substring of your transcript that contains it.
   name: the object's name/title. era: date, century or period. material: material and technique. dimensions: sizes.
   inventoryNo: inventory / accession number (e.g. "КП-1234", "Инв. № 56"). description: the descriptive text about the object.
4. If a field is not written on the card, return null. Never guess, infer, or use outside knowledge. An empty field is correct; an invented one is a serious error.`;

export interface ExtractedField {
  value: string;
  /** Verbatim fragment of the card that supports the value. */
  snippet: string;
}

export type RejectionReason = "empty_snippet" | "snippet_not_in_transcript";

export interface CardExtraction {
  transcript: string;
  language: Lang | null;
  fields: Partial<Record<CardField, ExtractedField>>;
  rejected: { field: CardField; value: string; reason: RejectionReason }[];
}

/** Applies the snippet rule to a parsed model answer. Pure. */
export function verifyExtraction(answer: ExtractionAnswer): CardExtraction {
  const transcript = answer.transcript.trim();
  const normalizedTranscript = normalizeForMatch(transcript);
  const result: CardExtraction = {
    transcript,
    language: isLang(answer.language) ? answer.language : null,
    fields: {},
    rejected: [],
  };
  for (const field of CARD_FIELDS) {
    const raw = answer.fields[field];
    if (!raw) continue;
    const value = raw.value.trim();
    const snippet = raw.snippet.trim();
    if (!value && !snippet) continue;
    const normalizedSnippet = normalizeForMatch(snippet);
    if (!normalizedSnippet) {
      result.rejected.push({ field, value, reason: "empty_snippet" });
    } else if (!normalizedTranscript.includes(normalizedSnippet)) {
      result.rejected.push({ field, value, reason: "snippet_not_in_transcript" });
    } else {
      // A value the model reworded is not on the card; the verbatim snippet is.
      const verbatim = normalizeForMatch(value) && normalizedSnippet.includes(normalizeForMatch(value));
      result.fields[field] = { value: verbatim ? value : snippet, snippet };
    }
  }
  return result;
}

export function parseExtractionAnswer(text: string): ExtractionAnswer {
  const parsed = extractionAnswerSchema.safeParse(parseJsonAnswer(text));
  if (!parsed.success) throw new BadModelOutputError("Ответ модели не совпадает со схемой полей карточки");
  return parsed.data;
}

export async function extractCardFields(chat: JsonChat, imageDataUrl: string): Promise<CardExtraction> {
  const text = await chat({
    system: EXTRACTION_SYSTEM_PROMPT,
    text: "Transcribe this inventory card / museum label and extract the fields.",
    imageDataUrl,
    schemaName: "inventory_card",
    schema: EXTRACTION_JSON_SCHEMA,
  });
  return verifyExtraction(parseExtractionAnswer(text));
}
