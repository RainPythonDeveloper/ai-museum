"use client";

import { useEffect, useMemo, useState, type CSSProperties, type JSX } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Hand, Pointer } from "lucide-react";
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { mediaUrl } from "@/lib/storage/media";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { EASE_OUT, GLASS, INTERACTIVE_ATTR } from "@/components/kiosk/kiosk-ui";

const L = {
  subtitle: {
    kk: "Тарихты қолыңызбен ашыңыз",
    ru: "Откройте историю движением руки",
    en: "Explore history with a wave of your hand",
  },
  cta: {
    kk: "Бастау үшін қолыңызды көтеріңіз",
    ru: "Поднимите руку, чтобы начать",
    en: "Raise your hand to begin",
  },
  hint: {
    kk: "немесе экранды түртіңіз",
    ru: "или коснитесь экрана",
    en: "or tap the screen",
  },
  // Touch mode (camera off): no hand to raise.
  subtitleTouch: {
    kk: "Тарихты бір түртумен ашыңыз",
    ru: "Откройте историю одним касанием",
    en: "Explore history with a single tap",
  },
  ctaTouch: {
    kk: "Бастау үшін түртіңіз",
    ru: "Коснитесь, чтобы начать",
    en: "Tap to begin",
  },
  hintTouch: {
    kk: "сырғытыңыз, түртіңіз, зерттеңіз",
    ru: "листайте, нажимайте, исследуйте",
    en: "swipe, tap, explore",
  },
} satisfies Record<string, Record<Lang, string>>;

const SLIDE_MS = 7000;
const FADE_S = 1.6;
const LANG_CYCLE_MS = 3500;

type Slide = { exhibit: Exhibit; url: string };

/** Idle "demo loop": slow Ken Burns slideshow of the collection that invites visitors to raise a hand. */
export function AttractScreen({
  exhibits,
  lang,
  onWake,
  touch = false,
}: {
  exhibits: Exhibit[];
  lang: Lang;
  onWake: () => void;
  /** Touch mode: the camera is off, so invite a tap instead of a raised hand. */
  touch?: boolean;
}): JSX.Element {
  const text = touch
    ? { subtitle: L.subtitleTouch, cta: L.ctaTouch, hint: L.hintTouch }
    : { subtitle: L.subtitle, cta: L.cta, hint: L.hint };
  const CtaIcon = touch ? Pointer : Hand;
  const slides = useMemo<Slide[]>(
    () =>
      exhibits.flatMap((exhibit) => {
        const url = mediaUrl(exhibit.photo);
        return url ? [{ exhibit, url }] : [];
      }),
    [exhibits],
  );

  const [tick, setTick] = useState(0);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => setTick((n) => n + 1), SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    const timer = window.setInterval(() => setPhase((n) => n + 1), LANG_CYCLE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const index = slides.length ? tick % slides.length : 0;
  const slide = slides[index] ?? null;
  const cycleLang = LANGS[phase % LANGS.length];

  // Warm the browser cache with the next photo so the cross-fade never reveals a half-loaded image.
  useEffect(() => {
    if (slides.length < 2) return;
    const next = new Image();
    next.decoding = "async";
    next.src = slides[(index + 1) % slides.length].url;
  }, [index, slides]);

  const caption = slide ? captionFor(slide.exhibit, lang) : null;

  return (
    <motion.div
      className="fixed inset-0 z-[60] overflow-hidden bg-lapis-deep font-sans text-white"
      initial={{ opacity: 0, scale: 1.04 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.9, ease: EASE_OUT }}
    >
      {/* Slideshow */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <AnimatePresence initial={false}>
          {slide && (
            <motion.div
              key={`${slide.exhibit.id}-${tick}`}
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: FADE_S, ease: "easeInOut" }}
            >
              <KenBurnsImage url={slide.url} flip={tick % 2 === 1} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Lapis overlays keep white type readable on any photo. */}
        <div className="absolute inset-0 bg-linear-to-b from-lapis-deep/75 via-lapis-deep/35 to-lapis-deep/90" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(20,44,82,0.15)_0%,rgba(20,44,82,0.55)_60%,rgba(8,18,36,0.9)_100%)]" />
      </div>

      {/* Centered composition */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 pb-[18vh] text-center">
        <motion.div
          className="h-[2px] w-[min(40vw,14rem)] rounded-full bg-gold opacity-80"
          initial={{ opacity: 0, scaleX: 0.6 }}
          animate={{ opacity: 0.8, scaleX: 1 }}
          transition={{ duration: 1.4, delay: 0.2, ease: EASE_OUT }}
          aria-hidden
        />

        <motion.h1
          className="mt-[clamp(1rem,2.5vh,2.5rem)] font-serif font-semibold leading-[0.95] tracking-[0.02em] text-white [text-shadow:0_4px_40px_rgba(0,0,0,0.45)]"
          style={{ fontSize: "clamp(3rem, 8vw, 9rem)" }}
          initial={{ opacity: 0, y: 24, filter: "blur(12px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 1.2, delay: 0.3, ease: EASE_OUT }}
        >
          AI <span className="text-gold-soft">Museum</span>
        </motion.h1>

        <CyclingText
          texts={text.subtitle}
          active={cycleLang}
          className="mt-[clamp(0.75rem,2vh,2rem)] font-serif text-white/85"
          style={{ fontSize: "clamp(1.25rem, 2.4vw, 2.75rem)" }}
        />

        <div className="mt-[clamp(1.25rem,3.5vh,3.5rem)] h-[clamp(1.5rem,2.4vw,2.75rem)]">
          <AnimatePresence mode="wait" initial={false}>
            {caption && slide && (
              <motion.p
                key={`${slide.exhibit.id}-${tick}`}
                className="flex items-center gap-3 uppercase tracking-[0.18em] text-white/70"
                style={{ fontSize: "clamp(0.8rem, 1.05vw, 1.2rem)" }}
                initial={{ opacity: 0, y: 8, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, filter: "blur(6px)" }}
                transition={{ duration: 0.8, ease: EASE_OUT }}
              >
                <span className="h-px w-[clamp(1.5rem,3vw,3.5rem)] bg-gold" aria-hidden />
                <span>{caption.name}</span>
                {caption.era && <span className="text-gold-soft/80">· {caption.era}</span>}
                <span className="h-px w-[clamp(1.5rem,3vw,3.5rem)] bg-gold" aria-hidden />
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Call to action. Bottom-right stays free for the camera badge. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[220px] flex flex-col items-center px-6 md:bottom-[clamp(2.5rem,8vh,6rem)]">
        <motion.div
          className="relative"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.7, ease: EASE_OUT }}
        >
          <motion.span
            className="absolute inset-0 rounded-full border border-gold-soft/50"
            animate={{ scale: [1, 1.22], opacity: [0.6, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeOut" }}
            aria-hidden
          />
          <motion.span
            className="absolute -inset-4 rounded-full bg-gold/25 blur-2xl"
            animate={{ opacity: [0.35, 0.75, 0.35] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden
          />
          <div
            className={`relative flex items-center gap-[clamp(0.75rem,1.2vw,1.5rem)] rounded-full px-[clamp(1.5rem,2.6vw,3rem)] py-[clamp(0.9rem,1.5vw,1.6rem)] ${GLASS}`}
          >
            <motion.span
              className="flex text-gold-soft"
              style={{ originX: 0.5, originY: 0.9 }}
              animate={{ rotate: [0, 16, -8, 16, -4, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }}
              aria-hidden
            >
              <CtaIcon className="size-[clamp(1.75rem,2.4vw,3rem)]" strokeWidth={1.6} />
            </motion.span>
            <CyclingText
              texts={text.cta}
              active={cycleLang}
              className="text-left font-medium text-white"
              style={{ fontSize: "clamp(1.1rem, 1.7vw, 2rem)" }}
            />
          </div>
        </motion.div>
        <CyclingText
          texts={text.hint}
          active={cycleLang}
          className="mt-[clamp(0.75rem,1.6vh,1.5rem)] text-white/55"
          style={{ fontSize: "clamp(0.8rem, 1vw, 1.1rem)" }}
        />
      </div>

      {/* One full-screen target. Kept empty and on top so hover styling of [data-dwell] never moves the art. */}
      <button
        type="button"
        {...{ [INTERACTIVE_ATTR]: "" }}
        aria-label={`${text.cta[lang]} · ${text.hint[lang]}`}
        onClick={onWake}
        className="absolute inset-0 z-10 cursor-default bg-transparent outline-none"
      />
    </motion.div>
  );
}

function captionFor(exhibit: Exhibit, lang: Lang): { name: string; era: string | null } | null {
  const found = textFor(exhibit, lang);
  if (!found) return null;
  return { name: found.text.name, era: eraFor(exhibit, lang) };
}

function KenBurnsImage({ url, flip }: { url: string; flip: boolean }): JSX.Element {
  const d = flip ? -1 : 1;
  return (
    <motion.img
      src={url}
      alt=""
      decoding="async"
      className="absolute inset-0 h-full w-full object-cover will-change-transform"
      initial={{ scale: 1.05, x: `${-2 * d}%`, y: `${1 * d}%` }}
      animate={{ scale: 1.15, x: `${2 * d}%`, y: `${-1 * d}%` }}
      // Runs past the slide hold so the image keeps drifting while it fades out.
      transition={{
        duration: SLIDE_MS / 1000 + FADE_S * 2,
        ease: [0.33, 0, 0.67, 1],
        repeat: Infinity,
        repeatType: "mirror",
      }}
    />
  );
}

/**
 * All three languages stacked in one grid cell so the box keeps the size of the longest text
 * and only the active one is visible: no layout jump between languages.
 */
function CyclingText({
  texts,
  active,
  className,
  style,
}: {
  texts: Record<Lang, string>;
  active: Lang;
  className?: string;
  style?: CSSProperties;
}): JSX.Element {
  return (
    <div className={`grid ${className ?? ""}`} style={style} aria-live="off">
      {LANGS.map((l) => {
        const on = l === active;
        return (
          <motion.span
            key={l}
            lang={l}
            className="col-start-1 row-start-1"
            aria-hidden={!on}
            initial={false}
            animate={{ opacity: on ? 1 : 0, y: on ? 0 : -10, filter: on ? "blur(0px)" : "blur(8px)" }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
          >
            {texts[l]}
          </motion.span>
        );
      })}
    </div>
  );
}
