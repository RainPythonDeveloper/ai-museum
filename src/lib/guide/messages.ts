import type { Lang } from "@/lib/i18n/locales";

/** Said when the museum's data does not answer the visitor's question. */
export const NOT_IN_MUSEUM_DATA: Record<Lang, string> = {
  kk: "Мұражай материалдарында бұл туралы мәлімет жоқ.",
  ru: "В материалах музея об этом ничего не сказано.",
  en: "The museum's materials do not cover this.",
};

/** Shown when the AI service fails; the visitor can simply ask again. */
export const GUIDE_UNAVAILABLE: Record<Lang, string> = {
  kk: "Гид қазір жауап бере алмады. Қайтадан сұрап көріңіз.",
  ru: "Гид сейчас не смог ответить. Попробуйте спросить ещё раз.",
  en: "The guide could not answer right now. Please try again.",
};

/** Shown when the server has no AI key configured (the variable name is added for the jury). */
export const GUIDE_NOT_CONFIGURED: Record<Lang, string> = {
  kk: "ИИ-гид бапталмаған",
  ru: "ИИ-гид не настроен",
  en: "The AI guide is not configured",
};
