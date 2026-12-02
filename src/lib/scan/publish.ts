/**
 * Validation of the wizard's final "Опубликовать" form and the NewExhibit it becomes.
 * The source-language fields reuse the curator-form rules (exhibits/input.ts); translations are
 * labelled machine_translation and carry the curator's "проверено" tick.
 */
import { z } from "zod";
import { InputError } from "@/lib/errors";
import { FIELD_LIMITS, parseNewExhibitFields, type NewExhibitFields } from "@/lib/exhibits/input";
import type { NewExhibit } from "@/lib/exhibits/types";
import { LANGS, type Lang, type Localized } from "@/lib/i18n/locales";
import { err, ok, type Result } from "@/lib/result";

const translationSchema = z.object({
  lang: z.enum(LANGS),
  name: z.string().trim().min(1).max(FIELD_LIMITS.name.max),
  description: z.string().trim().min(10).max(FIELD_LIMITS.description.max),
  era: z.string().trim().max(FIELD_LIMITS.era).nullable(),
  verified: z.boolean(),
});
export type PublishTranslation = z.infer<typeof translationSchema>;

export interface PublishFields {
  source: NewExhibitFields;
  translations: PublishTranslation[];
}

export function parsePublishFields(form: FormData): Result<PublishFields, InputError> {
  const source = parseNewExhibitFields(form);
  if (!source.ok) return source;

  const raw = form.get("translations");
  let json: unknown = [];
  if (typeof raw === "string" && raw.trim()) {
    try {
      json = JSON.parse(raw);
    } catch {
      return err(new InputError("translations", "Переводы пришли в неверном формате"));
    }
  }
  const parsed = z.array(translationSchema).max(2).safeParse(json);
  if (!parsed.success) {
    return err(new InputError("translations", "Перевод пустой или слишком длинный: проверьте название и описание на каждом языке"));
  }
  const seen = new Set<Lang>([source.value.lang]);
  for (const t of parsed.data) {
    if (seen.has(t.lang)) return err(new InputError("translations", `Текст на языке ${t.lang} указан дважды`));
    seen.add(t.lang);
  }
  return ok({ source: source.value, translations: parsed.data });
}

export function buildScannedExhibit(id: string, photo: string, fields: PublishFields): NewExhibit {
  const { source, translations } = fields;
  const era: Localized = {};
  if (source.era) era[source.lang] = source.era;
  for (const t of translations) if (t.era) era[t.lang] = t.era;
  return {
    id,
    status: "published",
    era: Object.keys(era).length > 0 ? era : null,
    inventoryNo: source.inventoryNo,
    photo,
    texts: [
      { lang: source.lang, name: source.name, description: source.description, origin: "curator", verified: true },
      ...translations.map((t) => ({
        lang: t.lang,
        name: t.name,
        description: t.description,
        origin: "machine_translation" as const,
        verified: t.verified,
      })),
    ],
  };
}
