"use client";
// The journey's timeline dial and its rolling year. The dial follows one continuous `position` motion value
// (fractional while dragging, slightly past the ends while rubber-banding), so the track slides every frame
// without a React render; only the settled `index` re-renders.
import type { CSSProperties, JSX } from "react";
import { AnimatePresence, motion, useTransform, type MotionValue } from "motion/react";
import type { ReadyEra } from "@/lib/journey/schema";
import { yearLabel } from "@/lib/journey/timeline";
import type { Lang } from "@/lib/i18n/locales";
import { GLASS, INTERACTIVE_ATTR, SPRING, SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";

const L = {
  timeline: { kk: "Уақыт шкаласы", ru: "Шкала времени", en: "Timeline" },
} satisfies Record<string, Record<Lang, string>>;

const DWELL = { [INTERACTIVE_ATTR]: "" };

/** Distance between two eras in % of the dial width: about five stops fit, the outer ones fading. */
const GAP = 20;
const TICKS_PER_GAP = 5;
/** The line runs on a little past the first and last era (in gaps) before fading out. */
const LINE_OVERHANG = 0.6;
/** Brighter than the theme gold, which is too dark to read as "lit" on night-blue glass. */
const GOLD = "#e3b75c";
const EDGE_MASK = "linear-gradient(90deg, transparent 0%, #000 18%, #000 82%, transparent 100%)";

const DOT_ON = { scale: 1, backgroundColor: GOLD, boxShadow: "0 0 0 5px rgba(227,183,92,0.22), 0 0 22px 2px rgba(227,183,92,0.7)" };
const DOT_OFF = { scale: 0.5, backgroundColor: "rgba(255,255,255,0.85)", boxShadow: "0 0 0 0px rgba(227,183,92,0), 0 0 0px 0px rgba(227,183,92,0)" };

/** Center 1, neighbours 0.8, then smaller. */
const stopScale = (d: number) => (d <= 1 ? 1 - 0.2 * d : Math.max(0.6, 0.8 - 0.13 * (d - 1)));
/** Fully gone at ±2.5 eras from the center. */
const stopOpacity = (d: number) => (d <= 1 ? 1 - 0.2 * d : Math.max(0, (0.8 * (2.5 - d)) / 1.5));

type TimeDialProps = { eras: ReadyEra[]; lang: Lang; position: MotionValue<number>; index: number; onSelect: (i: number) => void };

export function TimeDial({ eras, lang, position, index, onSelect }: TimeDialProps): JSX.Element {
  const last = Math.max(0, eras.length - 1);
  // The track is exactly one gap wide, so a translate of -p·100% (of its own width) centers era p.
  const trackX = useTransform(position, (p) => `${-p * 100}%`);
  const travelled = useTransform(position, (p) => `${Math.min(Math.max(p, 0), last) * 100}%`);

  const lineSpan = last + 2 * LINE_OVERHANG;
  const fade = lineSpan > 0 ? (LINE_OVERHANG / lineSpan) * 100 : 50;
  const line: CSSProperties = {
    left: `${-LINE_OVERHANG * 100}%`,
    width: `${lineSpan * 100}%`,
    backgroundImage: `linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.34) ${fade}%, rgba(255,255,255,0.34) ${100 - fade}%, transparent 100%)`,
  };

  const ticks: number[] = [];
  for (let i = 0; i < last; i++) for (let k = 1; k < TICKS_PER_GAP; k++) ticks.push(i + k / TICKS_PER_GAP);

  return (
    <nav
      aria-label={L.timeline[lang]}
      className={`relative h-[clamp(96px,12vh,150px)] w-[min(64rem,max(70vw,calc(100vw-2rem)))] overflow-hidden rounded-[2rem] ${GLASS}`}
    >
      {/* Selection band, like the lens of an iOS picker: the era under it is the one on screen. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-[16%] left-1/2 -translate-x-1/2 rounded-[1.4rem] border border-white/10 bg-white/[0.06]"
        style={{ width: `${GAP}%` }}
      />
      <svg
        aria-hidden
        viewBox="0 0 16 9"
        className="pointer-events-none absolute left-1/2 top-[4%] h-[clamp(6px,0.7vw,10px)] -translate-x-1/2 drop-shadow-[0_0_6px_rgba(227,183,92,0.8)]"
      >
        <path d="M1.5 1 H14.5 Q15.6 1 14.9 1.9 L8.9 8.2 Q8 9.1 7.1 8.2 L1.1 1.9 Q0.4 1 1.5 1 Z" fill={GOLD} />
      </svg>

      <div className="absolute inset-0" style={{ maskImage: EDGE_MASK, WebkitMaskImage: EDGE_MASK }}>
        <motion.div className="absolute inset-y-0 left-1/2" style={{ width: `${GAP}%`, x: trackX }}>
          <div aria-hidden className="absolute top-1/2 h-px -translate-y-1/2 shadow-[0_0_10px_rgba(255,255,255,0.22)]" style={line} />
          <motion.div
            aria-hidden
            className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full shadow-[0_0_12px_rgba(227,183,92,0.55)]"
            style={{ width: travelled, backgroundImage: `linear-gradient(90deg, rgba(227,183,92,0.15), ${GOLD})` }}
          />
          {ticks.map((at) => (
            <span
              key={at}
              aria-hidden
              className="absolute top-1/2 h-[clamp(5px,0.55vw,9px)] w-px -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/25"
              style={{ left: `${at * 100}%` }}
            />
          ))}
          {eras.map((era, i) => (
            <Stop key={era.id} era={era} i={i} lang={lang} position={position} active={i === index} onSelect={onSelect} />
          ))}
        </motion.div>
      </div>
    </nav>
  );
}

type StopProps = { era: ReadyEra; i: number; lang: Lang; position: MotionValue<number>; active: boolean; onSelect: (i: number) => void };

function Stop({ era, i, lang, position, active, onSelect }: StopProps) {
  const distance = useTransform(position, (p) => Math.abs(p - i));
  const scale = useTransform(distance, stopScale);
  const opacity = useTransform(distance, stopOpacity);
  const year = yearLabel(era.year, era.circa, lang);
  const name = era.name[lang];

  return (
    // The transform lives on this wrapper: the kiosk scales the hovered [data-dwell] button itself.
    <motion.div className="absolute inset-y-0 w-full" style={{ left: `${(i - 0.5) * 100}%`, scale, opacity }}>
      <button
        type="button"
        {...DWELL}
        aria-label={`${year} — ${name}`}
        aria-current={active ? "step" : undefined}
        onClick={() => onSelect(i)}
        className="grid h-full min-h-16 w-full min-w-16 grid-rows-[1fr_auto_1fr] justify-items-center rounded-[1.4rem] px-2 outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <span
          className={`self-end whitespace-nowrap pb-[0.45em] font-serif text-[clamp(0.95rem,1.3vw,1.7rem)] font-semibold leading-none tracking-tight tabular-nums lining-nums transition-colors duration-500 ${
            active ? "text-[#f6e4b8]" : "text-white/70"
          }`}
        >
          {year}
        </span>
        <span className="grid size-[clamp(0.9rem,1.1vw,1.4rem)] place-items-center">
          <motion.span className="size-full rounded-full" initial={false} animate={active ? DOT_ON : DOT_OFF} transition={SPRING_SNAPPY} />
        </span>
        <span
          className={`max-w-full self-start truncate pt-[0.6em] font-sans text-[clamp(0.7rem,0.85vw,1.05rem)] font-medium leading-tight tracking-wide transition-colors duration-500 ${
            active ? "text-white" : "text-white/60"
          }`}
        >
          {name}
        </span>
      </button>
    </motion.div>
  );
}

// --- Rolling year -------------------------------------------------------------------------------

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
/** Columns start rolling right to left, like a mechanical counter carrying over. */
const ROLL_STAGGER_S = 0.05;
const YEAR_TEXT: CSSProperties = {
  backgroundImage: "linear-gradient(180deg, #ffffff 0%, #fff8ea 48%, #ecd396 100%)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};
const COLUMN_MASK = "linear-gradient(180deg, transparent 0%, #000 11%, #000 89%, transparent 100%)";
const HIDDEN = { opacity: 0, filter: "blur(10px)", scale: 0.85 };
const SHOWN = { opacity: 1, filter: "blur(0px)", scale: 1 };

/** "c. 1910" → ["c.", "1910", ""]; "1220 BC" → ["", "1220", "BC"]. */
function splitLabel(label: string): [string, string, string] {
  const m = /^(\D*?)(\d+)(\D*)$/.exec(label);
  return m ? [m[1].trim(), m[2], m[3].trim()] : [label, "", ""];
}

type YearCounterProps = { year: number; circa: boolean; lang: Lang; className?: string };

export function YearCounter({ year, circa, lang, className }: YearCounterProps): JSX.Element {
  const label = yearLabel(year, circa, lang);
  const [prefix, digits, suffix] = splitLabel(label);
  const chars = digits.split("");

  return (
    <span
      className={`relative inline-block whitespace-nowrap font-serif font-semibold tracking-[-0.02em] tabular-nums lining-nums ${
        className ?? "text-[clamp(3rem,6vw,7rem)]"
      }`}
    >
      <span className="sr-only" aria-live="polite">
        {label}
      </span>
      <span aria-hidden className="relative inline-flex items-baseline drop-shadow-[0_2px_14px_rgba(0,0,0,0.45)]">
        <AnimatePresence initial={false} mode="popLayout">
          {prefix && (
            <motion.span
              key={`prefix-${prefix}`}
              layout="position"
              initial={HIDDEN}
              animate={SHOWN}
              exit={HIDDEN}
              transition={SPRING}
              className="mr-[0.55em] font-sans text-[0.34em] font-medium tracking-wide text-[#f1e3c2]/85"
            >
              {prefix}
            </motion.span>
          )}
          {chars.map((ch, k) => {
            // Keyed from the right, so 980 → 1872 adds a thousands column instead of reshuffling the others.
            const fromRight = chars.length - 1 - k;
            return (
              <motion.span
                key={`digit-${fromRight}`}
                layout="position"
                initial={HIDDEN}
                animate={SHOWN}
                exit={HIDDEN}
                transition={SPRING}
                // overflow: clip (not hidden) keeps the column's text baseline for items-baseline.
                className="relative inline-block h-[1.15em] overflow-clip"
                style={{ maskImage: COLUMN_MASK, WebkitMaskImage: COLUMN_MASK }}
              >
                <motion.span
                  className="block"
                  initial={false}
                  animate={{ y: `${-Number(ch) * 10}%` }}
                  transition={{ ...SPRING, delay: fromRight * ROLL_STAGGER_S }}
                >
                  {DIGITS.map((d) => (
                    <span key={d} className="block h-[1.15em] leading-[1.15em]" style={YEAR_TEXT}>
                      {d}
                    </span>
                  ))}
                </motion.span>
              </motion.span>
            );
          })}
          {suffix && (
            <motion.span
              key={`suffix-${suffix}`}
              layout="position"
              initial={HIDDEN}
              animate={SHOWN}
              exit={HIDDEN}
              transition={SPRING}
              className="ml-[0.45em] font-sans text-[0.34em] font-medium tracking-wide text-[#f1e3c2]/85"
            >
              {suffix}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </span>
  );
}
