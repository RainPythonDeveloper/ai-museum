/** Languages of the visitor UI and of exhibit texts. */
export const LANGS = ["kk", "ru", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const DEFAULT_LANG: Lang = "kk";

/** Short labels for the language switcher. */
export const LANG_LABEL: Record<Lang, string> = { kk: "ҚАЗ", ru: "РУС", en: "ENG" };

/** A value stored per language; missing languages are absent. */
export type Localized<T = string> = Partial<Record<Lang, T>>;

const ALIASES: Record<string, Lang> = { kz: "kk", kaz: "kk", rus: "ru", eng: "en" };

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** "kk", "kk-KZ", "KZ", "ru_RU" → a supported language, or null. */
export function parseLang(value: unknown): Lang | null {
  if (typeof value !== "string") return null;
  const base = value.trim().toLowerCase().split(/[-_;]/)[0];
  if (isLang(base)) return base;
  return ALIASES[base] ?? null;
}

/** Visitor language: `?lang=` wins, then the first supported Accept-Language entry, then Kazakh. */
export function pickLang(param: string | string[] | undefined, acceptLanguage: string | null): Lang {
  const fromParam = parseLang(Array.isArray(param) ? param[0] : param);
  if (fromParam) return fromParam;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const lang = parseLang(part);
    if (lang) return lang;
  }
  return DEFAULT_LANG;
}
