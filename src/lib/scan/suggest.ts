/**
 * AI suggestions from the exhibit photo (PLAN 4.1 step 3): object type, material, tags.
 * They are guesses from pixels, never facts: the wizard shows them grey with "требует проверки",
 * and nothing reaches the exhibit text unless the curator accepts it explicitly.
 */
import { z } from "zod";
import type { Lang } from "@/lib/i18n/locales";
import { BadModelOutputError, parseJsonAnswer, type JsonChat } from "@/lib/scan/json-chat";

export const MAX_TAGS = 6;

const answerSchema = z.object({
  objectType: z.string().nullable(),
  material: z.string().nullable(),
  tags: z.array(z.string()),
});

export interface PhotoSuggestions {
  objectType: string | null;
  material: string | null;
  tags: string[];
}

export const SUGGEST_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    objectType: { type: ["string", "null"], description: "What kind of object it is, 1–4 words" },
    material: { type: ["string", "null"], description: "Visible material, 1–4 words" },
    tags: { type: "array", items: { type: "string" }, description: `Up to ${MAX_TAGS} short descriptive tags` },
  },
  required: ["objectType", "material", "tags"],
  additionalProperties: false,
};

const LANGUAGE_NAME: Record<Lang, string> = { kk: "Kazakh (Cyrillic)", ru: "Russian", en: "English" };

export function suggestPrompt(lang: Lang): string {
  return `You look at a photo of a museum object and suggest catalogue keywords for a curator to check.
Describe only what is visible: object type, apparent material, and short tags (shape, colour, ornament, technique).
Do not guess dates, places, owners or history. Use null when unsure. Answer in ${LANGUAGE_NAME[lang]}.`;
}

const clean = (s: string | null) => {
  const v = s?.trim().replace(/\s+/g, " ") ?? "";
  return v && v.length <= 60 ? v : null;
};

export function parseSuggestions(text: string): PhotoSuggestions {
  const parsed = answerSchema.safeParse(parseJsonAnswer(text));
  if (!parsed.success) throw new BadModelOutputError("Ответ модели не совпадает со схемой подсказок");
  const tags = [...new Set(parsed.data.tags.map(clean).filter((t): t is string => t !== null))].slice(0, MAX_TAGS);
  return { objectType: clean(parsed.data.objectType), material: clean(parsed.data.material), tags };
}

export async function suggestFromPhoto(chat: JsonChat, imageDataUrl: string, lang: Lang): Promise<PhotoSuggestions> {
  const text = await chat({
    system: suggestPrompt(lang),
    text: "Suggest object type, material and tags for this exhibit photo.",
    imageDataUrl,
    schemaName: "photo_suggestions",
    schema: SUGGEST_JSON_SCHEMA,
  });
  return parseSuggestions(text);
}
