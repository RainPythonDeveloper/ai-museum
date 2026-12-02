/** Validation of the curator's "new exhibit" form fields (the photo and 3D file are checked in storage/). */
import { InputError } from "@/lib/errors";
import { isLang, type Lang } from "@/lib/i18n/locales";
import { err, ok, type Result } from "@/lib/result";

export interface NewExhibitFields {
  lang: Lang;
  name: string;
  description: string;
  era: string | null;
  inventoryNo: string | null;
}

export const FIELD_LIMITS = {
  name: { min: 2, max: 200 },
  description: { min: 30, max: 20_000 },
  era: 80,
  inventoryNo: 50,
} as const;

function field(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export function parseNewExhibitFields(form: FormData): Result<NewExhibitFields, InputError> {
  const fail = (name: string, message: string) => err(new InputError(name, message));

  const lang = field(form, "lang") || "ru";
  if (!isLang(lang)) return fail("lang", "Язык должен быть kk, ru или en");

  const name = field(form, "name");
  if (name.length < FIELD_LIMITS.name.min) return fail("name", "Укажите название экспоната");
  if (name.length > FIELD_LIMITS.name.max) return fail("name", `Название длиннее ${FIELD_LIMITS.name.max} символов`);

  const description = field(form, "description");
  if (description.length < FIELD_LIMITS.description.min) {
    return fail("description", "Описание слишком короткое: нужно хотя бы 30 символов, гид рассказывает только по нему");
  }
  if (description.length > FIELD_LIMITS.description.max) return fail("description", "Описание длиннее 20 000 символов");

  const era = field(form, "era");
  if (era.length > FIELD_LIMITS.era) return fail("era", `Период длиннее ${FIELD_LIMITS.era} символов`);

  const inventoryNo = field(form, "inventoryNo");
  if (inventoryNo.length > FIELD_LIMITS.inventoryNo) {
    return fail("inventoryNo", `Инвентарный номер длиннее ${FIELD_LIMITS.inventoryNo} символов`);
  }

  return ok({ lang, name, description, era: era || null, inventoryNo: inventoryNo || null });
}
