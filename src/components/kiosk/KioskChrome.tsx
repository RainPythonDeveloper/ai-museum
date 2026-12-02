"use client";
import Link from "next/link";
// Always-on chrome around the kiosk content: top bar, "Dynamic Island" HUD, gesture dock, camera badge.
import { useEffect, useState, useSyncExternalStore, type JSX, type ReactNode, type RefObject } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import {
  BookOpen,
  BookX,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Hand,
  HandFist,
  HandGrab,
  Keyboard,
  Landmark,
  Languages,
  LayoutGrid,
  LoaderCircle,
  Maximize,
  Maximize2,
  Minimize,
  Footprints,
  History,
  Move,
  MoveHorizontal,
  MoveVertical,
  Pointer,
  ScanLine,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { LANGS, LANG_LABEL, type Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/dictionary";
import { CAMERA_ERROR, GESTURE_NAME, K, TOAST, type ToastKind } from "@/lib/gestures/labels";
import type { CannedGesture } from "@/lib/gestures/interpreter";
import type { TrackingStatus } from "@/components/kiosk/useHandTracking";
import type { InputMode } from "@/lib/gestures/kiosk-state";
import { EASE_OUT, GLASS, GLASS_DARK, SPRING, SPRING_SNAPPY, type Dispatch, type HudState } from "@/components/kiosk/kiosk-ui";

type View = "attract" | "overview" | "exhibit" | "journey";

const L = {
  select: { kk: "Таңдау", ru: "Выбор", en: "Select" },
  handSeen: { kk: "Қол көрінді", ru: "Рука видна", en: "Hand detected" },
  noHand: { kk: "Қол көрінбейді", ru: "Руки не видно", en: "No hand in view" },
  language: { kk: "Тіл", ru: "Язык", en: "Language" },
  exitFullscreen: { kk: "Толық экраннан шығу", ru: "Выйти из полноэкранного режима", en: "Exit full screen" },
  position: { kk: "Экспонат", ru: "Экспонат", en: "Exhibit" },
  camera: { kk: "Камера", ru: "Камера", en: "Camera" },
  gestureHints: { kk: "Қимыл кеңестері", ru: "Подсказки по жестам", en: "Gesture hints" },
  dragBrowse: { kk: "Шымшып сүйреңіз: шолу", ru: "Щипок и тяните: листать", en: "Pinch & drag to browse" },
  pinchOpen: { kk: "Шымшу: ашу", ru: "Щипок: открыть", en: "Pinch to open" },
  wave: { kk: "Алақанмен сілтеу ← →", ru: "Взмах ладонью ← →", en: "Wave palm ← →" },
  victoryLang: { kk: "Екі саусақ: тіл", ru: "Два пальца: язык", en: "Victory: language" },
  pinchButton: { kk: "Батырманы шымшыңыз", ru: "Щипок по кнопке", en: "Pinch a button" },
  waveNext: { kk: "Алақанмен сілтеу ← →: келесі", ru: "Взмах ладонью ← →: далее", en: "Wave palm ← →: next" },
  fistAll: { kk: "Жұдырық: барлық экспонаттар", ru: "Кулак: все экспонаты", en: "Fist: all exhibits" },
  dragScroll: { kk: "Шымшып сүйреңіз: айналдыру", ru: "Щипок и тяните: прокрутка", en: "Pinch & drag to scroll" },
  pinchClose: { kk: "Жабу үшін ✕ шымшыңыз", ru: "Щипок по ✕: закрыть", en: "Pinch ✕ to close" },
  scrubTime: { kk: "Шымшып сүйреңіз: уақытта саяхат", ru: "Щипок и тяните: путешествие во времени", en: "Pinch & drag: travel in time" },
  waveEra: { kk: "Алақанмен сілтеу ← →: дәуір", ru: "Взмах ладонью ← →: эпоха", en: "Wave palm ← →: era" },
  pinchStep: { kk: "Жарқыраған нүктені шымшыңыз: ішке кіру", ru: "Щипок по светящейся точке: войти", en: "Pinch a glowing point: step inside" },
  fistBack: { kk: "Жұдырық: артқа", ru: "Кулак: назад", en: "Fist: back" },
  scan: { kk: "Экспонатты телефонмен цифрландыру", ru: "Оцифровать экспонат с телефона", en: "Digitize an exhibit with a phone" },
  scanShort: { kk: "Цифрландыру", ru: "Оцифровать", en: "Digitize" },
  modeGestures: { kk: "Қимыл", ru: "Жесты", en: "Gestures" },
  modeTouch: { kk: "Түрту", ru: "Касания", en: "Touch" },
  switchToTouch: {
    kk: "Қимылды өшіріп, түртумен басқару",
    ru: "Выключить жесты и управлять касаниями",
    en: "Turn off gestures and use touch",
  },
  switchToGestures: { kk: "Қимылмен басқаруды қосу (камера)", ru: "Включить управление жестами (камера)", en: "Turn on gesture control (camera)" },
  touchSwipe: { kk: "Сырғытыңыз: шолу", ru: "Листайте пальцем", en: "Swipe to browse" },
  touchTapOpen: { kk: "Түртіңіз: ашу", ru: "Нажмите, чтобы открыть", en: "Tap to open" },
  touchSwipeNext: { kk: "← → сырғыту: келесі", ru: "Свайп ← →: следующий", en: "Swipe ← →: next" },
  touchTapButtons: { kk: "Батырмаларды түртіңіз", ru: "Нажимайте на кнопки", en: "Tap the buttons" },
  touchScroll: { kk: "Саусақпен айналдырыңыз", ru: "Прокручивайте пальцем", en: "Scroll with your finger" },
  touchEras: { kk: "Жылды түртіңіз немесе сырғытыңыз", ru: "Нажмите год или свайп ← →", en: "Tap a year or swipe ← →" },
  touchStep: { kk: "Жарқыраған нүктені түртіңіз", ru: "Нажмите на светящуюся точку", en: "Tap a glowing point" },
  journeyKeys: {
    kk: "← → дәуірлер · Esc артқа · L тіл",
    ru: "← → эпохи · Esc назад · L язык",
    en: "← → eras · Esc back · L language",
  },
  keys: {
    kk: "← → шолу · Enter ашу · Esc артқа · L тіл",
    ru: "← → листать · Enter открыть · Esc назад · L язык",
    en: "← → browse · Enter open · Esc back · L language",
  },
} satisfies Record<string, Record<Lang, string>>;

const GESTURE_ICON: Record<CannedGesture, LucideIcon> = {
  None: Hand,
  Open_Palm: Hand,
  Closed_Fist: HandFist,
  Pointing_Up: Pointer,
  Victory: Languages,
  Thumb_Up: ThumbsUp,
  Thumb_Down: ThumbsDown,
  ILoveYou: Hand,
};

const NOTICE_ICON: Record<ToastKind, LucideIcon> = {
  next: ChevronRight,
  prev: ChevronLeft,
  open: Maximize2,
  overview: LayoutGrid,
  storyOpen: BookOpen,
  storyClose: BookX,
  lang: Languages,
  quizUp: ThumbsUp,
  quizDown: ThumbsDown,
  inputGestures: Hand,
  inputTouch: Pointer,
};

const NOTICE_MS = 1600;
/** Every hand-operated control is at least 64 px tall and grows on big walls. */
const CONTROL_H = "h-[clamp(4rem,4.2vw,5.5rem)]";
/** Camera badge width. The dock classes repeat this clamp literally (Tailwind cannot see interpolated classes) to keep clear of the badge. */
const CAM_W = "clamp(160px,14vw,280px)";

// ------------------------------------------------------------------------------------------------
// Top bar

export function TopBar({
  lang,
  view,
  position,
  input = "gestures",
  dispatch,
  extra,
}: {
  lang: Lang;
  view: View;
  position: { index: number; count: number };
  input?: InputMode;
  dispatch: Dispatch;
  /** Extra controls before the toggles on the right (the audio guide pill). */
  extra?: ReactNode;
}): JSX.Element | null {
  if (view === "attract" || view === "journey") return null; // the journey owns the top of the screen
  return (
    <motion.header
      initial={{ y: -32, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={SPRING}
      className="pointer-events-none absolute inset-x-0 top-0 z-30 flex min-h-24 items-center justify-between gap-3 bg-gradient-to-b from-black/50 via-black/20 to-transparent px-[max(1rem,3vw)] py-[clamp(0.75rem,1.2vw,1.5rem)]"
    >
      <div className="pointer-events-auto flex min-w-0 items-center gap-[clamp(0.75rem,1.2vw,1.5rem)]">
        <BrandMark />
        <AnimatePresence initial={false}>
          {view === "exhibit" && (
            <motion.div
              key="back"
              initial={{ opacity: 0, x: -16, filter: "blur(6px)" }}
              animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, x: -16, filter: "blur(6px)" }}
              transition={SPRING_SNAPPY}
              className="flex items-center gap-[clamp(0.75rem,1.2vw,1.5rem)]"
            >
              <button
                type="button"
                data-dwell
                aria-label={t("allExhibits", lang)}
                onClick={() => dispatch({ type: "overview" })}
                className={`${GLASS} ${CONTROL_H} flex min-w-16 items-center justify-center gap-2 rounded-full px-[clamp(1rem,1.4vw,1.75rem)] text-[clamp(0.95rem,1.1vw,1.35rem)] font-medium tracking-[-0.01em] text-white transition-colors duration-200 hover:bg-white/20`}
              >
                <ChevronLeft aria-hidden className="h-[1.35em] w-[1.35em] shrink-0" strokeWidth={2.25} />
                <span className="hidden sm:inline">{t("allExhibits", lang)}</span>
              </button>
              <Counter lang={lang} index={position.index} count={position.count} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="pointer-events-auto flex shrink-0 items-center gap-[clamp(0.5rem,0.8vw,1rem)]">
        {extra}
        {view === "overview" && <ScanLink lang={lang} />}
        <InputToggle lang={lang} input={input} dispatch={dispatch} />
        <LanguageSwitch lang={lang} dispatch={dispatch} />
        <FullscreenToggle lang={lang} />
      </div>
    </motion.header>
  );
}

/** The curator's entry: digitize a new exhibit from a phone (/scan). Only on the collection overview. */
function ScanLink({ lang }: { lang: Lang }) {
  return (
    <Link
      href="/scan"
      data-dwell
      aria-label={L.scan[lang]}
      title={L.scan[lang]}
      className={`${GLASS} ${CONTROL_H} flex min-w-[clamp(4rem,4.2vw,5.5rem)] items-center justify-center gap-[0.55em] rounded-full px-[clamp(1rem,1.3vw,1.6rem)] text-[clamp(0.9rem,1vw,1.2rem)] font-semibold tracking-[-0.01em] text-white transition-colors duration-200 hover:bg-white/20`}
    >
      <ScanLine aria-hidden className="size-[1.45em]" strokeWidth={2} />
      <span className="hidden xl:inline">{L.scanShort[lang]}</span>
    </Link>
  );
}

function BrandMark() {
  return (
    <div className="hidden shrink-0 items-center gap-3 sm:flex">
      <span
        aria-hidden
        className="grid size-[clamp(2.75rem,3.2vw,4rem)] place-items-center rounded-[0.9rem] bg-gradient-to-br from-gold to-[#8f6619] shadow-[0_4px_16px_rgba(184,135,42,0.35)] ring-1 ring-white/20"
      >
        <Landmark className="h-1/2 w-1/2 text-white" strokeWidth={2} />
      </span>
      <span className="hidden font-serif text-[clamp(1.1rem,1.5vw,1.85rem)] font-semibold tracking-[-0.01em] text-white md:inline">
        AI Museum
      </span>
    </div>
  );
}

function Counter({ lang, index, count }: { lang: Lang; index: number; count: number }) {
  return (
    <span
      aria-label={`${L.position[lang]} ${index + 1} / ${count}`}
      className="hidden items-baseline gap-1 text-[clamp(0.95rem,1.1vw,1.35rem)] font-medium tracking-[-0.01em] text-white/70 tabular-nums sm:inline-flex"
    >
      <span aria-hidden className="relative inline-flex overflow-hidden text-white">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={index}
            initial={{ y: "70%", opacity: 0, filter: "blur(4px)" }}
            animate={{ y: "0%", opacity: 1, filter: "blur(0px)" }}
            exit={{ y: "-70%", opacity: 0, filter: "blur(4px)" }}
            transition={SPRING_SNAPPY}
            className="inline-block"
          >
            {index + 1}
          </motion.span>
        </AnimatePresence>
      </span>
      <span aria-hidden className="text-white/40">/</span>
      <span aria-hidden>{count}</span>
    </span>
  );
}

function LanguageSwitch({ lang, dispatch }: { lang: Lang; dispatch: Dispatch }) {
  return (
    <LayoutGroup id="kiosk-lang">
      <nav aria-label={L.language[lang]} className={`${GLASS} flex items-center gap-0.5 rounded-full p-1`}>
        {LANGS.map((l) => {
          const active = l === lang;
          return (
            <button
              key={l}
              type="button"
              data-dwell
              lang={l}
              aria-pressed={active}
              onClick={() => dispatch({ type: "lang", lang: l })}
              className={`relative ${CONTROL_H} min-w-[clamp(3.5rem,5vw,6rem)] rounded-full px-[clamp(0.75rem,1vw,1.25rem)] text-[clamp(0.85rem,1vw,1.2rem)] font-semibold tracking-[0.02em] transition-colors duration-200 ${
                active ? "text-lapis" : "text-white/80 hover:text-white"
              }`}
            >
              {active && (
                <motion.span
                  layoutId="kiosk-lang-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.25)]"
                  style={{ borderRadius: 999 }}
                />
              )}
              <span className="relative">{LANG_LABEL[l]}</span>
            </button>
          );
        })}
      </nav>
    </LayoutGroup>
  );
}

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/**
 * Gestures ⇄ touch, like a Control Center toggle: glass when gestures drive the kiosk, solid white when
 * the camera is off and the screen is used by touch. The icon morphs, the label slides (hidden on phones).
 */
export function InputToggle({
  lang,
  input,
  dispatch,
  compact = false,
}: {
  lang: Lang;
  input: InputMode;
  dispatch: Dispatch;
  /** Visitor-site top bar size (44 px) instead of the big-screen size. Same behaviour and look. */
  compact?: boolean;
}) {
  const touchOn = input === "touch";
  const label = touchOn ? L.modeTouch[lang] : L.modeGestures[lang];
  const action = touchOn ? L.switchToGestures[lang] : L.switchToTouch[lang];
  return (
    <motion.button
      type="button"
      data-dwell
      layout
      transition={SPRING_SNAPPY}
      aria-label={action}
      aria-pressed={touchOn}
      title={action}
      onClick={() => dispatch({ type: "input" })}
      style={{ borderRadius: 999 }}
      className={`${compact ? "h-11 min-w-11 px-3.5 text-sm" : `${CONTROL_H} min-w-[clamp(4rem,4.2vw,5.5rem)] px-[clamp(1rem,1.3vw,1.6rem)] text-[clamp(0.9rem,1vw,1.2rem)]`} flex items-center justify-center gap-[0.55em] font-semibold tracking-[-0.01em] transition-colors duration-300 ${
        touchOn ? "bg-white text-lapis shadow-[0_8px_28px_rgba(255,255,255,0.18)]" : `${GLASS} text-white hover:bg-white/20`
      }`}
    >
      <span className="relative grid size-[1.45em] place-items-center" aria-hidden>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={touchOn ? "touch" : "gestures"}
            className="absolute inset-0 grid place-items-center"
            initial={{ opacity: 0, scale: 0.5, rotate: touchOn ? -30 : 30, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.5, rotate: touchOn ? 30 : -30, filter: "blur(4px)" }}
            transition={SPRING_SNAPPY}
          >
            {touchOn ? <Pointer className="size-full" strokeWidth={2} /> : <Hand className="size-full" strokeWidth={2} />}
          </motion.span>
        </AnimatePresence>
      </span>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={label}
          className={compact ? "whitespace-nowrap" : "hidden whitespace-nowrap md:inline"}
          initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
          transition={{ duration: 0.25, ease: EASE_OUT }}
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

function FullscreenToggle({ lang }: { lang: Lang }) {
  const isFull = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement !== null,
    () => false,
  );
  const toggle = () => {
    const request = isFull ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    request.catch((e: unknown) => console.warn("[kiosk] fullscreen:", e));
  };
  const Icon = isFull ? Minimize : Maximize;
  const label = isFull ? L.exitFullscreen[lang] : K.fullscreen[lang];
  return (
    <button
      type="button"
      data-dwell
      aria-label={label}
      title={label}
      onClick={toggle}
      className={`${GLASS} ${CONTROL_H} hidden aspect-square place-items-center rounded-full text-white transition-colors duration-200 hover:bg-white/20 sm:grid`}
    >
      <Icon aria-hidden className="h-[38%] w-[38%]" strokeWidth={2} />
    </button>
  );
}

// ------------------------------------------------------------------------------------------------
// HUD pill ("Dynamic Island")

type HudView =
  | { key: string; kind: "notice"; Icon: LucideIcon; text: string }
  | { key: string; kind: "hold"; Icon: LucideIcon; text: string }
  | { key: string; kind: "live"; Icon: LucideIcon; text: string }
  | { key: "idle"; kind: "idle" };

export function HudPill({
  lang,
  hud,
  notice,
  touch = false,
}: {
  lang: Lang;
  hud: HudState;
  notice: { kind: ToastKind; seq: number } | null;
  /** Touch mode: there is no hand to show, so the pill appears only for notices. */
  touch?: boolean;
}): JSX.Element {
  const seq = notice?.seq;
  const [expiredSeq, setExpiredSeq] = useState<number | null>(null);
  useEffect(() => {
    if (seq === undefined) return;
    const id = setTimeout(() => setExpiredSeq(seq), NOTICE_MS);
    return () => clearTimeout(id);
  }, [seq]);

  const active = notice && notice.seq !== expiredSeq ? notice : null;
  const view = hudView(lang, hud, active);
  const hidden = touch && !active;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute inset-x-0 top-[calc(6rem+0.5rem)] z-40 flex justify-center px-4 md:top-5"
    >
      <motion.div
        layout
        transition={SPRING_SNAPPY}
        animate={{ opacity: hidden ? 0 : 1, scale: hidden ? 0.7 : 1 }}
        style={{ borderRadius: 999 }}
        className={`flex items-center overflow-hidden border border-white/10 bg-black/80 text-white shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-2xl backdrop-saturate-150 ${
          view.kind === "idle"
            ? "h-[clamp(2.75rem,3.2vw,3.75rem)] px-[clamp(0.9rem,1.1vw,1.4rem)]"
            : view.kind === "notice"
              ? "h-[clamp(3.25rem,4vw,4.75rem)] px-[clamp(1.25rem,1.8vw,2.25rem)]"
              : "h-[clamp(3rem,3.6vw,4.25rem)] px-[clamp(1rem,1.4vw,1.75rem)]"
        }`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={view.key}
            layout="position"
            initial={{ opacity: 0, scale: 0.85, filter: "blur(8px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.85, filter: "blur(8px)" }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
            className="flex items-center gap-[clamp(0.5rem,0.7vw,0.9rem)] whitespace-nowrap"
          >
            <HudContent view={view} holdProgress={hud.holdProgress} lang={lang} />
          </motion.div>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function hudView(lang: Lang, hud: HudState, notice: { kind: ToastKind; seq: number } | null): HudView {
  if (notice) {
    return { key: `notice-${notice.seq}`, kind: "notice", Icon: NOTICE_ICON[notice.kind], text: TOAST[notice.kind].text[lang] };
  }
  if (!hud.hand) return { key: "idle", kind: "idle" };
  if (hud.hold && hud.holdProgress > 0) {
    return { key: `hold-${hud.hold}`, kind: "hold", Icon: GESTURE_ICON[hud.hold], text: GESTURE_NAME[hud.hold].text[lang] };
  }
  if (hud.pinching) return { key: "pinch", kind: "live", Icon: HandGrab, text: L.select[lang] };
  if (hud.pointing) return { key: "point", kind: "live", Icon: Pointer, text: GESTURE_NAME.Pointing_Up.text[lang] };
  return { key: `hand-${hud.gesture}`, kind: "live", Icon: GESTURE_ICON[hud.gesture], text: L.handSeen[lang] };
}

const HUD_TEXT = "text-[clamp(0.95rem,1.15vw,1.4rem)] font-medium tracking-[-0.015em]";
const HUD_ICON = "size-[clamp(1.1rem,1.4vw,1.75rem)] shrink-0";

function HudContent({ view, holdProgress, lang }: { view: HudView; holdProgress: number; lang: Lang }) {
  if (view.kind === "idle") {
    return (
      <>
        <Hand aria-hidden className={`${HUD_ICON} text-white/40`} strokeWidth={2} />
        <span className="sr-only">{L.noHand[lang]}</span>
      </>
    );
  }
  const { Icon, text } = view;
  if (view.kind === "hold") {
    return (
      <>
        <span className="relative grid size-[clamp(2rem,2.5vw,3rem)] shrink-0 place-items-center">
          <svg aria-hidden viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
            <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="3" />
            <motion.circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke="var(--gold-soft)"
              strokeWidth="3"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: Math.min(1, Math.max(0, holdProgress)) }}
              transition={{ type: "spring", stiffness: 300, damping: 40 }}
            />
          </svg>
          <Icon aria-hidden className="h-1/2 w-1/2 text-white" strokeWidth={2} />
        </span>
        <span className={HUD_TEXT}>{text}</span>
      </>
    );
  }
  const notice = view.kind === "notice";
  return (
    <>
      <span
        className={`grid shrink-0 place-items-center rounded-full ${
          notice ? "size-[clamp(2rem,2.5vw,3rem)] bg-white text-lapis" : "size-[clamp(1.75rem,2.1vw,2.6rem)] bg-white/12 text-white"
        }`}
      >
        <Icon aria-hidden className="h-[55%] w-[55%]" strokeWidth={2.25} />
      </span>
      <span className={`${HUD_TEXT} ${notice ? "text-[clamp(1.05rem,1.35vw,1.6rem)] font-semibold" : "text-white/90"}`}>{text}</span>
    </>
  );
}

// ------------------------------------------------------------------------------------------------
// Gesture dock

type Hint = { Icon: LucideIcon; text: string };
type DockContext =
  | "overview"
  | "exhibit"
  | "story"
  | "journey"
  | "keys"
  | "journeyKeys"
  | "touchOverview"
  | "touchExhibit"
  | "touchStory"
  | "touchJourney";

function dockHints(context: DockContext, lang: Lang): Hint[] {
  switch (context) {
    case "keys":
      return [{ Icon: Keyboard, text: L.keys[lang] }];
    case "journeyKeys":
      return [{ Icon: Keyboard, text: L.journeyKeys[lang] }];
    case "touchOverview":
      return [
        { Icon: MoveHorizontal, text: L.touchSwipe[lang] },
        { Icon: Pointer, text: L.touchTapOpen[lang] },
      ];
    case "touchExhibit":
      return [
        { Icon: MoveHorizontal, text: L.touchSwipeNext[lang] },
        { Icon: Pointer, text: L.touchTapButtons[lang] },
      ];
    case "touchStory":
      return [{ Icon: MoveVertical, text: L.touchScroll[lang] }];
    case "touchJourney":
      return [
        { Icon: History, text: L.touchEras[lang] },
        { Icon: Footprints, text: L.touchStep[lang] },
      ];
    case "journey":
      return [
        { Icon: MoveHorizontal, text: L.scrubTime[lang] },
        { Icon: History, text: L.waveEra[lang] },
        { Icon: Footprints, text: L.pinchStep[lang] },
        { Icon: HandFist, text: L.fistBack[lang] },
      ];
    case "overview":
      return [
        { Icon: Move, text: L.dragBrowse[lang] },
        { Icon: Pointer, text: L.pinchOpen[lang] },
        { Icon: Hand, text: L.wave[lang] },
        { Icon: Languages, text: L.victoryLang[lang] },
      ];
    case "exhibit":
      return [
        { Icon: Pointer, text: L.pinchButton[lang] },
        { Icon: Hand, text: L.waveNext[lang] },
        { Icon: HandFist, text: L.fistAll[lang] },
        { Icon: Languages, text: L.victoryLang[lang] },
      ];
    case "story":
      return [
        { Icon: MoveVertical, text: L.dragScroll[lang] },
        { Icon: X, text: L.pinchClose[lang] },
        { Icon: HandFist, text: L.fistAll[lang] },
      ];
  }
}

export function GestureDock({
  lang,
  view,
  story,
  tracking,
}: {
  lang: Lang;
  view: View;
  story: boolean;
  tracking: TrackingStatus["state"];
}): JSX.Element | null {
  if (view === "attract") return null;
  const touchMode = tracking === "off";
  const context: DockContext = touchMode
    ? view === "overview"
      ? "touchOverview"
      : view === "journey"
        ? "touchJourney"
        : story
          ? "touchStory"
          : "touchExhibit"
    : view === "journey"
      ? tracking === "error"
        ? "journeyKeys"
        : "journey"
      : tracking === "error"
        ? "keys"
        : view === "overview"
          ? "overview"
          : story
            ? "story"
            : "exhibit";
  const hints = dockHints(context, lang);
  // In the journey the bottom belongs to the timeline: the hints stand as a column on the right, above the camera badge.
  const column = view === "journey";

  return (
    <div
      className={
        column
          ? "pointer-events-none absolute right-6 bottom-[calc(clamp(160px,14vw,280px)*0.75_+_9.5rem)] z-30 flex w-[clamp(15rem,20vw,24rem)] justify-end max-md:hidden"
          : `pointer-events-none absolute inset-x-0 z-30 flex justify-center px-4 md:bottom-6 ${
              // On phones the badge is hidden without a camera, so the dock can take the bottom edge.
              tracking === "error" || touchMode ? "bottom-6" : "bottom-[calc(clamp(160px,14vw,280px)*0.75_+_5rem)]"
            }`
      }
    >
      <motion.div
        layout
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_SNAPPY}
        style={{ borderRadius: 28 }}
        aria-label={L.gestureHints[lang]}
        className={`${GLASS} max-w-[min(92vw,60rem)] overflow-hidden px-[clamp(0.75rem,1.2vw,1.5rem)] py-[clamp(0.5rem,0.8vw,0.9rem)] md:max-w-[min(60rem,calc(100vw_-_2*(clamp(160px,14vw,280px)_+_3rem)))]`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.ul
            key={`${context}-${lang}`}
            layout="position"
            initial={{ opacity: 0, y: 8, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -8, filter: "blur(8px)" }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className={
              column
                ? "flex flex-col items-start gap-[clamp(0.5rem,0.9vh,0.9rem)]"
                : "flex flex-wrap items-center justify-center gap-x-[clamp(1rem,1.8vw,2.25rem)] gap-y-2"
            }
          >
            {hints.map(({ Icon, text }) => (
              <li key={text} className="flex min-w-0 items-center gap-[clamp(0.4rem,0.6vw,0.75rem)]">
                <span className="grid size-[clamp(2rem,2.4vw,3rem)] shrink-0 place-items-center rounded-full bg-white/12 ring-1 ring-white/15 ring-inset">
                  <Icon aria-hidden className="h-1/2 w-1/2 text-white" strokeWidth={2} />
                </span>
                <span className="text-[clamp(0.8rem,1vw,1.25rem)] leading-tight font-medium tracking-[-0.01em] text-white/90">{text}</span>
              </li>
            ))}
          </motion.ul>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------------
// Camera badge

export function CameraBadge({
  lang,
  status,
  hand,
  videoRef,
  canvasRef,
}: {
  lang: Lang;
  status: TrackingStatus;
  hand: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}): JSX.Element {
  const ready = status.state === "ready";
  return (
    <motion.aside
      aria-label={L.camera[lang]}
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING}
      className={`${GLASS_DARK} pointer-events-none absolute right-6 bottom-6 z-30 overflow-hidden rounded-[1.5rem] text-white ${
        status.state === "error" ? "max-md:hidden" : ""
      }`}
      style={{ width: CAM_W }}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-black/40">
        <video
          ref={videoRef}
          muted
          playsInline
          className={`absolute inset-0 h-full w-full -scale-x-100 object-cover transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
        />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full object-cover" />

        <AnimatePresence>
          {status.state === "loading" && (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="absolute inset-0 grid place-items-center overflow-hidden bg-white/[0.04]"
            >
              <motion.span
                aria-hidden
                className="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent"
                animate={{ x: ["0%", "400%"] }}
                transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity }}
              />
              <div className="relative flex flex-col items-center gap-2 px-3 text-center">
                <LoaderCircle aria-hidden className="size-[clamp(1.25rem,1.6vw,2rem)] animate-spin text-white/80" strokeWidth={2} />
                <span className="text-[clamp(0.65rem,0.72vw,0.9rem)] leading-snug font-medium text-white/70">{K.loading[lang]}</span>
              </div>
            </motion.div>
          )}

          {status.state === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 grid place-items-center bg-gradient-to-b from-white/[0.06] to-transparent"
            >
              <span className="grid size-[clamp(2.5rem,3vw,3.75rem)] place-items-center rounded-full bg-white/10 ring-1 ring-white/15 ring-inset">
                <CameraOff aria-hidden className="h-1/2 w-1/2 text-white/80" strokeWidth={2} />
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {ready && (
          <>
            <span className="absolute top-2.5 left-2.5 flex size-3 items-center justify-center" aria-hidden>
              {hand && <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" />}
              <span
                className={`relative size-2.5 rounded-full transition-colors duration-300 ${
                  hand ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" : "bg-white/40"
                }`}
              />
            </span>
            <AnimatePresence>
              {!hand && (
                <motion.p
                  key="show-hand"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.35, ease: EASE_OUT }}
                  className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pt-6 pb-2 text-center text-[clamp(0.7rem,0.8vw,1rem)] leading-snug font-medium tracking-[-0.01em] text-white"
                >
                  {K.showHand[lang]}
                </motion.p>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

      {status.state === "error" ? (
        <div className="space-y-1.5 border-t border-white/10 px-3 py-2.5">
          <p role="alert" className="text-[clamp(0.7rem,0.8vw,1rem)] leading-snug font-medium text-white">
            {CAMERA_ERROR[status.error][lang]}
          </p>
          <p className="flex items-start gap-1.5 text-[clamp(0.6rem,0.66vw,0.85rem)] leading-snug text-white/60">
            <Keyboard aria-hidden className="mt-px size-[1.2em] shrink-0" strokeWidth={2} />
            <span>{L.keys[lang]}</span>
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 border-t border-white/10 px-3 py-2 text-[clamp(0.6rem,0.66vw,0.85rem)] leading-tight text-white/60">
          <ShieldCheck aria-hidden className="size-[1.25em] shrink-0 text-white/70" strokeWidth={2} />
          <span className="min-w-0 flex-1">{K.privacy[lang]}</span>
          {status.state === "ready" && (
            <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 font-semibold tracking-[0.06em] text-white/70 uppercase">
              {status.delegate}
            </span>
          )}
        </div>
      )}
    </motion.aside>
  );
}
