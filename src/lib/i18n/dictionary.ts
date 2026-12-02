/** Visitor UI strings in kk/ru/en. Add a key here instead of hard-coding text in components. */
import type { Lang } from "@/lib/i18n/locales";

const dict = {
  museum: { kk: "Цифрлық музей", ru: "Цифровой музей", en: "Digital museum" },
  tagline: {
    kk: "Экспонаттың тарихын QR арқылы ашыңыз",
    ru: "Откройте историю экспоната по QR-коду",
    en: "Open an exhibit's story with a QR code",
  },
  collection: { kk: "Коллекция", ru: "Коллекция", en: "Collection" },
  story: { kk: "Тарихы", ru: "История", en: "Story" },
  readMore: { kk: "Толығырақ", ru: "Читать дальше", en: "Read more" },
  readLess: { kk: "Жасыру", ru: "Свернуть", en: "Show less" },
  details: { kk: "Мәліметтер", ru: "Сведения", en: "Details" },
  era: { kk: "Кезеңі", ru: "Период", en: "Period" },
  inventory: { kk: "Түгендеу №", ru: "Инв. №", en: "Inventory no." },
  textSource: { kk: "Мәтін дереккөзі", ru: "Источник текста", en: "Text source" },
  photo: { kk: "Фото", ru: "Фото", en: "Photo" },
  whereInMuseum: { kk: "Музейде қайда тұр — 360°", ru: "Где в музее — 360°", en: "Where in the museum — 360°" },
  tourCredit: { kk: "3D тур: Mir3d.kz", ru: "3D-тур: Mir3d.kz", en: "3D tour: Mir3d.kz" },
  allExhibits: { kk: "Барлық экспонаттар", ru: "Все экспонаты", en: "All exhibits" },
  fallbackNote: {
    kk: "Бұл экспонаттың мәтіні әзірге басқа тілде:",
    ru: "Текст этого экспоната пока доступен на другом языке:",
    en: "This exhibit's text is not yet available in your language. Showing:",
  },
  machineNote: {
    kk: "Машиналық аударма, куратор әлі тексерген жоқ",
    ru: "Машинный перевод, куратор ещё не проверил",
    en: "Machine translation, not yet checked by a curator",
  },
  notFound: { kk: "Экспонат табылмады", ru: "Экспонат не найден", en: "Exhibit not found" },
  back: { kk: "Артқа", ru: "Назад", en: "Back" },
  listen: { kk: "Тыңдау", ru: "Слушать", en: "Listen" },
  pause: { kk: "Кідірту", ru: "Пауза", en: "Pause" },
  tab360: { kk: "360°", ru: "360°", en: "360°" },
  noVoice: {
    kk: "Бұл браузерде дауыстап оқу қолжетімсіз",
    ru: "В этом браузере озвучка недоступна",
    en: "Read-aloud is not available in this browser",
  },
} satisfies Record<string, Record<Lang, string>>;

export type Key = keyof typeof dict;
export function t(key: Key, lang: Lang): string {
  return dict[key][lang];
}

export const LANG_NAME: Record<Lang, Record<Lang, string>> = {
  kk: { kk: "қазақ тілінде", ru: "на казахском", en: "in Kazakh" },
  ru: { kk: "орыс тілінде", ru: "на русском", en: "in Russian" },
  en: { kk: "ағылшын тілінде", ru: "на английском", en: "in English" },
};
