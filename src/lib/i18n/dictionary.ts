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
  heroEyebrow: { kk: "Қазақстан мұрасы · цифрлық музей", ru: "Наследие Казахстана · цифровой музей", en: "Kazakhstan's heritage · digital museum" },
  heroTitle: { kk: "Тарихты тыңда", ru: "Услышь историю", en: "Hear history" },
  heroLead: {
    kk: "Экспонат жанындағы QR-ды сканерлеңіз: тарихын өз тіліңізде оқыңыз, тыңдаңыз және гидтен сұраңыз. Қосымша орнатудың қажеті жоқ.",
    ru: "Отсканируйте QR рядом с экспонатом: читайте и слушайте его историю на своём языке и задавайте вопросы гиду. Без установки приложения.",
    en: "Scan the QR next to an exhibit to read and hear its story in your language and ask the guide. No app to install.",
  },
  ctaExplore: { kk: "Коллекцияны ашу", ru: "Смотреть коллекцию", en: "Explore the collection" },
  ctaHow: { kk: "Қалай жұмыс істейді", ru: "Как это работает", en: "How it works" },
  catAll: { kk: "Барлығы", ru: "Все", en: "All" },
  catMonument: { kk: "Ескерткіштер", ru: "Памятники", en: "Monuments" },
  catBatyr: { kk: "Батырлар", ru: "Батыры", en: "Batyrs" },
  catNature: { kk: "Табиғат", ru: "Природа", en: "Nature" },
  catArtifact: { kk: "Жәдігерлер", ru: "Артефакты", en: "Artifacts" },
  step1Title: { kk: "Сканерлеңіз", ru: "Сканируйте", en: "Scan" },
  step1Body: {
    kk: "Экспонат жанындағы QR-ды телефон камерасымен ашыңыз.",
    ru: "Наведите камеру телефона на QR рядом с экспонатом.",
    en: "Point your phone camera at the QR next to the exhibit.",
  },
  step2Title: { kk: "Тыңдаңыз", ru: "Слушайте", en: "Listen" },
  step2Body: {
    kk: "Тарихын қазақ, орыс не ағылшын тілінде оқыңыз немесе тыңдаңыз.",
    ru: "Читайте или слушайте историю на казахском, русском или английском.",
    en: "Read or listen to the story in Kazakh, Russian or English.",
  },
  step3Title: { kk: "Сұраңыз", ru: "Спросите", en: "Ask" },
  step3Body: {
    kk: "ИИ-гид тек музей деректеріне сүйеніп жауап береді және әр деректің дереккөзін көрсетеді.",
    ru: "ИИ-гид отвечает только по данным музея и показывает источник каждого факта.",
    en: "The AI guide answers only from the museum's data and shows the source of every fact.",
  },
  forMuseums: { kk: "Музейлерге", ru: "Для музеев", en: "For museums" },
  forMuseumsBody: {
    kk: "Экспонатты телефонмен бірнеше минутта цифрландырыңыз: фото, түгендеу карточкасы, аударма және QR-этикетка.",
    ru: "Оцифруйте экспонат с телефона за пару минут: фото, инвентарная карточка, перевод и QR-этикетка.",
    en: "Digitize an exhibit from a phone in minutes: photo, inventory card, translation and a QR label.",
  },
  startDigitizing: { kk: "Цифрландыруды бастау", ru: "Начать оцифровку", en: "Start digitizing" },
  gestureKiosk: { kk: "Жест киоскі", ru: "Киоск с жестами", en: "Gesture kiosk" },
  curatorAdmin: { kk: "Куратор кабинеті", ru: "Кабинет куратора", en: "Curator admin" },
  exhibitsCount: { kk: "экспонат", ru: "экспонатов", en: "exhibits" },
  // Live portrait (/live/<id>)
  liveEyebrow: { kk: "Тірі портрет", ru: "Живой портрет", en: "Live portrait" },
  liveDragToReveal: { kk: "Сүйреп ашыңыз", ru: "Проведите и откройте", en: "Drag to reveal" },
  liveHint: {
    kk: "Суреттің үстінен сипап өтіңіз: астынан ИИ-реконструкция көрінеді",
    ru: "Проведите по картине: под ней проступит ИИ-реконструкция",
    en: "Drag across the painting to uncover the AI reconstruction underneath",
  },
  liveShow: { kk: "Көрсету", ru: "Показать", en: "Show" },
  liveHide: { kk: "Жасыру", ru: "Скрыть", en: "Hide" },
  liveAiLabel: { kk: "ИИ-реконструкция, тарихи құжат емес", ru: "ИИ-реконструкция, не исторический документ", en: "AI reconstruction, not a historical record" },
  livePainting: { kk: "Сурет", ru: "Картина", en: "Painting" },
  liveReconstruction: { kk: "ИИ-реконструкция", ru: "ИИ-реконструкция", en: "AI reconstruction" },
  liveSlider: {
    kk: "Сурет пен ИИ-реконструкция арасындағы жүгірткі",
    ru: "Ползунок между картиной и ИИ-реконструкцией",
    en: "Slider between the painting and the AI reconstruction",
  },
  liveHealNote: {
    kk: "Бірнеше секундтан кейін сурет қайта жабылады",
    ru: "Через несколько секунд картина снова закроется",
    en: "The painting closes again after a few seconds",
  },
  liveNotFound: { kk: "Портрет табылмады", ru: "Портрет не найден", en: "Portrait not found" },
  // Visitor card (ui-fix/immersive-experience, builder "card")
  //   keeps "30 s" on one line when the label wraps.
  essentials30: { kk: "30 секундта ең бастысы", ru: "Главное за 30 секунд", en: "The essentials in 30 s" },
  originalMuseumText: { kk: "Музейдің түпнұсқа мәтіні", ru: "Оригинальный текст музея", en: "Original museum text" },
  originalWikipediaText: { kk: "Түпнұсқа мәтін · Уикипедия", ru: "Исходный текст · Википедия", en: "Original text · Wikipedia" },
  originalText: { kk: "Түпнұсқа мәтін", ru: "Исходный текст", en: "Original text" },
  readFull: { kk: "Толық мәтінді оқу", ru: "Читать полностью", en: "Read the full text" },
  nextObject: { kk: "Келесі нысан", ru: "Следующий объект", en: "Next object" },
  textSize: { kk: "Мәтін өлшемі", ru: "Размер текста", en: "Text size" },
  textSizeM: { kk: "Қалыпты", ru: "Обычный", en: "Normal" },
  textSizeL: { kk: "Ірі", ru: "Крупный", en: "Large" },
  textSizeXl: { kk: "Өте ірі", ru: "Очень крупный", en: "Extra large" },
  liveOpen: { kk: "Портретті жандандыру", ru: "Оживить портрет", en: "Bring the portrait to life" },
  liveTeaser: {
    kk: "Суреттің үстінен сипап өтіңіз: астынан Абылай ханның ИИ-реконструкциясы көрінеді.",
    ru: "Проведите по картине: под ней проступит ИИ-реконструкция Абылай хана.",
    en: "Drag across the painting to uncover an AI reconstruction of Abylai Khan.",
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
