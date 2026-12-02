"use client";
// Apple Music-style mini player for the kiosk audio guide: a glass capsule that grows from a
// "Audio guide" chip into equalizer + what is playing + controls. The lead positions it.
import type { JSX } from "react";
import { AnimatePresence, motion, useReducedMotion, type MotionValue } from "motion/react";
import { HeadphoneOff, Headphones, Pause, Play, SkipForward, Volume2 } from "lucide-react";
import type { Lang } from "@/lib/i18n/locales";
import type { SegmentKind } from "@/lib/narration/script";
import { EASE_OUT, GLASS, SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";
import type { useNarrator } from "@/components/kiosk/narration/useNarrator";

type L = Record<Lang, string>;

const LABEL = {
  guide: { kk: "Аудиогид", ru: "Аудиогид", en: "Audio guide" },
  turnOn: { kk: "Аудиогидті қосу", ru: "Включить аудиогид", en: "Turn on the audio guide" },
  turnOff: { kk: "Аудиогидті өшіру", ru: "Выключить аудиогид", en: "Turn off the audio guide" },
  pause: { kk: "Кідірту", ru: "Пауза", en: "Pause" },
  resume: { kk: "Жалғастыру", ru: "Продолжить", en: "Resume" },
  skip: { kk: "Келесі", ru: "Дальше", en: "Skip" },
  tap: { kk: "Дыбысты қосу үшін түртіңіз", ru: "Нажмите, чтобы включить звук", en: "Tap to turn on sound" },
} satisfies Record<string, L>;

const KIND: Record<SegmentKind | "story", L> = {
  story: { kk: "Әңгіме", ru: "Рассказ", en: "Story" },
  intro: { kk: "Кіріспе", ru: "Вступление", en: "Introduction" },
  era: { kk: "Дәуір", ru: "Эпоха", en: "Era" },
  scene: { kk: "Көрініс", ru: "Сцена", en: "Scene" },
  invite: { kk: "Кеңес", ru: "Подсказка", en: "Tip" },
  "after-story": { kk: "Кеңес", ru: "Подсказка", en: "Tip" },
};

const H = "h-[clamp(4rem,4.2vw,5.5rem)]";
const ICON_BTN = `${H} grid aspect-square shrink-0 place-items-center rounded-full text-white transition-colors duration-200 hover:bg-white/15 data-[hover]:bg-white/20`;
const ICON = "size-[clamp(1.35rem,1.5vw,1.9rem)]";
const TEXT = "text-[clamp(0.95rem,1.1vw,1.35rem)] font-medium tracking-[-0.01em]";
const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2, ease: EASE_OUT } } as const;

export function NarrationPill(props: {
  lang: Lang;
  narrator: ReturnType<typeof useNarrator>;
  enabled: boolean;
  onToggle: () => void;
  className?: string;
}): JSX.Element {
  const { lang, narrator, enabled, onToggle, className = "" } = props;
  const { state } = narrator;
  const mode = !enabled ? "off" : state.needsTap ? "tap" : state.playing ? "playing" : "on";
  const reduce = useReducedMotion() ?? false;

  return (
    <motion.div
      layout
      transition={SPRING_SNAPPY}
      style={{ borderRadius: 9999 }}
      className={`${GLASS} relative flex w-max items-center overflow-visible p-1 text-white ${className}`}
    >
      {mode === "tap" && !reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute -inset-1 rounded-full border-2 border-gold shadow-[0_0_28px_rgba(184,135,42,0.55)]"
          animate={{ opacity: [0.9, 0.25, 0.9] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <AnimatePresence mode="popLayout" initial={false}>
        {mode === "off" && (
          <motion.div key="off" layout="position" {...FADE} className="flex">
            <button
              type="button"
              data-dwell
              aria-label={LABEL.turnOn[lang]}
              aria-pressed={false}
              onClick={onToggle}
              className={`${H} flex min-w-16 items-center gap-3 rounded-full px-[clamp(1.1rem,1.4vw,1.75rem)] ${TEXT} transition-colors duration-200 hover:bg-white/15 data-[hover]:bg-white/20`}
            >
              <Headphones className={ICON} aria-hidden />
              <span>{LABEL.guide[lang]}</span>
            </button>
          </motion.div>
        )}

        {mode === "on" && (
          <motion.div key="on" layout="position" {...FADE} className="flex">
            <button
              type="button"
              data-dwell
              aria-label={LABEL.turnOff[lang]}
              aria-pressed
              onClick={onToggle}
              className={`${H} flex min-w-16 items-center gap-3 rounded-full px-[clamp(1.1rem,1.4vw,1.75rem)] ${TEXT} transition-colors duration-200 hover:bg-white/15 data-[hover]:bg-white/20`}
            >
              <Headphones className={`${ICON} text-gold-soft`} aria-hidden />
              <span>{LABEL.guide[lang]}</span>
              <span aria-hidden className="size-2 rounded-full bg-gold" />
            </button>
          </motion.div>
        )}

        {mode === "tap" && (
          <motion.div key="tap" layout="position" {...FADE} className="flex">
            <button
              type="button"
              data-dwell
              onClick={narrator.unlock}
              className={`${H} flex min-w-16 items-center gap-3 rounded-full bg-gold/25 px-[clamp(1.1rem,1.4vw,1.75rem)] ${TEXT} text-gold-soft transition-colors duration-200 hover:bg-gold/35 data-[hover]:bg-gold/40`}
            >
              <Volume2 className={ICON} aria-hidden />
              <span>{LABEL.tap[lang]}</span>
            </button>
          </motion.div>
        )}

        {mode === "playing" && (
          <motion.div key="playing" layout="position" {...FADE} className="flex items-center gap-1">
            <div className="flex items-center gap-[clamp(0.75rem,1vw,1.25rem)] pl-[clamp(1rem,1.2vw,1.5rem)] pr-2">
              <Equalizer active={!state.paused && state.caption !== null} reduce={reduce} />
              <div className="flex w-[clamp(6.5rem,9vw,11rem)] flex-col gap-2">
                <span className={`${TEXT} truncate leading-none`}>{state.kind ? KIND[state.kind][lang] : LABEL.guide[lang]}</span>
                <ProgressBar progress={narrator.progress} />
              </div>
            </div>
            <button
              type="button"
              data-dwell
              aria-label={state.paused ? LABEL.resume[lang] : LABEL.pause[lang]}
              onClick={state.paused ? narrator.resume : narrator.pause}
              className={ICON_BTN}
            >
              {state.paused ? <Play className={`${ICON} fill-current`} aria-hidden /> : <Pause className={`${ICON} fill-current`} aria-hidden />}
            </button>
            <button type="button" data-dwell aria-label={LABEL.skip[lang]} onClick={narrator.skip} className={ICON_BTN}>
              <SkipForward className={`${ICON} fill-current`} aria-hidden />
            </button>
            <button type="button" data-dwell aria-label={LABEL.turnOff[lang]} onClick={onToggle} className={`${ICON_BTN} text-white/75`}>
              <HeadphoneOff className={ICON} aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** Four bars that dance while sound plays and rest otherwise (static with reduced motion). */
function Equalizer({ active, reduce }: { active: boolean; reduce: boolean }) {
  const rest = [0.35, 0.6, 0.45, 0.3];
  const dance = [
    [0.35, 1, 0.5, 0.8, 0.35],
    [0.6, 0.3, 0.95, 0.45, 0.6],
    [0.45, 0.85, 0.3, 1, 0.45],
    [0.3, 0.7, 0.55, 0.35, 0.3],
  ];
  return (
    <span aria-hidden className="flex h-[clamp(1.25rem,1.5vw,1.75rem)] items-end gap-[3px]">
      {rest.map((r, i) => (
        <motion.span
          key={i}
          className="h-full w-[3px] origin-bottom rounded-full bg-gold-soft"
          initial={false}
          animate={active && !reduce ? { scaleY: dance[i] } : { scaleY: r }}
          transition={
            active && !reduce
              ? { duration: 0.9 + i * 0.13, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.3, ease: EASE_OUT }
          }
        />
      ))}
    </span>
  );
}

function ProgressBar({ progress }: { progress: MotionValue<number> }) {
  return (
    <span aria-hidden className="block h-[3px] w-full overflow-hidden rounded-full bg-white/20">
      <motion.span className="block h-full w-full origin-left rounded-full bg-gold-soft" style={{ scaleX: progress }} />
    </span>
  );
}
