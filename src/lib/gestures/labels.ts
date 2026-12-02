// Kiosk UI strings (kk / ru / en). Kept in the kiosk area instead of the shared dictionary so parallel branches do not conflict at the end of `dict`.
import type { Lang } from "@/lib/i18n/locales";
import type { CannedGesture } from "@/lib/gestures/interpreter";

type L = Record<Lang, string>;

export const K = {
  close: { kk: "Жабу", ru: "Закрыть", en: "Close" },
  fullscreen: { kk: "Толық экран", ru: "Во весь экран", en: "Full screen" },
  next: { kk: "Келесі", ru: "Далее", en: "Next" },
  prev: { kk: "Алдыңғы", ru: "Назад", en: "Previous" },
  showHand: { kk: "Камераға қолыңызды көрсетіңіз", ru: "Покажите руку камере", en: "Show your hand to the camera" },
  privacy: { kk: "Бейне құрылғыдан шықпайды", ru: "Видео не покидает устройство", en: "Video never leaves this device" },
  loading: { kk: "Камера мен қимыл моделі жүктелуде…", ru: "Запускаем камеру и модель жестов…", en: "Starting camera and gesture model…" },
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

export type ToastKind =
  | "next"
  | "prev"
  | "open"
  | "overview"
  | "storyOpen"
  | "storyClose"
  | "lang"
  | "quizUp"
  | "quizDown"
  | "inputGestures"
  | "inputTouch";
export const TOAST: Record<ToastKind, { text: L }> = {
  next: { text: { kk: "Келесі экспонат", ru: "Следующий экспонат", en: "Next exhibit" } },
  prev: { text: { kk: "Алдыңғы экспонат", ru: "Предыдущий экспонат", en: "Previous exhibit" } },
  open: { text: { kk: "Экспонат ашылды", ru: "Открываем экспонат", en: "Opening exhibit" } },
  overview: { text: { kk: "Барлық экспонаттар", ru: "Все экспонаты", en: "All exhibits" } },
  storyOpen: { text: { kk: "Әңгіме ашылды", ru: "Рассказ открыт", en: "Story opened" } },
  storyClose: { text: { kk: "Әңгіме жабылды", ru: "Рассказ закрыт", en: "Story closed" } },
  lang: { text: { kk: "Қазақша", ru: "Русский", en: "English" } },
  quizUp: { text: { kk: "Жауап: иә · викторина жақында", ru: "Ответ: да · квиз скоро", en: "Answer: yes · quiz coming soon" } },
  quizDown: { text: { kk: "Жауап: жоқ · викторина жақында", ru: "Ответ: нет · квиз скоро", en: "Answer: no · quiz coming soon" } },
  inputGestures: { text: { kk: "Қимыл қосулы", ru: "Жесты включены", en: "Gestures on" } },
  inputTouch: { text: { kk: "Камера өшірулі", ru: "Камера выключена", en: "Camera off" } },
};

export const GESTURE_NAME: Record<CannedGesture, { text: L }> = {
  None: { text: { kk: "Қимыл жоқ", ru: "Нет жеста", en: "No gesture" } },
  Open_Palm: { text: { kk: "Ашық алақан", ru: "Открытая ладонь", en: "Open palm" } },
  Closed_Fist: { text: { kk: "Жұдырық", ru: "Кулак", en: "Fist" } },
  Pointing_Up: { text: { kk: "Сұқ саусақ", ru: "Указательный палец", en: "Pointing" } },
  Victory: { text: { kk: "Жеңіс белгісі", ru: "Знак победы", en: "Victory" } },
  Thumb_Up: { text: { kk: "Бас бармақ жоғары", ru: "Палец вверх", en: "Thumb up" } },
  Thumb_Down: { text: { kk: "Бас бармақ төмен", ru: "Палец вниз", en: "Thumb down" } },
  ILoveYou: { text: { kk: "🤟", ru: "🤟", en: "🤟" } },
};

/** Journey through time (src/components/kiosk/journey). */
export const J = {
  open: { kk: "Уақыт бойынша саяхат", ru: "Путешествие во времени", en: "Journey through time" },
  ask: { kk: "Гидтен сұрау", ru: "Спросить гида", en: "Ask the guide" },
} satisfies Record<string, L>;
