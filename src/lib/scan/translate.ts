/**
 * Machine translation of the curator's text into the other two of kk/ru/en (PLAN 4.1 step 5).
 * Results are stored with origin "machine_translation" and verified=false until the curator ticks
 * "проверено", so the visitor card shows the machine-translation note (AGENTS product rule 2).
 */
import { z } from "zod";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { BadModelOutputError, parseJsonAnswer, type JsonChat } from "@/lib/scan/json-chat";

export interface SourceText {
  lang: Lang;
  name: string;
  description: string;
  era: string | null;
}

export interface TranslatedText {
  lang: Lang;
  name: string;
  description: string;
  era: string | null;
}

export const targetLangs = (from: Lang): Lang[] => LANGS.filter((l) => l !== from);

const answerSchema = z.object({
  translations: z.array(
    z.object({ lang: z.string(), name: z.string(), description: z.string(), era: z.string().nullable() }),
  ),
});

export function translateJsonSchema(targets: Lang[]): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      translations: {
        type: "array",
        items: {
          type: "object",
          properties: {
            lang: { type: "string", enum: targets },
            name: { type: "string" },
            description: { type: "string" },
            era: { type: ["string", "null"] },
          },
          required: ["lang", "name", "description", "era"],
          additionalProperties: false,
        },
      },
    },
    required: ["translations"],
    additionalProperties: false,
  };
}

export const TRANSLATE_SYSTEM_PROMPT = `You translate museum exhibit texts between Kazakh (kk), Russian (ru) and English (en).
Translate faithfully and completely, sentence by sentence. Do not add, drop, explain or "improve" facts, and do not add titles, epithets or honorifics that are not in the source.
Keep the numbers of dates, centuries, sizes and inventory numbers unchanged. Write Kazakh in Cyrillic with correct Kazakh letters (ә, ғ, қ, ң, ө, ұ, ү, һ, і).
"era" is a short dating label: write it the way the target language abbreviates it, with the same numbers (e.g. "XII в." → kk "XII ғ.", en "12th c."; "1850-е гг." → en "1850s"). If era is null, return null.`;

/** Checks that every target language came back exactly once with non-empty text. Pure. */
export function parseTranslations(text: string, targets: Lang[]): TranslatedText[] {
  const parsed = answerSchema.safeParse(parseJsonAnswer(text));
  if (!parsed.success) throw new BadModelOutputError("Ответ модели не совпадает со схемой перевода");
  return targets.map((lang) => {
    const found = parsed.data.translations.filter((t) => t.lang === lang);
    if (found.length !== 1) throw new BadModelOutputError(`Модель не вернула перевод на ${lang}`);
    const t = found[0];
    const name = t.name.trim();
    const description = t.description.trim();
    if (!name || !description) throw new BadModelOutputError(`Пустой перевод на ${lang}`);
    return { lang, name, description, era: t.era?.trim() || null };
  });
}

export async function translateText(chat: JsonChat, source: SourceText): Promise<TranslatedText[]> {
  const targets = targetLangs(source.lang);
  const text = await chat({
    system: TRANSLATE_SYSTEM_PROMPT,
    text: `Translate from "${source.lang}" into ${targets.map((l) => `"${l}"`).join(" and ")}.\n${JSON.stringify(
      { name: source.name, era: source.era, description: source.description },
      null,
      2,
    )}`,
    schemaName: "translations",
    schema: translateJsonSchema(targets),
  });
  return parseTranslations(text, targets);
}
