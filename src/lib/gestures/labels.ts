// Kiosk UI strings (kk / ru / en). Kept in the kiosk area instead of the shared dictionary so parallel branches do not conflict at the end of `dict`.
import type { Lang } from "@/lib/i18n/locales";
import type { CannedGesture } from "@/lib/gestures/interpreter";

type L = Record<Lang, string>;

/** Names of the inline SVG glyphs drawn by src/components/kiosk/Glyph.tsx (no emoji as icons). */
export type Glyph =
  | "swipe" | "point" | "palm" | "victory" | "fist" | "thumbUp" | "thumbDown"
  | "loveYou" | "none" | "next" | "prev" | "open" | "grid";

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
  waveToBegin: { kk: "Бастау үшін қол бұлғаңыз", ru: "Помашите рукой, чтобы начать", en: "Wave to begin" },
  pressToBegin: { kk: "Бастау үшін кез келген пернені басыңыз", ru: "Нажмите любую клавишу, чтобы начать", en: "Press any key to begin" },
  cameraStarting: { kk: "Камера іске қосылуда…", ru: "Запускаем камеру…", en: "Starting camera…" },
  cameraAllow: {
    kk: "Браузер сұраса, камераға рұқсат беріңіз",
    ru: "Если браузер спросит, разрешите камеру",
    en: "If the browser asks, allow the camera",
  },
  cameraFix: {
    kk: "Мекенжай жолындағы камера белгішесін басып, рұқсат беріңіз де, бетті жаңартыңыз.",
    ru: "Нажмите значок камеры в адресной строке, разрешите доступ и обновите страницу.",
    en: "Click the camera icon in the address bar, allow access and reload the page.",
  },
  meanwhile: { kk: "Әзірге пернетақта мен тінтуір жұмыс істейді", ru: "Пока работают клавиатура и мышь", en: "Keyboard and mouse work meanwhile" },
  keyExhibits: { kk: "экспонаттар", ru: "экспонаты", en: "exhibits" },
  keyStory: { kk: "әңгіме", ru: "рассказ", en: "story" },
  keyAll: { kk: "барлығы", ru: "все", en: "all" },
  keyLang: { kk: "тіл", ru: "язык", en: "language" },
  phoneTitle: { kk: "Телефонда жалғастыру", ru: "Продолжить на телефоне", en: "Continue on your phone" },
  phoneHint: {
    kk: "Телефон камерасын QR-ға бағыттаңыз: әңгіме сізбен бірге кетеді",
    ru: "Наведите камеру телефона на QR — рассказ уйдёт с вами",
    en: "Point your phone camera at the code to take this story with you",
  },
  phoneLocal: {
    kk: "Телефон localhost ашпайды: PUBLIC_BASE_URL орнатыңыз",
    ru: "Телефон не откроет localhost: задайте PUBLIC_BASE_URL",
    en: "Phones cannot open localhost: set PUBLIC_BASE_URL",
  },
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
export const TOAST: Record<ToastKind, { icon: Glyph; text: L }> = {
  next: { icon: "next", text: { kk: "Келесі экспонат", ru: "Следующий экспонат", en: "Next exhibit" } },
  prev: { icon: "prev", text: { kk: "Алдыңғы экспонат", ru: "Предыдущий экспонат", en: "Previous exhibit" } },
  open: { icon: "open", text: { kk: "Экспонат ашылды", ru: "Открываем экспонат", en: "Opening exhibit" } },
  overview: { icon: "fist", text: { kk: "Барлық экспонаттар", ru: "Все экспонаты", en: "All exhibits" } },
  storyOpen: { icon: "palm", text: { kk: "Әңгіме ашылды", ru: "Рассказ открыт", en: "Story opened" } },
  storyClose: { icon: "palm", text: { kk: "Әңгіме жабылды", ru: "Рассказ закрыт", en: "Story closed" } },
  lang: { icon: "victory", text: { kk: "Қазақша", ru: "Русский", en: "English" } },
  quizUp: { icon: "thumbUp", text: { kk: "Жауап: иә · викторина жақында", ru: "Ответ: да · квиз скоро", en: "Answer: yes · quiz coming soon" } },
  quizDown: { icon: "thumbDown", text: { kk: "Жауап: жоқ · викторина жақында", ru: "Ответ: нет · квиз скоро", en: "Answer: no · quiz coming soon" } },
};

export const GESTURE_NAME: Record<CannedGesture, { icon: Glyph; text: L }> = {
  None: { icon: "none", text: { kk: "Қимыл жоқ", ru: "Нет жеста", en: "No gesture" } },
  Open_Palm: { icon: "palm", text: { kk: "Ашық алақан", ru: "Открытая ладонь", en: "Open palm" } },
  Closed_Fist: { icon: "fist", text: { kk: "Жұдырық", ru: "Кулак", en: "Fist" } },
  Pointing_Up: { icon: "point", text: { kk: "Сұқ саусақ", ru: "Указательный палец", en: "Pointing" } },
  Victory: { icon: "victory", text: { kk: "Жеңіс белгісі", ru: "Знак победы", en: "Victory" } },
  Thumb_Up: { icon: "thumbUp", text: { kk: "Бас бармақ жоғары", ru: "Палец вверх", en: "Thumb up" } },
  Thumb_Down: { icon: "thumbDown", text: { kk: "Бас бармақ төмен", ru: "Палец вниз", en: "Thumb down" } },
  ILoveYou: { icon: "loveYou", text: { kk: "«Сүйемін» белгісі", ru: "Жест «люблю»", en: "“I love you” sign" } },
};

// Thumbs up/down (quiz answers) stay out of the legend until the kiosk has a quiz: no placeholders.
export const LEGEND: { icon: Glyph; text: L }[] = [
  {
    icon: "swipe",
    text: { kk: "Алақанмен сілтеу ← →: келесі / алдыңғы", ru: "Взмах ладонью ← →: следующий / предыдущий", en: "Swipe palm ← →: next / previous" },
  },
  {
    icon: "point",
    text: { kk: "Сұқ саусақ: курсор, 1,5 с ұстау = басу", ru: "Указательный: курсор, 1,5 с = нажатие", en: "Point: cursor, hold 1.5 s = click" },
  },
  { icon: "palm", text: { kk: "Алақанды ұстау: әңгіме", ru: "Держать ладонь: рассказ", en: "Hold open palm: story" } },
  { icon: "victory", text: { kk: "Тілді ауыстыру", ru: "Сменить язык", en: "Change language" } },
  { icon: "fist", text: { kk: "Жұдырық: барлық экспонаттар", ru: "Кулак: все экспонаты", en: "Fist: all exhibits" } },
];
