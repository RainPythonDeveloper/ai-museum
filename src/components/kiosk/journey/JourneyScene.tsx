"use client";
// Kiosk "journey through time": full-screen eras of one place, travelled along a timeline (pinch-drag,
// TimeDial, keys) and walked into through hotspots on the photos. Continuous input (scrub, hand
// position) goes through motion values; React state changes only when the era or scene changes.

import { useEffect, useImperativeHandle, useState, useRef, type Ref } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useIsPresent,
  useMotionValue,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";
import { ChevronLeft, ChevronRight, Footprints, Sparkles, X } from "lucide-react";
import type { Lang } from "@/lib/i18n/locales";
import type { ReadyEra, ReadyJourney, ReadyScene } from "@/lib/journey/schema";
import { ERAS_PER_SCREEN, clampEra, scrubPosition, settleEra } from "@/lib/journey/timeline";
import { EASE_OUT, GLASS, GLASS_DARK, INTERACTIVE_ATTR, SPRING_SOFT } from "@/components/kiosk/kiosk-ui";
import { TimeDial, YearCounter } from "@/components/kiosk/journey/TimeDial";

export type JourneyHandle = {
  /** Hand pinch-drag along the timeline. dx = TOTAL horizontal displacement since the pinch started, screen widths. */
  scrubBy(dx: number): void;
  /** Pinch released; vx in screen widths per second. Settle with settleEra(). */
  release(dx: number, vx: number): void;
  nextEra(): void;
  prevEra(): void;
  /** Where the visitor's hand is, 0..1 screen coords; drives the "presence" parallax. Called ~30×/s. */
  look(x: number, y: number): void;
  /** Esc / fist: if inside a walked-into scene, step back to the era's first scene and return true; otherwise return false (the kiosk then leaves the journey). */
  back(): boolean;
};

type Props = {
  journey: ReadyJourney;
  exhibitName: string;
  lang: Lang;
  onExit: () => void;
  /**
   * The visitor arrived somewhere (drives the audio guide's script): "era" once an era has settled
   * (after the title card or a trip along the timeline, not on every frame of a scrub), "scene" when
   * they walk into a spot or step back out of it.
   */
  onPlace?: (eraIndex: number, sceneId: string, how: "era" | "scene") => void;
  ref?: Ref<JourneyHandle>;
};

const L = {
  exit: { kk: "Саяхатты аяқтау", ru: "Выйти из путешествия", en: "Exit journey" },
  back: { kk: "Артқа", ru: "Назад", en: "Back" },
  aiNote: {
    kk: "Сипаттамаларды ЖИ ашық фотомұрағаттар мен Уикипедия деректері бойынша дайындады",
    ru: "Подписи подготовлены ИИ по данным открытых фотоархивов и Википедии",
    en: "Captions written by AI from open photo archives and Wikipedia",
  },
  journey: { kk: "Уақыт бойынша саяхат", ru: "Путешествие во времени", en: "A journey through time" },
} satisfies Record<string, Record<Lang, string>>;

/** How the current photo replaced the previous one; drives the enter/exit variants. */
type Move =
  | { kind: "era"; dir: 1 | -1 }
  | { kind: "in"; x: number; y: number }
  | { kind: "out"; x: number; y: number };

type Stage = "intro" | "travel" | "rest";

type State = {
  index: number;
  /** Current scene id per era id; absent = the era's first scene. */
  scenes: Record<string, string>;
  move: Move;
  stage: Stage;
  /** Bumped on every era change so the light flash replays. */
  flash: number;
};

const INTRO_MS = 1700;
/** The big centred year rests this long after the last era change (scrubbing keeps it centred). */
const TRAVEL_MS = 1000;
const MODERN_YEAR = 1950;
const LOOK_SPRING = { stiffness: 60, damping: 20, mass: 1 };

const PAD_X = "clamp(20px, 4vw, 96px)";
const TOP = "clamp(18px, 3vh, 40px)";
const DIAL_BOTTOM = "clamp(16px, 2.5vh, 32px)";
const DIAL_H = "clamp(96px, 12vh, 150px)";
const CAM_W = "clamp(160px, 14vw, 280px)";
/** Clears the camera badge on both sides (symmetric, so the dial stays centred); full width on phones. */
const DIAL_W = `min(1200px, max(calc(100vw - 2 * (${CAM_W} + 32px)), min(calc(100vw - 32px), 640px)))`;
const HOTSPOT = "clamp(72px, 4.8vw, 112px)";

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const sceneOf = (era: ReadyEra, scenes: Record<string, string>): ReadyScene =>
  era.scenes.find((s) => s.id === scenes[era.id]) ?? era.scenes[0];

const pct = (v: number) => `${v * 100}%`;
const instant = { duration: 0 } as const;

// Era change = time travel: forward flies through the old photo, backward pulls away from it.
// Walking in zooms into the hotspot; stepping back zooms out of it.
const photoVariants: Variants = {
  enter: (m: Move) => {
    if (m.kind === "era") {
      return { scale: m.dir === 1 ? 1.18 : 0.9, opacity: 0, filter: "blur(24px) brightness(1.3)", originX: 0.5, originY: 0.5 };
    }
    if (m.kind === "in") return { scale: 1.25, opacity: 0, filter: "blur(14px) brightness(1.1)", originX: 0.5, originY: 0.5 };
    return { scale: 2.4, opacity: 0, filter: "blur(16px) brightness(1.1)", originX: m.x, originY: m.y };
  },
  center: (m: Move) => ({
    scale: 1,
    opacity: 1,
    filter: "blur(0px) brightness(1)",
    transition:
      m.kind === "era"
        ? {
            scale: { duration: 1.1, ease: EASE_OUT },
            opacity: { duration: 0.7, delay: 0.2, ease: EASE_OUT },
            filter: { duration: 0.9, delay: 0.2, ease: EASE_OUT },
          }
        : {
            scale: { ...SPRING_SOFT, delay: 0.12 },
            opacity: { duration: 0.6, delay: 0.12, ease: EASE_OUT },
            filter: { duration: 0.7, delay: 0.12, ease: EASE_OUT },
          },
  }),
  exit: (m: Move) => {
    if (m.kind === "era") {
      return {
        scale: m.dir === 1 ? 1.12 : 0.88,
        opacity: 0,
        filter: "blur(24px) brightness(1.8)",
        transition: {
          scale: { duration: 0.9, ease: EASE_OUT },
          opacity: { duration: 0.8, ease: EASE_OUT },
          filter: { duration: 0.6, ease: EASE_OUT },
        },
      };
    }
    const zoom = m.kind === "in";
    return {
      scale: zoom ? 2.4 : 0.8,
      opacity: 0,
      filter: zoom ? "blur(16px) brightness(1.15)" : "blur(12px) brightness(0.9)",
      originX: zoom ? m.x : 0.5,
      originY: zoom ? m.y : 0.5,
      transition: {
        scale: { duration: 0.95, ease: EASE_OUT },
        opacity: { duration: 0.7, delay: 0.15, ease: EASE_OUT },
        filter: { duration: 0.7, ease: EASE_OUT },
        originX: instant,
        originY: instant,
      },
    };
  },
};

const cardVariants: Variants = {
  enter: { opacity: 0, y: 18, filter: "blur(10px)" },
  center: { opacity: 1, y: 0, filter: "blur(0px)", transition: { ...SPRING_SOFT, opacity: { duration: 0.5, ease: EASE_OUT } } },
  exit: { opacity: 0, y: -10, filter: "blur(8px)", transition: { duration: 0.25, ease: EASE_OUT } },
};

function credit(scene: ReadyScene): string {
  const { author, license, date, provider } = scene.image;
  return [`© ${author}${date ? `, ${date}` : ""}`, license, provider].join(" · ");
}

export function JourneyScene({ journey, exhibitName, lang, onExit, onPlace, ref }: Props) {
  const eras = journey.eras;
  const count = eras.length;

  const [state, setState] = useState<State>({ index: 0, scenes: {}, move: { kind: "era", dir: 1 }, stage: "intro", flash: 0 });
  const era = eras[state.index];
  const scene = sceneOf(era, state.scenes);
  const inSubScene = scene.id !== era.scenes[0].id;
  const old = era.year < MODERN_YEAR;

  // --- timeline ------------------------------------------------------------------------------
  const position = useMotionValue(0);
  const dragStart = useRef<number | null>(null);
  const anim = useRef<{ stop(): void } | null>(null);

  const goEra = (target: number) =>
    setState((s) =>
      target === s.index
        ? s
        : { ...s, index: target, move: { kind: "era", dir: target > s.index ? 1 : -1 }, stage: "travel", flash: s.flash + 1 },
    );

  const glideTo = (target: number, velocity?: number) => {
    anim.current?.stop();
    anim.current = animate(position, target, velocity === undefined ? SPRING_SOFT : { ...SPRING_SOFT, velocity });
    goEra(target);
  };

  useEffect(() => () => anim.current?.stop(), []);

  // Intro title card, then the centred year rests once the timeline stops changing era.
  useEffect(() => {
    if (state.stage === "rest") return;
    const timer = setTimeout(() => setState((s) => ({ ...s, stage: "rest" })), state.stage === "intro" ? INTRO_MS : TRAVEL_MS);
    return () => clearTimeout(timer);
  }, [state.stage, state.index]);

  // --- where the visitor is, for the audio guide -------------------------------------------------
  const onPlaceRef = useRef(onPlace);
  useEffect(() => {
    onPlaceRef.current = onPlace;
  });
  const reported = useRef<string | null>(null);
  const settled = state.stage === "rest";
  const placeKey = `${state.index}:${scene.id}`;
  useEffect(() => {
    if (!settled) return;
    const eraKey = `${state.index}:`;
    const how = reported.current?.startsWith(eraKey) ? "scene" : "era";
    if (reported.current === placeKey) return;
    reported.current = placeKey;
    onPlaceRef.current?.(state.index, scene.id, how);
  }, [settled, placeKey, state.index, scene.id]);

  // --- presence parallax -----------------------------------------------------------------------
  const lookX = useMotionValue(0.5);
  const lookY = useMotionValue(0.5);
  const sx = useSpring(lookX, LOOK_SPRING);
  const sy = useSpring(lookY, LOOK_SPRING);
  const photoX = useTransform(sx, (v) => pct((0.5 - v) * 0.05));
  const photoY = useTransform(sy, (v) => pct((0.5 - v) * 0.05));
  const rotateY = useTransform(sx, (v) => (v - 0.5) * 5);
  const rotateX = useTransform(sy, (v) => (0.5 - v) * 5);
  const veilX = useTransform(sx, (v) => pct((0.5 - v) * 0.09));
  const veilY = useTransform(sy, (v) => pct((0.5 - v) * 0.09));

  const look = (x: number, y: number) => {
    lookX.set(Math.min(1, Math.max(0, x)));
    lookY.set(Math.min(1, Math.max(0, y)));
  };

  // --- walking -------------------------------------------------------------------------------
  const walkInto = (to: string, x: number, y: number) =>
    setState((s) => {
      const e = eras[s.index];
      return { ...s, scenes: { ...s.scenes, [e.id]: to }, move: { kind: "in", x, y } };
    });

  const stepBack = (): boolean => {
    if (!inSubScene) return false;
    const spot = era.scenes[0].hotspots.find((h) => h.to === scene.id);
    setState((s) => {
      const scenes = { ...s.scenes };
      delete scenes[eras[s.index].id];
      return { ...s, scenes, move: { kind: "out", x: spot?.x ?? 0.5, y: spot?.y ?? 0.5 } };
    });
    return true;
  };

  useImperativeHandle(ref, () => ({
    scrubBy(dx) {
      anim.current?.stop();
      if (dragStart.current === null) dragStart.current = position.get();
      const p = scrubPosition(dragStart.current, dx, count);
      position.set(p);
      goEra(clampEra(p, count));
    },
    release(dx, vx) {
      const start = dragStart.current ?? position.get();
      dragStart.current = null;
      // Velocity in eras/s: the hand moving right travels back in time.
      glideTo(settleEra(start, dx, vx, count), -vx * ERAS_PER_SCREEN);
    },
    nextEra() {
      glideTo(clampEra(state.index + 1, count));
    },
    prevEra() {
      glideTo(clampEra(state.index - 1, count));
    },
    look,
    back: stepBack,
  }));

  // --- preload neighbours and walk-in targets ---------------------------------------------------
  useEffect(() => {
    const srcs = new Set<string>();
    for (const i of [state.index - 1, state.index + 1]) if (eras[i]) srcs.add(eras[i].scenes[0].image.src);
    for (const s of eras[state.index].scenes) srcs.add(s.image.src);
    for (const src of srcs) {
      const img = new Image();
      img.decoding = "async";
      img.src = src;
    }
  }, [eras, state.index]);

  const sceneKey = `${era.id}/${scene.id}`;
  const resting = state.stage === "rest";

  const [rootRef, view] = useLayoutBox<HTMLDivElement>();
  const [cardRef, card] = useLayoutBox<HTMLDivElement>();
  const photoLayout = view && view.w > 0 && view.h > 0 ? layoutPhoto(scene, view, card) : null;

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 overflow-hidden bg-black text-white"
      style={{ perspective: "1400px" }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        look((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
      }}
      onPointerLeave={() => look(0.5, 0.5)}
    >
      {/* Photo world: parallax + 3D tilt, then the current scene with Ken Burns and hotspots. */}
      <motion.div
        className="absolute inset-0"
        style={{ x: photoX, y: photoY, rotateX, rotateY, scale: 1.06 }}
      >
        <AnimatePresence custom={state.move}>
          {photoLayout && (
            <ScenePhoto
              key={sceneKey}
              scene={scene}
              lang={lang}
              move={state.move}
              layout={photoLayout}
              showHotspots={resting}
              onWalk={walkInto}
            />
          )}
        </AnimatePresence>
      </motion.div>

      {/* Old eras: warm tone and a living film grain. */}
      <AnimatePresence>
        {old && (
          <motion.div
            key="old"
            aria-hidden
            className="pointer-events-none absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          >
            <div className="absolute inset-0 bg-[#b07a35]/12 mix-blend-soft-light" />
            <motion.div
              className="absolute -inset-[10%] opacity-[0.14] mix-blend-overlay"
              style={{ backgroundImage: GRAIN, backgroundSize: "240px 240px" }}
              animate={{ x: [0, -18, 11, -7, 15, 0], y: [0, 9, -14, 17, -6, 0] }}
              transition={{ duration: 0.7, repeat: Infinity, ease: (t: number) => (t < 0.5 ? 0 : 1) }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Foreground veil: moves more than the photo, so the photo reads as further away. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-[8%]"
        style={{
          x: veilX,
          y: veilY,
          background:
            "radial-gradient(ellipse 75% 70% at 50% 45%, transparent 55%, rgba(0,0,0,0.55) 100%), linear-gradient(to top, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.25) 30%, transparent 55%), linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 22%)",
        }}
      />

      {/* Time-travel light flash. */}
      {state.flash > 0 && (
        <motion.div
          key={`flash-${state.flash}`}
          aria-hidden
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{ background: "radial-gradient(ellipse at 50% 50%, rgba(255,246,225,0.95) 0%, rgba(232,190,110,0.55) 45%, transparent 80%)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.7, 0] }}
          transition={{ duration: 1.1, times: [0, 0.42, 1], ease: "easeInOut" }}
        />
      )}

      {/* Big centred year while travelling (and in the opening title card). */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <AnimatePresence>
          {state.stage === "intro" && (
            <motion.p
              key="intro-name"
              className="mb-[1.5vh] text-[clamp(0.85rem,1.3vw,1.6rem)] font-medium uppercase tracking-[0.3em] text-white/75"
              initial={{ opacity: 0, y: 12, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.8, ease: EASE_OUT } }}
              exit={{ opacity: 0, filter: "blur(6px)", transition: { duration: 0.3 } }}
            >
              {exhibitName}
              <span className="mt-2 block text-[0.75em] tracking-[0.22em] text-gold-soft">{L.journey[lang]}</span>
            </motion.p>
          )}
        </AnimatePresence>
        {!resting && (
          <motion.div
            layoutId="journey-year"
            transition={SPRING_SOFT}
            initial={state.stage === "intro" ? { opacity: 0, scale: 0.92, filter: "blur(12px)" } : false}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            className="drop-shadow-[0_6px_40px_rgba(0,0,0,0.55)]"
          >
            <YearCounter
              year={era.year}
              circa={era.circa}
              lang={lang}
              className="font-serif text-[clamp(4.5rem,13vw,15rem)] leading-none"
            />
          </motion.div>
        )}
        <AnimatePresence mode="wait">
          {!resting && (
            <motion.p
              key={`center-era-${era.id}`}
              lang={lang}
              className="mt-[1.2vh] font-serif text-[clamp(1.2rem,2.2vw,2.6rem)] text-white/90 drop-shadow-[0_2px_20px_rgba(0,0,0,0.6)]"
              initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.5, delay: 0.15, ease: EASE_OUT } }}
              exit={{ opacity: 0, filter: "blur(6px)", transition: { duration: 0.2 } }}
            >
              {era.name[lang]}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Top-left: resting year and breadcrumb. Top-centre stays free for the HUD. */}
      {resting && (
        <div className="absolute flex max-w-[calc(50vw-230px)] min-w-[14rem] flex-col items-start gap-3" style={{ left: PAD_X, top: TOP }}>
          <motion.div layoutId="journey-year" transition={SPRING_SOFT} className="drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]">
            <YearCounter year={era.year} circa={era.circa} lang={lang} className="font-serif text-[clamp(3rem,6vw,7rem)] leading-none" />
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: -6, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.5, delay: 0.25, ease: EASE_OUT }}
            className={`flex max-w-full items-center gap-2 rounded-full py-1.5 pr-5 ${inSubScene ? "pl-1.5" : "pl-5"} ${GLASS}`}
          >
            {inSubScene && (
              <button
                type="button"
                {...{ [INTERACTIVE_ATTR]: "" }}
                aria-label={L.back[lang]}
                onClick={stepBack}
                className="grid size-16 shrink-0 place-items-center rounded-full bg-white/15 transition-colors hover:bg-white/25"
              >
                <ChevronLeft className="size-7" strokeWidth={2.25} />
              </button>
            )}
            <p lang={lang} className="flex min-w-0 items-center gap-1.5 text-[clamp(0.8rem,1vw,1.15rem)] font-medium text-white/90">
              <span className="truncate">{era.name[lang]}</span>
              <ChevronRight className="size-[1.1em] shrink-0 text-white/50" />
              <span className="truncate text-gold-soft">{scene.title[lang]}</span>
            </p>
          </motion.div>
        </div>
      )}

      {/* Top-right: leave the journey. */}
      <motion.div
        className="absolute"
        style={{ right: PAD_X, top: TOP }}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.9, ease: EASE_OUT }}
      >
        <button
          type="button"
          {...{ [INTERACTIVE_ATTR]: "" }}
          aria-label={L.exit[lang]}
          onClick={onExit}
          className={`flex h-16 items-center gap-2.5 rounded-full pl-5 pr-6 text-[clamp(0.85rem,1vw,1.15rem)] font-medium ${GLASS}`}
        >
          <X className="size-6" strokeWidth={2.25} />
          <span className="hidden sm:inline">{L.exit[lang]}</span>
        </button>
      </motion.div>

      {/* Bottom-left text card, above the timeline. */}
      <div
        ref={cardRef}
        className="absolute w-[min(36rem,calc(100vw-40px))] md:w-[min(36rem,44vw)]"
        style={{ left: PAD_X, bottom: `calc(${DIAL_BOTTOM} + ${DIAL_H} + clamp(12px, 2vh, 28px))` }}
      >
        <motion.div
          initial={{ opacity: 0, y: 24, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ ...SPRING_SOFT, delay: 1.2 }}
          className={`overflow-hidden rounded-[clamp(20px,1.8vw,32px)] p-[clamp(18px,1.8vw,32px)] ${GLASS_DARK}`}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={sceneKey} lang={lang} variants={cardVariants} initial="enter" animate="center" exit="exit">
              <h2 className="font-serif text-[clamp(1.6rem,2.6vw,3rem)] leading-[1.1] text-white">{era.name[lang]}</h2>
              <p className="mt-2 text-[clamp(0.75rem,0.9vw,1.05rem)] font-semibold uppercase tracking-[0.16em] text-gold-soft">
                {scene.title[lang]}
              </p>
              <p className="mt-3 text-[clamp(0.95rem,1.15vw,1.35rem)] leading-relaxed text-white/85">{scene.caption[lang]}</p>
              <p className="mt-4 text-[clamp(0.65rem,0.72vw,0.85rem)] leading-snug text-white/50">{credit(scene)}</p>
            </motion.div>
          </AnimatePresence>
          <p lang={lang} className="mt-2 flex items-center gap-1.5 text-[clamp(0.62rem,0.68vw,0.8rem)] text-white/40">
            <Sparkles className="size-[1.1em] shrink-0" />
            {L.aiNote[lang]}
          </p>
        </motion.div>
      </div>

      {/* Timeline: centred, with side margins wide enough to clear the camera badge. */}
      <motion.div
        className="absolute left-1/2 flex justify-center [&>*]:max-w-full"
        style={{ x: "-50%", bottom: DIAL_BOTTOM, height: DIAL_H, width: DIAL_W }}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...SPRING_SOFT, delay: 1.1 }}
      >
        <TimeDial eras={eras} lang={lang} position={position} index={state.index} onSelect={(i) => glideTo(clampEra(i, count))} />
      </motion.div>

      {/* Opening: fade from black. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-black"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 1.4, delay: 0.25, ease: EASE_OUT }}
      />
    </div>
  );
}

// --- crop-aware photo layout ---------------------------------------------------------------------
// Measured on resize only (ResizeObserver), never per frame. Hotspots live inside the Ken Burns layer,
// so once placed they ride along with every zoom, drift and parallax tilt.

type Box = { x: number; y: number; w: number; h: number };
type View = { w: number; h: number };
/** Static scale of the parallax layer (see the photo world in JourneyScene). */
const PARALLAX_SCALE = 1.06;
/** Ken Burns runs 1.06 → 1.16 around the focus; place things for the middle of that drift. */
const KB_FROM = 1.06;
const KB_TO = 1.16;
const KB_MID = (KB_FROM + KB_TO) / 2;
const KB_PAN = 0.04;
const SAFE_TOP = 140;
const SAFE_SIDE = 32;
const SAFE_ABOVE_DIAL = 48;
const CARD_GAP = 14;

const clampTo = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
const cssClamp = (lo: number, v: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Same numbers as the CSS clamp()s of HOTSPOT, DIAL_BOTTOM and DIAL_H. */
const hotspotSize = (view: View) => cssClamp(72, view.w * 0.048, 112);
const dialClearance = (view: View) => cssClamp(16, view.h * 0.025, 32) + cssClamp(96, view.h * 0.12, 150) + SAFE_ABOVE_DIAL;

type SpotPlace = {
  /** Where the button's dot sits, px inside the photo box. */
  left: number;
  top: number;
  /** Offset from the dot to the real spot when the dot had to be moved on screen (px, 0 = not moved). */
  dx: number;
  dy: number;
  flip: boolean;
};
type PhotoLayout = { box: Box; spots: SpotPlace[] };

/**
 * Crops the photo like object-cover, but pans the crop so the scene's hotspots land inside the safe
 * area (below the top bar, above the timeline, off the sides) when the photo allows it. Hotspots that
 * still fall outside are pulled into the safe area (and out from under the caption card) and keep a
 * leader line to their real spot.
 */
function layoutPhoto(scene: ReadyScene, view: View, card: Box | null): PhotoLayout {
  const ar = scene.image.width / scene.image.height;
  const bw = Math.max(view.w, view.h * ar);
  const bh = Math.max(view.h, view.w / ar);
  const r = hotspotSize(view) / 2;
  const { x: fx, y: fy } = scene.focus;

  // Safe rectangle for the dot's centre, in screen px.
  const safe = { l: SAFE_SIDE + r, r: view.w - SAFE_SIDE - r, t: SAFE_TOP + r * 0.4, b: view.h - dialClearance(view) - r };

  // Screen ↔ photo-box mapping through the parallax scale (about the screen centre) and the mid Ken Burns
  // state (scale about the focus plus its small pan).
  const kbX = (c: number) => fx + KB_MID * (c - fx) + (0.5 - fx) * KB_PAN * 0.5;
  const kbY = (c: number) => fy + KB_MID * (c - fy) + (0.5 - fy) * KB_PAN * 0.5;
  const toPre = (s: number, len: number) => (s - len / 2) / PARALLAX_SCALE + len / 2;
  const toScreen = (pre: number, len: number) => len / 2 + PARALLAX_SCALE * (pre - len / 2);

  const pan = (len: number, boxLen: number, coords: number[], lo: number, hi: number) => {
    const centred = (len - boxLen) / 2;
    if (coords.length === 0) return centred;
    const min = Math.min(...coords) * boxLen;
    const max = Math.max(...coords) * boxLen;
    const from = toPre(lo, len) - min;
    const to = toPre(hi, len) - max;
    // Closest to the centred crop that fits every hotspot; if they cannot all fit, centre their span.
    const target = from <= to ? clampTo(centred, from, to) : (from + to) / 2;
    return clampTo(target, len - boxLen, 0);
  };

  const box: Box = {
    x: pan(view.w, bw, scene.hotspots.map((h) => kbX(h.x)), safe.l, safe.r),
    y: pan(view.h, bh, scene.hotspots.map((h) => kbY(h.y)), safe.t, safe.b),
    w: bw,
    h: bh,
  };

  const spots = scene.hotspots.map((h): SpotPlace => {
    const realX = toScreen(box.x + kbX(h.x) * bw, view.w);
    const realY = toScreen(box.y + kbY(h.y) * bh, view.h);
    let sx = clampTo(realX, safe.l, safe.r);
    let sy = clampTo(realY, safe.t, safe.b);
    if (card) {
      const c = { l: card.x - r - CARD_GAP, r: card.x + card.w + r + CARD_GAP, t: card.y - r - CARD_GAP, b: card.y + card.h + r + CARD_GAP };
      if (sx > c.l && sx < c.r && sy > c.t && sy < c.b) {
        // Step out of the card the short way: up above it, or to its right.
        const up = sy - c.t;
        const right = c.r - sx;
        if ((up <= right || c.r > safe.r) && c.t >= safe.t) sy = c.t;
        else sx = Math.min(c.r, safe.r);
      }
    }
    // Back from screen px to px inside the photo box (undo parallax, box offset and Ken Burns).
    const unKb = (pre: number, offset: number, len: number, f: number) =>
      (f + ((pre - offset) / len - f - (0.5 - f) * KB_PAN * 0.5) / KB_MID) * len;
    const left = unKb(toPre(sx, view.w), box.x, bw, fx);
    const top = unKb(toPre(sy, view.h), box.y, bh, fy);
    const dx = h.x * bw - left;
    const dy = h.y * bh - top;
    const moved = Math.hypot(dx, dy) > 6;
    return { left, top, dx: moved ? dx : 0, dy: moved ? dy : 0, flip: sx > view.w * 0.62 };
  });

  return { box, spots };
}

/** Layout box of an element (offset* ignore transforms), refreshed by ResizeObserver. */
function useLayoutBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () =>
      setBox((prev) => {
        const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
        return prev && prev.x === next.x && prev.y === next.y && prev.w === next.w && prev.h === next.h ? prev : next;
      });
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, box] as const;
}

type ScenePhotoProps = {
  scene: ReadyScene;
  lang: Lang;
  move: Move;
  layout: PhotoLayout;
  showHotspots: boolean;
  onWalk: (to: string, x: number, y: number) => void;
};

/**
 * One scene's photo as a real box with the photo's aspect ratio (object-cover sized, crop chosen by
 * layoutPhoto), so zoom origins use photo coordinates directly and hotspots stay glued to the image.
 */
function ScenePhoto({ scene, lang, move, layout, showHotspots, onWalk }: ScenePhotoProps) {
  const present = useIsPresent();
  const { x: fx, y: fy } = scene.focus;
  const { box } = layout;

  return (
    <motion.div
      className={`absolute ${present ? "" : "pointer-events-none"}`}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, willChange: "transform, filter, opacity" }}
      custom={move}
      variants={photoVariants}
      initial="enter"
      animate="center"
      exit="exit"
    >
      {/* Ken Burns: a slow drift into the scene's point of interest. */}
      <motion.div
        className="absolute inset-0"
        style={{ originX: fx, originY: fy }}
        initial={{ scale: KB_FROM, x: "0%", y: "0%" }}
        animate={{ scale: KB_TO, x: pct((0.5 - fx) * KB_PAN), y: pct((0.5 - fy) * KB_PAN) }}
        transition={{ duration: 24, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={scene.image.src}
          alt={scene.title[lang]}
          draggable={false}
          decoding="async"
          className="absolute inset-0 h-full w-full select-none object-cover"
        />
        {scene.hotspots.map((h, i) => (
          <Hotspot
            key={`${h.to}-${h.x}-${h.y}`}
            place={layout.spots[i]}
            label={h.label[lang]}
            lang={lang}
            visible={showHotspots && present}
            onWalk={() => onWalk(h.to, h.x, h.y)}
          />
        ))}
      </motion.div>
    </motion.div>
  );
}

type HotspotProps = { place: SpotPlace; label: string; lang: Lang; visible: boolean; onWalk: () => void };

function Hotspot({ place, label, lang, visible, onWalk }: HotspotProps) {
  const { left, top, dx, dy, flip } = place;
  const moved = dx !== 0 || dy !== 0;
  const length = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
    // A zero-size anchor at the dot's centre: the scale-in grows from the dot, the leader starts there.
    <motion.div
      className="absolute size-0"
      style={{ left, top, pointerEvents: visible ? "auto" : "none" }}
      initial={false}
      animate={visible ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
      transition={visible ? { ...SPRING_SOFT, delay: 0.5 } : { duration: 0.25 }}
    >
      {moved && (
        <>
          {/* The dot had to move into view: a dashed leader still points at the real spot. */}
          <span
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 h-0.5 origin-left"
            style={{
              width: length,
              transform: `translateY(-50%) rotate(${angle}deg)`,
              background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.85) 0 8px, transparent 8px 14px)",
              maskImage: "linear-gradient(90deg, transparent 0, #000 40px)",
            }}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.25),0_0_18px_rgba(255,255,255,0.8)]"
            style={{ left: dx, top: dy }}
          />
        </>
      )}
      <div
        className="absolute top-0"
        style={{
          left: 0,
          transform: flip ? `translate(calc(-100% + ${HOTSPOT} / 2), -50%)` : `translate(calc(${HOTSPOT} / -2), -50%)`,
        }}
      >
        <button
          type="button"
          {...{ [INTERACTIVE_ATTR]: "" }}
          aria-label={label}
          lang={lang}
          onClick={onWalk}
          className={`group flex items-center gap-3 rounded-full ${flip ? "flex-row-reverse" : ""}`}
        >
          <span className="relative grid shrink-0 place-items-center rounded-full" style={{ width: HOTSPOT, height: HOTSPOT }}>
            <motion.span
              aria-hidden
              className="absolute inset-[14%] rounded-full border-2 border-white/70"
              animate={{ scale: [1, 1.55], opacity: [0.7, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }}
            />
            <motion.span
              aria-hidden
              className={`absolute inset-[14%] grid place-items-center rounded-full ${GLASS}`}
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            >
              <Footprints className="size-[42%] text-white" strokeWidth={2} />
            </motion.span>
          </span>
          <span
            className={`whitespace-nowrap rounded-full px-4 py-2 text-[clamp(0.85rem,1vw,1.2rem)] font-medium text-white ${GLASS_DARK}`}
          >
            {label}
          </span>
        </button>
      </div>
    </motion.div>
  );
}
