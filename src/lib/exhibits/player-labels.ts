/**
 * Visitor strings of the full-screen player (kk/ru/en). Kept out of the shared dictionary to
 * avoid merge conflicts between parallel UI builders; same shape as `gestures/labels.ts`.
 */
import type { Lang } from "@/lib/i18n/locales";

export interface PlayerLabels {
  openPlayer: string;
  close: string;
  prev: string;
  next: string;
  speed: string;
  transcript: string;
  /** "Sentence {n} of {total}" for the progress slider; use `sentenceOf`. */
  sentence: string;
  /** Shown under "noVoice": the transcript is still there to read. */
  readBelow: string;
  tapToJump: string;
}

export const PLAYER_LABELS: Record<Lang, PlayerLabels> = {
  kk: {
    openPlayer: "Ойнатқышты ашу",
    close: "Жабу",
    prev: "Алдыңғы сөйлем",
    next: "Келесі сөйлем",
    speed: "Оқу жылдамдығы",
    transcript: "Мәтін",
    sentence: "{n}-сөйлем, барлығы {total}",
    readBelow: "Мәтінді осы жерде оқи аласыз.",
    tapToJump: "Кез келген сөйлемді түртіп, сол жерден тыңдаңыз",
  },
  ru: {
    openPlayer: "Открыть плеер",
    close: "Закрыть",
    prev: "Предыдущее предложение",
    next: "Следующее предложение",
    speed: "Скорость чтения",
    transcript: "Текст",
    sentence: "Предложение {n} из {total}",
    readBelow: "Текст можно прочитать здесь.",
    tapToJump: "Коснитесь любого предложения, чтобы слушать с него",
  },
  en: {
    openPlayer: "Open player",
    close: "Close",
    prev: "Previous sentence",
    next: "Next sentence",
    speed: "Reading speed",
    transcript: "Transcript",
    sentence: "Sentence {n} of {total}",
    readBelow: "You can still read the full text here.",
    tapToJump: "Tap any sentence to listen from there",
  },
};

export function sentenceOf(labels: PlayerLabels, n: number, total: number): string {
  return labels.sentence.replace("{n}", String(n)).replace("{total}", String(total));
}
