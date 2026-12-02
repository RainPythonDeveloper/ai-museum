/** Visitor strings of the Stories viewer and citation chips, kk/ru/en (kept out of the shared dictionary). */
import type { TextOrigin } from "@/lib/exhibits/types";
import type { Lang } from "@/lib/i18n/locales";

/** Who wrote the text a quote comes from; the chip names it honestly (demo texts are from Wikipedia). */
export type QuoteSource = "museum" | "wikipedia" | "original";

export function quoteSourceOf(origin: TextOrigin): QuoteSource {
  if (origin === "museum" || origin === "curator") return "museum";
  if (origin === "wikipedia") return "wikipedia";
  return "original";
}

export interface StoryLabels {
  /** Eyebrow and dialog name: "The essentials in 30 seconds". */
  title: string;
  /** Short trigger label for a button that opens the viewer. */
  open: string;
  /** Citation chip text per source: "From the museum text". */
  from: Record<QuoteSource, string>;
  /** aria-label of the citation chip: what tapping it does. */
  showInText: string;
  listenFull: string;
  readOriginal: string;
  watchAgain: string;
  endTitle: string;
  /** Honesty note on the end card. */
  endNote: string;
  close: string;
  pause: string;
  play: string;
  next: string;
  previous: string;
  /** "Fact {n} of {total}" */
  factOf: string;
  hint: string;
}

export const STORY_LABELS: Record<Lang, StoryLabels> = {
  kk: {
    title: "30 секундта ең бастысы",
    open: "30 секундта",
    from: { museum: "Музей мәтінінен", wikipedia: "Уикипедия мәтінінен", original: "Түпнұсқа мәтіннен" },
    showInText: "Түпнұсқа мәтіннен көрсету",
    listenFull: "Толық әңгімені тыңдау",
    readOriginal: "Түпнұсқа мәтінді оқу",
    watchAgain: "Қайта көру",
    endTitle: "Әңгіменің жалғасы бар",
    endNote: "Әр сөйлем түпнұсқа мәтіннен сөзбе-сөз алынған.",
    close: "Жабу",
    pause: "Кідірту",
    play: "Жалғастыру",
    next: "Келесі",
    previous: "Алдыңғы",
    factOf: "Факт {n} / {total}",
    hint: "Келесіге өту үшін түртіңіз, кідірту үшін басып тұрыңыз",
  },
  ru: {
    title: "Главное за 30 секунд",
    open: "За 30 секунд",
    from: { museum: "Из текста музея", wikipedia: "Из текста Википедии", original: "Из исходного текста" },
    showInText: "Показать в оригинальном тексте",
    listenFull: "Слушать всю историю",
    readOriginal: "Читать оригинальный текст",
    watchAgain: "Смотреть снова",
    endTitle: "У этой истории есть продолжение",
    endNote: "Каждая фраза дословно взята из исходного текста.",
    close: "Закрыть",
    pause: "Пауза",
    play: "Продолжить",
    next: "Дальше",
    previous: "Назад",
    factOf: "Факт {n} из {total}",
    hint: "Коснитесь, чтобы листать, удерживайте для паузы",
  },
  en: {
    title: "The essentials in 30 seconds",
    open: "In 30 seconds",
    from: { museum: "From the museum text", wikipedia: "From the Wikipedia text", original: "From the original text" },
    showInText: "Show in the original text",
    listenFull: "Listen to the full story",
    readOriginal: "Read the original text",
    watchAgain: "Watch again",
    endTitle: "There is more to this story",
    endNote: "Every line is quoted word for word from the original text.",
    close: "Close",
    pause: "Pause",
    play: "Play",
    next: "Next",
    previous: "Previous",
    factOf: "Fact {n} of {total}",
    hint: "Tap to move on, hold to pause",
  },
};

export function storyLabels(lang: Lang): StoryLabels {
  return STORY_LABELS[lang];
}

export function factOf(labels: StoryLabels, n: number, total: number): string {
  return labels.factOf.replace("{n}", String(n)).replace("{total}", String(total));
}

/** Seconds a fact stays on screen: ~7 s, longer for long (often Kazakh) sentences. */
export function slideSeconds(fact: string): number {
  return Math.min(11, Math.max(6, 3 + fact.length / 35));
}
