import type { Lang } from "@/lib/i18n/locales";

/**
 * The real strings of the landing hero demo, per language. Kept beside the demo (not in the shared
 * dictionary) because they are an illustration of one exhibit, not UI chrome.
 *
 * `answer` must be a verbatim span of that language's description in
 * data/exhibits/yasawi-mausoleum/exhibit.json, so the demo shows what the guide really does:
 * answer only from the museum's text. hero-demo-copy.test.ts runs each one through verifyClaims.
 */
export type HeroDemoCopy = {
  title: string;
  era: string;
  listen: string;
  pause: string;
  tabs: [string, string, string];
  ask: string;
  question: string;
  answer: string;
  source: string;
};

export const HERO_DEMO_COPY: Record<Lang, HeroDemoCopy> = {
  kk: {
    title: "Қожа Ахмет Ясауи кесенесі",
    era: "XIV–XV ғ.",
    listen: "Тыңдау",
    pause: "Кідірту",
    tabs: ["Тарихы", "360°", "Мәліметтер"],
    ask: "Гидтен сұраңыз",
    question: "Кесенені кім салдырды?",
    answer:
      "1397 жылы Орта Азияның билеушісі Ақсақ Темір Қожа Ахмет Ясауидің ескі мазарының орнына жаңа кесене салу жайлы бұйрық береді.",
    source: "Дереккөз",
  },
  ru: {
    title: "Мавзолей Ходжи Ахмеда Ясави",
    era: "XIV–XV вв.",
    listen: "Слушать",
    pause: "Пауза",
    tabs: ["История", "360°", "Сведения"],
    ask: "Спросите гида",
    question: "Кто построил мавзолей?",
    answer: "Ныне существующий мавзолей был возведен спустя 233 года после его смерти по приказу Тамерлана.",
    source: "Источник",
  },
  en: {
    title: "Mausoleum of Khoja Ahmed Yasawi",
    era: "14th–15th c.",
    listen: "Listen",
    pause: "Pause",
    tabs: ["Story", "360°", "Details"],
    ask: "Ask the guide",
    question: "Who built the mausoleum?",
    // A verbatim clause of the first sentence; the source goes on ", to replace a smaller…"
    answer: "The structure was commissioned in 1389 by Timur, who ruled the area as part of the expansive Timurid Empire.",
    source: "Source",
  },
};

/** Photo of the mausoleum used by the demo (a copy of the exhibit's own photo). */
export const HERO_DEMO_PHOTO = {
  src: "/landing/yasawi.jpg",
  credit: "Petar Milošević",
  license: "CC BY-SA 3.0",
  source:
    "https://commons.wikimedia.org/wiki/File:%D0%9C%D0%B0%D1%83%D0%B7%D0%BE%D0%BB%D0%B5%D1%98_%D0%A5%D0%BE%D0%B4%D0%B6%D0%B5_%D0%90%D1%85%D0%BC%D0%B5%D0%B4%D0%B0_%D0%88%D0%B0%D1%81%D0%B0%D0%B2%D0%B8%D1%98%D0%B0_(%D0%B3%D1%80%D0%B0%D0%B4_%D0%A2%D1%83%D1%80%D0%BA%D0%B5%D1%81%D1%82%D0%B0%D0%BD,_%D0%9A%D0%B0%D0%B7%D0%B0%D1%85%D1%81%D1%82%D0%B0%D0%BD).jpg",
} as const;
