"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import { AnimatePresence, motion, useScroll, type Variants } from "motion/react";
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, History, MessageCircle, X } from "lucide-react";
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { introParagraphs } from "@/lib/gestures/kiosk-state";
import { J, K } from "@/lib/gestures/labels";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";
import {
  EASE_OUT,
  GLASS,
  GLASS_DARK,
  SPRING,
  SPRING_SOFT,
  photoLayoutId,
  type Direction,
  type Dispatch,
} from "@/components/kiosk/kiosk-ui";
import { KioskListen } from "@/components/kiosk/KioskListen";

export type StoryHandle = {
  /** Hand pinch-drag on the story. dy = TOTAL vertical displacement since the pinch started, in screen heights (positive = hand moved down → content follows the hand, i.e. scrolls up). */
  dragBy(dy: number): void;
  /** Pinch released; vy in screen heights per second → momentum scroll. */
  release(dy: number, vy: number): void;
};

type Props = {
  exhibit: Exhibit;
  lang: Lang;
  story: boolean;
  direction: Direction;
  position: { index: number; count: number };
  dispatch: Dispatch;
  storyRef?: Ref<StoryHandle>;
  /** Paragraph of the story the audio guide is reading now: highlighted and kept in view. */
  storyParagraph?: number | null;
  /** Shows the "Ask the guide" button. */
  onChat?: () => void;
  /** Show the "journey through time" button (the exhibit has one in data/journeys). */
  hasJourney?: boolean;
};

/** `slide` is false until the visitor first moves to another exhibit: the first entry belongs to the layoutId morph. */
type SlideCustom = { dir: Direction; slide: boolean };

// A hand moves far less than a finger on glass; amplify so a comfortable arm movement reads a few paragraphs.
const DRAG_GAIN = 1.6;
const MOMENTUM_TIME_CONSTANT = 0.35; // s, iOS-like decay
const MAX_FLING = 6; // screen heights per second

const SCROLL_MASK = "linear-gradient(to bottom, transparent 0, #000 3rem, #000 calc(100% - 4rem), transparent 100%)";
const NO_SCROLLBAR = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
const PAD_X = "clamp(20px, 5vw, 112px)";
const TOP_SAFE = "clamp(96px, 12vh, 140px)"; // kiosk top bar
const BOTTOM_SAFE = "clamp(128px, 16vh, 190px)"; // gesture dock + camera badge
/** The sheet sits on the right, above the camera badge (4:3 preview of CAM_W in KioskChrome + its caption). */
const SHEET_BOTTOM = "calc(clamp(160px, 14vw, 280px) * 0.75 + 8rem)";

const photoSlide: Variants = {
  enter: (c: SlideCustom) => (c.slide ? { x: `${c.dir * 14}%`, opacity: 0, scale: 1.06 } : { x: 0, opacity: 1, scale: 1 }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: { x: SPRING_SOFT, scale: SPRING_SOFT, opacity: { duration: 0.6, ease: EASE_OUT } },
  },
  exit: (c: SlideCustom) => ({
    x: `${-c.dir * 10}%`,
    opacity: 0,
    scale: 1.02,
    transition: { x: SPRING_SOFT, scale: SPRING_SOFT, opacity: { duration: 0.5, ease: EASE_OUT } },
  }),
};

// Text travels further than the photo: the parallax gives the slide its depth.
const contentSlide: Variants = {
  enter: (c: SlideCustom) => (c.slide ? { x: `${c.dir * 26}vw`, opacity: 0 } : { x: 0, opacity: 1 }),
  center: (c: SlideCustom) => ({
    x: 0,
    opacity: 1,
    transition: { ...SPRING_SOFT, staggerChildren: 0.07, delayChildren: c.slide ? 0.08 : 0.3 },
  }),
  exit: (c: SlideCustom) => ({
    x: `${-c.dir * 20}vw`,
    opacity: 0,
    filter: "blur(8px)",
    transition: { x: SPRING, opacity: { duration: 0.3, ease: EASE_OUT }, filter: { duration: 0.3 } },
  }),
};

const rise: Variants = {
  enter: { y: 28, opacity: 0, filter: "blur(10px)" },
  center: { y: 0, opacity: 1, filter: "blur(0px)", transition: SPRING_SOFT },
};

const splitParagraphs = (description: string) =>
  description
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export function ExhibitScene({
  exhibit,
  lang,
  story,
  direction,
  position,
  dispatch,
  storyRef,
  hasJourney = false,
  storyParagraph = null,
  onChat,
}: Props) {
  // Derived state, adjusted during render (React's "store info from previous renders" pattern).
  const [prevId, setPrevId] = useState(exhibit.id);
  const [navigated, setNavigated] = useState(false);
  if (prevId !== exhibit.id) {
    setPrevId(exhibit.id);
    setNavigated(true);
  }
  const custom: SlideCustom = { dir: direction, slide: navigated };

  const scrollRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const glideFrame = useRef<number | null>(null);

  const stopGlide = () => {
    if (glideFrame.current !== null) cancelAnimationFrame(glideFrame.current);
    glideFrame.current = null;
  };

  useEffect(() => stopGlide, []);

  useImperativeHandle(
    storyRef,
    () => ({
      dragBy(dy) {
        const el = scrollRef.current;
        if (!story || !el) return;
        stopGlide();
        if (dragStart.current === null) dragStart.current = el.scrollTop;
        el.scrollTop = dragStart.current - dy * window.innerHeight * DRAG_GAIN;
      },
      release(dy, vy) {
        const el = scrollRef.current;
        const start = dragStart.current;
        dragStart.current = null;
        if (!story || !el) return;
        if (start !== null) el.scrollTop = start - dy * window.innerHeight * DRAG_GAIN;
        const fling = Math.max(-MAX_FLING, Math.min(MAX_FLING, vy));
        let velocity = -fling * window.innerHeight * DRAG_GAIN; // px/s, positive = towards the end
        if (Math.abs(velocity) < 40) return;
        stopGlide();
        let last = performance.now();
        const step = (now: number) => {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          velocity *= Math.exp(-dt / MOMENTUM_TIME_CONSTANT);
          const max = el.scrollHeight - el.clientHeight;
          const next = el.scrollTop + velocity * dt;
          el.scrollTop = Math.max(0, Math.min(max, next));
          if (Math.abs(velocity) < 20 || next <= 0 || next >= max) {
            glideFrame.current = null;
            return;
          }
          glideFrame.current = requestAnimationFrame(step);
        };
        glideFrame.current = requestAnimationFrame(step);
      },
    }),
    [story],
  );

  const found = textFor(exhibit, lang);
  const text = found?.text ?? null;
  const era = eraFor(exhibit, lang);
  const photo = mediaUrl(exhibit.photo);
  const credit = [exhibit.photoCredit && `© ${exhibit.photoCredit}`, exhibit.photoLicense].filter(Boolean).join(" · ");
  const showNav = position.count > 1;

  return (
    <div className="absolute inset-0 overflow-hidden bg-black text-white">
      {/* Photo: blurred and darkened behind the open story. */}
      <motion.div
        className="absolute inset-0"
        initial={false}
        animate={story ? { filter: "blur(10px) brightness(0.55)", scale: 1.03 } : { filter: "blur(0px) brightness(1)", scale: 1 }}
        transition={SPRING_SOFT}
      >
        <AnimatePresence custom={custom}>
          <motion.div
            key={exhibit.id}
            className="absolute inset-0"
            custom={custom}
            variants={photoSlide}
            initial="enter"
            animate="center"
            exit="exit"
          >
            <motion.div
              layoutId={photoLayoutId(exhibit.id)}
              className="absolute inset-0 overflow-hidden bg-lapis-deep"
              style={{ borderRadius: 0 }}
              transition={SPRING}
            >
              {photo ? (
                <motion.img
                  src={photo}
                  alt={text?.name ?? ""}
                  draggable={false}
                  decoding="async"
                  className="h-full w-full select-none object-cover"
                  initial={{ scale: 1, x: "0%", y: "0%" }}
                  animate={{ scale: 1.08, x: "-2%", y: "-1.5%" }}
                  transition={{ duration: 20, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{ background: "radial-gradient(120% 90% at 70% 30%, var(--lapis) 0%, var(--lapis-deep) 55%, #0a1730 100%)" }}
                >
                </div>
              )}
            </motion.div>
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* Readability: left and bottom shade, top shade for the bar, soft vignette. */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.8, ease: EASE_OUT }}
      >
        <div
          className="absolute inset-y-0 left-0 w-[85%]"
          style={{ background: "linear-gradient(to right, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.5) 38%, rgba(0,0,0,0.12) 72%, transparent 100%)" }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[62%]"
          style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.45) 40%, transparent 100%)" }}
        />
        <div
          className="absolute inset-x-0 top-0 h-[22%]"
          style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 100%)" }}
        />
        <div
          className="absolute inset-0"
          style={{ background: "radial-gradient(ellipse 120% 100% at 55% 45%, transparent 55%, rgba(0,0,0,0.5) 100%)" }}
        />
      </motion.div>

      {/* Intro column, dimmed while the story is open. */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        inert={story}
        initial={false}
        animate={story ? { opacity: 0.18, filter: "blur(6px)" } : { opacity: 1, filter: "blur(0px)" }}
        exit={{ opacity: 0, transition: { duration: 0.25 } }}
        transition={SPRING_SOFT}
      >
        <AnimatePresence custom={custom}>
          <motion.div
            key={exhibit.id}
            className="pointer-events-auto absolute flex w-auto flex-col justify-end md:max-w-[min(60rem,58vw)]"
            style={{ left: PAD_X, right: PAD_X, top: TOP_SAFE, bottom: BOTTOM_SAFE }}
            custom={custom}
            variants={contentSlide}
            initial="enter"
            animate="center"
            exit="exit"
          >
            {(era || showNav) && (
              <motion.div variants={rise} className="mb-[clamp(14px,1.6vw,28px)] flex items-center gap-4">
                {era && (
                  <span className="rounded-full border border-gold/50 bg-gold/20 px-[1em] py-[0.45em] text-[clamp(0.75rem,0.85vw,1.05rem)] font-semibold uppercase tracking-[0.18em] text-gold-soft shadow-[0_4px_20px_rgba(0,0,0,0.3)] backdrop-blur-md">
                    {era}
                  </span>
                )}
                {showNav && (
                  <span className="text-[clamp(0.8rem,0.9vw,1.1rem)] font-medium tabular-nums tracking-wide text-white/55">
                    {position.index + 1} / {position.count}
                  </span>
                )}
              </motion.div>
            )}

            {text && (
              <>
                <motion.h1
                  variants={rise}
                  lang={text.lang}
                  className="font-serif text-[clamp(2.5rem,5vw,6rem)] font-semibold leading-[1.04] tracking-[-0.01em] text-balance"
                  style={{ textShadow: "0 2px 32px rgba(0,0,0,0.45)" }}
                >
                  {text.name}
                </motion.h1>

                <motion.div
                  variants={rise}
                  className="my-[clamp(16px,2vw,32px)] h-[2px] w-[clamp(4rem,7vw,8rem)] shrink-0 rounded-full bg-gold opacity-80"
                  aria-hidden
                />

                <motion.p
                  variants={rise}
                  lang={text.lang}
                  className="line-clamp-7 max-w-[62ch] whitespace-pre-line text-[clamp(1.05rem,1.25vw,1.6rem)] leading-relaxed text-white/85 [@media(max-height:900px)]:line-clamp-5 [@media(max-height:760px)]:line-clamp-4 [@media(max-height:600px)]:line-clamp-3"
                  style={{ textShadow: "0 1px 16px rgba(0,0,0,0.5)" }}
                >
                  {introParagraphs(text.description).join("\n\n")}
                </motion.p>

                {(found?.isFallback || (text.origin === "machine_translation" && !text.verified)) && (
                  <motion.div variants={rise} lang={lang} className="mt-4 flex flex-col gap-1 text-[clamp(0.8rem,0.85vw,1.05rem)] text-white/60">
                    {found?.isFallback && (
                      <p>
                        {t("fallbackNote", lang)} {LANG_NAME[text.lang][lang]}
                      </p>
                    )}
                    {text.origin === "machine_translation" && !text.verified && <p>{t("machineNote", lang)}</p>}
                  </motion.div>
                )}

                <motion.div variants={rise} className="mt-[clamp(20px,2.4vw,44px)] flex shrink-0 flex-wrap gap-[clamp(10px,1vw,20px)]">
                  <button
                    type="button"
                    data-dwell
                    aria-expanded={story}
                    onClick={() => dispatch({ type: "story" })}
                    className="inline-flex min-h-[clamp(64px,5vw,96px)] items-center gap-[0.6em] rounded-full bg-white px-[1.6em] text-[clamp(1.05rem,1.2vw,1.6rem)] font-semibold text-neutral-950 shadow-[0_12px_40px_rgba(0,0,0,0.45)] transition-colors"
                  >
                    <BookOpen className="h-[1.2em] w-[1.2em] text-gold" strokeWidth={2} aria-hidden />
                    {t("story", lang)}
                  </button>
                  <KioskListen exhibitId={exhibit.id} textLang={text.lang} uiLang={lang} />
                  {hasJourney && (
                    <button
                      type="button"
                      data-dwell
                      onClick={() => dispatch({ type: "journey" })}
                      className={`${GLASS} inline-flex min-h-[clamp(64px,5vw,96px)] items-center gap-[0.6em] rounded-full px-[1.6em] text-[clamp(1.05rem,1.2vw,1.6rem)] font-semibold text-white transition-colors`}
                    >
                      <History className="h-[1.2em] w-[1.2em] text-gold-soft" strokeWidth={2} aria-hidden />
                      {J.open[lang]}
                    </button>
                  )}
                  {onChat && (
                    <button
                      type="button"
                      data-dwell
                      onClick={onChat}
                      className={`${GLASS} inline-flex min-h-[clamp(64px,5vw,96px)] items-center gap-[0.6em] rounded-full px-[1.6em] text-[clamp(1.05rem,1.2vw,1.6rem)] font-semibold text-white transition-colors`}
                    >
                      <MessageCircle className="h-[1.2em] w-[1.2em] text-gold-soft" strokeWidth={2} aria-hidden />
                      {J.ask[lang]}
                    </button>
                  )}
                </motion.div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {credit && (
        <motion.p
          className="pointer-events-none absolute max-w-[40vw] truncate text-[clamp(0.65rem,0.7vw,0.9rem)] text-white/45"
          style={{ left: PAD_X, bottom: "clamp(12px, 2vh, 28px)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.6, delay: 0.4 }}
        >
          {credit}
        </motion.p>
      )}

      {/* Prev / next: hidden while the story sheet covers the right edge. */}
      <AnimatePresence propagate>
        {showNav && !story && (
          <>
            <NavButton key="prev" side="left" label={K.prev[lang]} onClick={() => dispatch({ type: "prev" })} />
            <NavButton key="next" side="right" label={K.next[lang]} onClick={() => dispatch({ type: "next" })} />
          </>
        )}
      </AnimatePresence>

      <AnimatePresence propagate>
        {story && text && (
          <StorySheet
            key="story"
            exhibitId={exhibit.id}
            name={text.name}
            description={text.description}
            textLang={text.lang}
            lang={lang}
            scrollRef={scrollRef}
            activeParagraph={storyParagraph}
            onClose={() => dispatch({ type: "story" })}
            stopGlide={stopGlide}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function NavButton({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  const offset = side === "left" ? -24 : 24;
  return (
    <motion.div
      className="absolute top-1/2 -translate-y-1/2"
      style={side === "left" ? { left: "clamp(12px, 1.6vw, 36px)" } : { right: "clamp(12px, 1.6vw, 36px)" }}
      initial={{ opacity: 0, x: offset }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: offset }}
      transition={SPRING}
    >
      <button
        type="button"
        data-dwell
        aria-label={label}
        onClick={onClick}
        className={`${GLASS} grid h-[clamp(64px,5.5vw,108px)] w-[clamp(64px,5.5vw,108px)] place-items-center rounded-full text-white transition-colors`}
      >
        <Icon className="h-[46%] w-[46%]" strokeWidth={1.75} aria-hidden />
      </button>
    </motion.div>
  );
}

function StorySheet({
  exhibitId,
  name,
  description,
  textLang,
  lang,
  scrollRef,
  activeParagraph,
  onClose,
  stopGlide,
}: {
  exhibitId: string;
  name: string;
  description: string;
  textLang: Lang;
  lang: Lang;
  scrollRef: RefObject<HTMLDivElement | null>;
  activeParagraph: number | null;
  onClose: () => void;
  stopGlide: () => void;
}) {
  // Follow the narrator: bring the paragraph being read into view (gently, like Apple Music lyrics).
  useEffect(() => {
    if (activeParagraph === null) return;
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-paragraph="${activeParagraph}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeParagraph, scrollRef]);
  const { scrollYProgress } = useScroll({ container: scrollRef });

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [exhibitId, scrollRef]);

  const scrollPage = (sign: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    stopGlide();
    el.scrollBy({ top: sign * el.clientHeight * 0.7, behavior: "smooth" });
  };

  const paragraphs = splitParagraphs(description);
  const padX = "px-[clamp(24px,2.6vw,56px)]";

  return (
    <motion.aside
      className={`${GLASS_DARK} absolute flex flex-col overflow-hidden rounded-[2rem]`}
      style={{
        right: "clamp(12px, 2vw, 40px)",
        top: TOP_SAFE,
        bottom: SHEET_BOTTOM,
        width: "min(46rem, 48vw, calc(100vw - 24px))",
      }}
      initial={{ x: "calc(100% + 48px)", opacity: 0.4 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: "calc(100% + 48px)", opacity: 0.4 }}
      transition={SPRING}
      aria-label={t("story", lang)}
    >
      <header className={`${padX} flex shrink-0 items-start gap-6 pt-[clamp(24px,2.4vw,48px)]`}>
        <div className="min-w-0 flex-1">
          <p lang={lang} className="text-[clamp(0.75rem,0.8vw,1rem)] font-semibold uppercase tracking-[0.22em] text-gold">
            {t("story", lang)}
          </p>
          <motion.h2
            key={exhibitId}
            lang={textLang}
            className="mt-2 font-serif text-[clamp(1.6rem,2.3vw,3rem)] font-semibold leading-tight text-balance"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SOFT}
          >
            {name}
          </motion.h2>
        </div>
        <button
          type="button"
          data-dwell
          aria-label={K.close[lang]}
          onClick={onClose}
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-white/12 text-white transition-colors"
        >
          <X className="h-7 w-7" strokeWidth={2} aria-hidden />
        </button>
      </header>

      <div className={`${padX} shrink-0`}>
        <div className="mt-[clamp(14px,1.4vw,24px)] h-[2px] w-16 rounded-full bg-gold opacity-70" aria-hidden />
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          className={`${padX} ${NO_SCROLLBAR} h-full overflow-y-auto overscroll-contain`}
          style={{ maskImage: SCROLL_MASK, WebkitMaskImage: SCROLL_MASK }}
        >
          <motion.div
            key={exhibitId}
            lang={textLang}
            className="space-y-[1.1em] py-[clamp(28px,3vw,56px)] text-[clamp(1.1rem,1.35vw,1.6rem)] leading-relaxed"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...SPRING_SOFT, delay: 0.12 }}
          >
            {paragraphs.map((p, i) => (
              <p
                key={i}
                data-paragraph={i}
                className={`transition-[color,opacity] duration-500 ${
                  activeParagraph === null ? (i === 0 ? "text-white" : "text-white/80") : i === activeParagraph ? "text-white" : "text-white/40"
                }`}
              >
                {p}
              </p>
            ))}
          </motion.div>
        </div>
      </div>

      <footer className={`${padX} flex shrink-0 items-center gap-4 pb-[clamp(18px,1.8vw,32px)] pt-3`}>
        <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <motion.div className="h-full origin-left rounded-full bg-gold" style={{ scaleX: scrollYProgress }} />
        </div>
        <button
          type="button"
          data-dwell
          aria-label={K.scrollUp[lang]}
          onClick={() => scrollPage(-1)}
          className={`${GLASS} grid h-16 w-16 place-items-center rounded-full text-white transition-colors`}
        >
          <ChevronUp className="h-7 w-7" strokeWidth={2} aria-hidden />
        </button>
        <button
          type="button"
          data-dwell
          aria-label={K.scrollDown[lang]}
          onClick={() => scrollPage(1)}
          className={`${GLASS} grid h-16 w-16 place-items-center rounded-full text-white transition-colors`}
        >
          <ChevronDown className="h-7 w-7" strokeWidth={2} aria-hidden />
        </button>
      </footer>
    </motion.aside>
  );
}
