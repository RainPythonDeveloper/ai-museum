// Passport ("Жолжазба") visitor strings in kk / ru / en. Kept in the passport area instead of the shared
// dictionary so parallel branches do not conflict at the end of `dict`.
import type { Lang } from "@/lib/i18n/locales";

type L = Record<Lang, string>;

export const PASSPORT_LABELS = {
  brand: { kk: "Жолжазба", ru: "Жолжазба", en: "Zholzhazba" },
  brandGloss: { kk: "саяхатшы төлқұжаты", ru: "паспорт путешественника", en: "traveller's passport" },
  heroTitle: {
    kk: "Әзірет Сұлтан бойынша сіздің жолыңыз",
    ru: "Ваш маршрут по Азрет-Султану",
    en: "Your route through Azret Sultan",
  },
  leadEmpty: {
    kk: "Әр нысанның карточкасын ашыңыз: қасындағы QR-код арқылы немесе осы жерден. Жолжазбаңызға оның мөрі басылады.",
    ru: "Открывайте карточку каждого объекта: по QR-коду рядом с ним или отсюда. Его печать появится в вашем паспорте.",
    en: "Open each monument's card, from the QR code beside it or from here, and its seal is pressed into your passport.",
  },
  seals: { kk: "Мөрлер", ru: "Печати", en: "Seals" },
  progressAria: {
    kk: "Жиналған мөрлер: {n} / {total}",
    ru: "Собрано печатей: {n} из {total}",
    en: "Seals collected: {n} of {total}",
  },
  start: { kk: "Маршрутты бастау", ru: "Начать маршрут", en: "Begin the route" },
  continue: { kk: "Маршрутты жалғастыру", ru: "Продолжить маршрут", en: "Continue the route" },
  getCard: { kk: "Естелік карточканы алу", ru: "Получить памятную карточку", en: "Get your keepsake card" },
  slotCollected: { kk: "{name}: мөр басылған", ru: "{name}: печать получена", en: "{name}: seal collected" },
  slotEmpty: { kk: "{name}: мөр әлі жоқ", ru: "{name}: печати пока нет", en: "{name}: not sealed yet" },
  privacy: {
    kk: "Мөрлер тек осы құрылғыда сақталады. Тіркелудің қажеті жоқ.",
    ru: "Печати хранятся только на этом устройстве. Регистрация не нужна.",
    en: "Seals are kept only on this device. No sign-up needed.",
  },
  onRoute: { kk: "Маршрут нысандары", ru: "Объекты маршрута", en: "Along the route" },
  sealed: { kk: "Мөр басылған", ru: "Печать получена", en: "Sealed" },
  toastTitle: { kk: "Жолжазбаға мөр басылды", ru: "Печать в вашем паспорте", en: "Sealed in your passport" },
  toastCount: { kk: "Мөр {n} / {total}", ru: "Печать {n} из {total}", en: "Seal {n} of {total}" },
  openPassport: { kk: "Жолжазбаны ашу", ru: "Открыть паспорт", en: "Open passport" },
  close: { kk: "Жабу", ru: "Закрыть", en: "Close" },
  completeEyebrow: { kk: "Маршрут аяқталды", ru: "Маршрут пройден", en: "Route complete" },
  completeTitle: { kk: "Сіз барлық мөрді жинадыңыз", ru: "Вы собрали все печати", en: "You have gathered every seal" },
  completeBody: {
    kk: "Маршруттың барлық нысаны жолжазбаңызда. Бұл сапарды естелік карточка етіп сақтаңыз.",
    ru: "Все объекты маршрута — в вашем паспорте. Сохраните этот путь на памятной карточке.",
    en: "Every monument on the route is in your passport. Keep the journey as a keepsake card.",
  },
  share: { kk: "Бөлісу", ru: "Поделиться", en: "Share" },
  download: { kk: "Сақтау (PNG)", ru: "Сохранить (PNG)", en: "Save (PNG)" },
  preparing: { kk: "Карточка дайындалуда…", ru: "Готовим карточку…", en: "Preparing the card…" },
  cardAlt: { kk: "Жолжазба естелік карточкасы", ru: "Памятная карточка «Жолжазба»", en: "Zholzhazba keepsake card" },
  completedOn: { kk: "Аяқталған күні", ru: "Дата прохождения", en: "Completed on" },
  shareText: {
    kk: "Әзірет Сұлтан бойынша маршрут аяқталды",
    ru: "Маршрут по Азрет-Султану пройден",
    en: "Route through Azret Sultan complete",
  },
  museumName: {
    kk: "«Әзірет Сұлтан» мемлекеттік тарихи-мәдени қорық-музейі",
    ru: "Государственный историко-культурный заповедник-музей «Азрет-Султан»",
    en: "Azret Sultan State Historical and Cultural Reserve Museum",
  },
  kiosk: { kk: "Қимыл киоскі", ru: "Жестовый киоск", en: "Gesture kiosk" },
  admin: { kk: "Куратор кабинеті", ru: "Админка куратора", en: "Curator admin" },
} satisfies Record<string, L>;

export type PassportLabelKey = keyof typeof PASSPORT_LABELS;

/** A label with `{name}`-style placeholders filled; unknown placeholders stay visible so a bug is noticed. */
export function pl(key: PassportLabelKey, lang: Lang, vars: Record<string, string | number> = {}): string {
  return PASSPORT_LABELS[key][lang].replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(vars, name) ? String(vars[name]) : whole,
  );
}

const INTL_LOCALE: Record<Lang, string> = { kk: "kk-KZ", ru: "ru-RU", en: "en-GB" };

const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];

/**
 * "2 December 2026" / "2 декабря 2026 г." / "2026 жылғы 2 желтоқсан". Kazakh is spelled out by hand:
 * browsers without full kk locale data print "2026 M12 2".
 */
export function formatDay(iso: string, lang: Lang, timeZone?: string): string {
  const date = new Date(iso);
  if (lang !== "kk") return new Intl.DateTimeFormat(INTL_LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone }).format(date);
  const parts = new Intl.DateTimeFormat("en-US", { day: "numeric", month: "numeric", year: "numeric", timeZone }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return `${get("year")} жылғы ${get("day")} ${KK_MONTHS[get("month") - 1]}`;
}
