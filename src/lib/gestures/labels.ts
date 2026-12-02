// Kiosk UI strings (kk / ru / en). Kept in the kiosk area instead of the shared dictionary so parallel branches do not conflict at the end of `dict`.
import type { Lang } from "@/lib/i18n/locales";
import type { CannedGesture } from "@/lib/gestures/interpreter";

type L = Record<Lang, string>;

export const K = {
  title: { kk: "Қимыл киоскі", ru: "Жестовый киоск", en: "Gesture kiosk" },
  gestures: { kk: "Қимылдар", ru: "Жесты", en: "Gestures" },
  close: { kk: "Жабу", ru: "Закрыть", en: "Close" },
  fullscreen: { kk: "Толық экран", ru: "Во весь экран", en: "Full screen" },
  next: { kk: "Келесі", ru: "Далее", en: "Next" },
  prev: { kk: "Алдыңғы", ru: "Назад", en: "Previous" },
  showHand: { kk: "Камераға қолыңызды көрсетіңіз", ru: "Покажите руку камере", en: "Show your hand to the camera" },
  privacy: { kk: "Бейне құрылғыдан шықпайды", ru: "Видео не покидает устройство", en: "Video never leaves this device" },
  loading: { kk: "Камера мен қимыл моделі жүктелуде…", ru: "Запускаем камеру и модель жестов…", en: "Starting camera and gesture model…" },
  keys: {
    kk: "Пернетақта: ← → экспонаттар · Enter — әңгіме · Esc — барлығы · L — тіл. Тінтуірмен де басуға болады.",
    ru: "Клавиатура: ← → экспонаты · Enter — рассказ · Esc — все · L — язык. Мышью тоже можно нажимать.",
    en: "Keyboard: ← → exhibits · Enter — story · Esc — all · L — language. Mouse clicks work too.",
  },
  scrollUp: { kk: "Жоғары", ru: "Выше", en: "Up" },
  scrollDown: { kk: "Төмен", ru: "Ниже", en: "Down" },
  noExhibits: { kk: "Жарияланған экспонаттар жоқ", ru: "Нет опубликованных экспонатов", en: "No published exhibits yet" },
} satisfies Record<string, L>;

export type CameraError = "denied" | "no-camera" | "busy" | "insecure" | "model" | "unknown";
export const CAMERA_ERROR: Record<CameraError, L> = {
  denied: { kk: "Камераға рұқсат берілмеді.", ru: "Доступ к камере запрещён.", en: "Camera access was denied." },
  "no-camera": { kk: "Камера табылмады.", ru: "Камера не найдена.", en: "No camera found." },
  busy: { kk: "Камераны басқа бағдарлама қолданып тұр.", ru: "Камера занята другой программой.", en: "The camera is busy in another app." },
  insecure: {
    kk: "Камера тек HTTPS немесе localhost арқылы жұмыс істейді.",
    ru: "Камера работает только по HTTPS или на localhost.",
    en: "The camera only works over HTTPS or on localhost.",
  },
  model: {
    kk: "Қимыл моделі жүктелмеді (интернет бар ма?).",
    ru: "Не удалось загрузить модель жестов (есть ли интернет?).",
    en: "The gesture model failed to load (are you online?).",
  },
  unknown: { kk: "Камера іске қосылмады.", ru: "Камера не запустилась.", en: "The camera could not start." },
};

export type ToastKind = "next" | "prev" | "open" | "overview" | "storyOpen" | "storyClose" | "lang" | "quizUp" | "quizDown";
export const TOAST: Record<ToastKind, { icon: string; text: L }> = {
  next: { icon: "→", text: { kk: "Келесі экспонат", ru: "Следующий экспонат", en: "Next exhibit" } },
  prev: { icon: "←", text: { kk: "Алдыңғы экспонат", ru: "Предыдущий экспонат", en: "Previous exhibit" } },
  open: { icon: "🏛", text: { kk: "Экспонат ашылды", ru: "Открываем экспонат", en: "Opening exhibit" } },
  overview: { icon: "✊", text: { kk: "Барлық экспонаттар", ru: "Все экспонаты", en: "All exhibits" } },
  storyOpen: { icon: "🖐", text: { kk: "Әңгіме ашылды", ru: "Рассказ открыт", en: "Story opened" } },
  storyClose: { icon: "🖐", text: { kk: "Әңгіме жабылды", ru: "Рассказ закрыт", en: "Story closed" } },
  lang: { icon: "✌️", text: { kk: "Қазақша", ru: "Русский", en: "English" } },
  quizUp: { icon: "👍", text: { kk: "Жауап: иә · викторина жақында", ru: "Ответ: да · квиз скоро", en: "Answer: yes · quiz coming soon" } },
  quizDown: { icon: "👎", text: { kk: "Жауап: жоқ · викторина жақында", ru: "Ответ: нет · квиз скоро", en: "Answer: no · quiz coming soon" } },
};

export const GESTURE_NAME: Record<CannedGesture, { icon: string; text: L }> = {
  None: { icon: "·", text: { kk: "Қимыл жоқ", ru: "Нет жеста", en: "No gesture" } },
  Open_Palm: { icon: "🖐", text: { kk: "Ашық алақан", ru: "Открытая ладонь", en: "Open palm" } },
  Closed_Fist: { icon: "✊", text: { kk: "Жұдырық", ru: "Кулак", en: "Fist" } },
  Pointing_Up: { icon: "☝️", text: { kk: "Сұқ саусақ", ru: "Указательный палец", en: "Pointing" } },
  Victory: { icon: "✌️", text: { kk: "Жеңіс белгісі", ru: "Знак победы", en: "Victory" } },
  Thumb_Up: { icon: "👍", text: { kk: "Бас бармақ жоғары", ru: "Палец вверх", en: "Thumb up" } },
  Thumb_Down: { icon: "👎", text: { kk: "Бас бармақ төмен", ru: "Палец вниз", en: "Thumb down" } },
  ILoveYou: { icon: "🤟", text: { kk: "🤟", ru: "🤟", en: "🤟" } },
};

export const LEGEND: { icon: string; text: L }[] = [
  {
    icon: "👋",
    text: { kk: "Алақанмен сілтеу ← →: келесі / алдыңғы", ru: "Взмах ладонью ← →: следующий / предыдущий", en: "Swipe palm ← →: next / previous" },
  },
  {
    icon: "☝️",
    text: { kk: "Сұқ саусақ: курсор, 1,5 с ұстау = басу", ru: "Указательный: курсор, 1,5 с = нажатие", en: "Point: cursor, hold 1.5 s = click" },
  },
  { icon: "🖐", text: { kk: "Алақанды ұстау: әңгіме", ru: "Держать ладонь: рассказ", en: "Hold open palm: story" } },
  { icon: "✌️", text: { kk: "Тілді ауыстыру", ru: "Сменить язык", en: "Change language" } },
  { icon: "✊", text: { kk: "Жұдырық: барлық экспонаттар", ru: "Кулак: все экспонаты", en: "Fist: all exhibits" } },
  { icon: "👍👎", text: { kk: "Викторина жауабы (жақында)", ru: "Ответ в квизе (скоро)", en: "Quiz answer (coming soon)" } },
];
