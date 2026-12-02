"use client";
// Kiosk overview: an endless 3D cover-flow of exhibits. Hand pinch-drag (through the ref handle), mouse and
// touch drag, the wheel, the dots and external index changes all drive ONE continuous `position` motion value,
// so the cards move every frame without a React render.
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  type Ref,
  type WheelEvent as ReactWheelEvent,
} from "react";
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "motion/react";
import { DRAG_CARDS_PER_SCREEN, flingTarget, indexAt, nearestPosition, wrappedOffset } from "@/lib/gestures/carousel";
import { eraFor, textFor } from "@/lib/exhibits/view";
import type { Exhibit } from "@/lib/exhibits/types";
import { mediaUrl } from "@/lib/storage/media";
import type { Lang } from "@/lib/i18n/locales";
import { t } from "@/lib/i18n/dictionary";
import { EASE_OUT, INTERACTIVE_ATTR, SPRING, SPRING_SOFT, photoLayoutId, type Dispatch } from "@/components/kiosk/kiosk-ui";

export type GalleryHandle = {
  /** Hand pinch-drag in progress. dx = TOTAL horizontal displacement since the pinch started, in screen widths (negative = hand moved left). */
  dragBy(dx: number): void;
  /** Pinch released. dx as above; vx = release velocity in screen widths per second. */
  release(dx: number, vx: number): void;
};

type GalleryProps = { exhibits: Exhibit[]; lang: Lang; index: number; dispatch: Dispatch; ref?: Ref<GalleryHandle> };

const L = {
  open: { kk: "Ашу", ru: "Открыть", en: "Open" },
  pages: { kk: "Экспонаттарды таңдау", ru: "Выбор экспоната", en: "Choose an exhibit" },
} satisfies Record<string, Record<Lang, string>>;

const DWELL = { [INTERACTIVE_ATTR]: "" };

/** Neighbour spacing, in % of the card's own width. */
const SPREAD = 62;
const TILT_DEG = 38;
const MAX_TILT_DEG = 60;
/** Cap on the carried release velocity, in cards per second, so a wild flick still settles calmly. */
const MAX_CARD_VELOCITY = 14;
const DRAG_THRESHOLD_PX = 8;
const VELOCITY_WINDOW_MS = 100;
/** A pointer that rested this long before release is not flinging. */
const STILL_MS = 80;
const WHEEL_THROTTLE_MS = 450;

const OVERLAY =
  "radial-gradient(120% 85% at 50% 42%, rgba(20,44,82,0.10) 0%, rgba(20,44,82,0.50) 58%, rgba(8,18,38,0.92) 100%)," +
  "linear-gradient(180deg, rgba(14,30,58,0.78) 0%, rgba(14,30,58,0.12) 26%, rgba(14,30,58,0.18) 62%, rgba(8,18,38,0.94) 100%)";
const BAND_MASK = "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** A lone card follows the drag a little and springs back, instead of wrapping onto itself. */
const rubber = (v: number) => 0.35 * Math.tanh(v / 0.35);

/**
 * Cards fade out beyond two neighbours, and also near the ring's seam (|offset| → n/2) where a card jumps from
 * one side to the other; for small galleries (n = 2, 3) that hides the jump.
 */
function cardOpacity(offset: number, count: number): number {
  const a = Math.abs(offset);
  const far = a <= 2 ? 1 : Math.max(0, 3 - a);
  const seam = count <= 1 ? 1 : clamp((count / 2 - a) / 0.5, 0, 1);
  return far * seam;
}

type Sample = { x: number; t: number };

/** Pointer velocity in px per second over the last VELOCITY_WINDOW_MS. */
function velocityOf(samples: Sample[], now: number): number {
  const last = samples[samples.length - 1];
  if (!last || now - last.t > STILL_MS) return 0;
  const first = samples.find((s) => last.t - s.t <= VELOCITY_WINDOW_MS) ?? last;
  const dt = last.t - first.t;
  return dt > 0 ? ((last.x - first.x) / dt) * 1000 : 0;
}

export function Gallery({ exhibits, lang, index, dispatch, ref }: GalleryProps) {
  const n = exhibits.length;
  const position = useMotionValue(index);
  /** Where the position is heading (continuous). Our own goto must not trigger a second animation. */
  const target = useRef(index);
  const anim = useRef<{ stop(): void } | null>(null);
  const dragStart = useRef<number | null>(null);
  const pointer = useRef<{ id: number; startX: number; active: boolean; samples: Sample[] } | null>(null);
  const suppressClick = useRef(false);
  const lastWheel = useRef(-Infinity);
  const sizer = useRef<HTMLDivElement>(null);
  const [cardWidth, setCardWidth] = useState(640);
  // The card nearest the centre, updated only when it changes (not per frame): drives caption, backdrop and dots.
  const [live, setLive] = useState(index);
  const liveRef = useRef(index);

  useMotionValueEvent(position, "change", (p) => {
    if (n === 0) return;
    const i = indexAt(p, n);
    if (i !== liveRef.current) {
      liveRef.current = i;
      setLive(i);
    }
  });

  useEffect(() => {
    const el = sizer.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCardWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const springTo = useCallback(
    (to: number, velocity?: number) => {
      anim.current?.stop();
      target.current = to;
      anim.current = animate(position, to, velocity === undefined ? SPRING_SOFT : { ...SPRING_SOFT, velocity });
    },
    [position],
  );

  useEffect(() => () => anim.current?.stop(), []);

  // Index changed from outside (keyboard, swipe, dots): glide the short way round. Skipped mid-drag; the
  // release settles the index then.
  useEffect(() => {
    if (n === 0 || dragStart.current !== null) return;
    if (indexAt(target.current, n) === index) return;
    springTo(nearestPosition(index, target.current, n));
  }, [index, n, springTo]);

  const dragBy = useCallback(
    (dx: number) => {
      if (n === 0) return;
      if (dragStart.current === null) {
        anim.current?.stop();
        dragStart.current = position.get();
      }
      const moved = -dx * DRAG_CARDS_PER_SCREEN;
      position.set(dragStart.current + (n === 1 ? rubber(moved) : moved));
    },
    [n, position],
  );

  const release = useCallback(
    (dx: number, vx: number) => {
      const start = dragStart.current ?? position.get();
      dragStart.current = null;
      if (n === 0) return;
      if (n === 1) {
        springTo(Math.round(start));
        return;
      }
      const to = flingTarget(start, dx, vx);
      springTo(to, clamp(-vx * DRAG_CARDS_PER_SCREEN, -MAX_CARD_VELOCITY, MAX_CARD_VELOCITY));
      const i = indexAt(to, n);
      if (i !== index) dispatch({ type: "goto", index: i });
    },
    [n, index, dispatch, position, springTo],
  );

  useImperativeHandle(ref, () => ({ dragBy, release }), [dragBy, release]);

  // --- Mouse / touch drag on the stage (same maths as the hand) ---------------------------------
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || pointer.current) return;
    pointer.current = { id: e.pointerId, startX: e.clientX, active: false, samples: [{ x: e.clientX, t: e.timeStamp }] };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    const px = e.clientX - p.startX;
    if (!p.active) {
      if (Math.abs(px) < DRAG_THRESHOLD_PX) return;
      p.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    p.samples.push({ x: e.clientX, t: e.timeStamp });
    if (p.samples.length > 24) p.samples.shift();
    dragBy(px / window.innerWidth);
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>, fling: boolean) => {
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    pointer.current = null;
    if (!p.active) return;
    const width = window.innerWidth;
    release((e.clientX - p.startX) / width, fling ? velocityOf(p.samples, e.timeStamp) / width : 0);
    // The click that follows this pointerup belongs to the drag, not to a card.
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
  };

  const onClickCapture = (e: ReactMouseEvent) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    e.stopPropagation();
    e.preventDefault();
  };

  const onWheel = (e: ReactWheelEvent) => {
    if (n < 2) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 4 || e.timeStamp - lastWheel.current < WHEEL_THROTTLE_MS) return;
    lastWheel.current = e.timeStamp;
    dispatch({ type: delta > 0 ? "next" : "prev" });
  };

  if (n === 0) return null;

  const shownIndex = live < n ? live : index;
  const shown = exhibits[shownIndex]!;
  const radius = Math.round(clamp(cardWidth * 0.05, 18, 64));

  return (
    <section
      aria-label={t("allExhibits", lang)}
      aria-roledescription="carousel"
      onWheel={onWheel}
      className="absolute inset-0 overflow-hidden overscroll-none bg-lapis-deep text-white select-none [--card-h:min(34.5vw,58dvh,100dvh_-_430px)] [--card-w:calc(var(--card-h)*4/3)] max-sm:[--card-h:min(56vw,40dvh)]"
    >
      <Ambient photo={mediaUrl(shown.photo)} />

      <div className="absolute inset-x-0 top-[110px] bottom-[130px] flex flex-col items-center justify-center gap-[clamp(0.25rem,1.2vh,1.25rem)]">
        <header className="flex flex-col items-center gap-[clamp(0.4rem,1vh,0.9rem)]">
          <div aria-hidden className="ornament-band h-[clamp(0.6rem,1.1vh,1.1rem)] w-[min(26rem,52vw)] opacity-70" style={{ maskImage: BAND_MASK }} />
          <h2 className="text-[clamp(0.8rem,min(1vw,1.9vh),1.4rem)] font-semibold tracking-[0.3em] text-gold-soft uppercase">
            {t("allExhibits", lang)}
            <span className="ml-3 text-white/45 tabular-nums">{n}</span>
          </h2>
        </header>

        <div
          className="relative grid w-full touch-none place-items-center"
          style={{ height: "calc(var(--card-h) * 1.08)", perspective: "calc(var(--card-w) * 2)" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endPointer(e, true)}
          onPointerCancel={(e) => endPointer(e, false)}
          onClickCapture={onClickCapture}
        >
          <div ref={sizer} aria-hidden className="invisible col-start-1 row-start-1 h-[var(--card-h)] w-[var(--card-w)]" />
          {exhibits.map((exhibit, i) => (
            <Card
              key={`${exhibit.id}-${n}`}
              exhibit={exhibit}
              i={i}
              count={n}
              lang={lang}
              position={position}
              cardWidth={cardWidth}
              radius={radius}
              focused={i === index}
              onActivate={() => dispatch(i === index ? { type: "open", index: i } : { type: "goto", index: i })}
            />
          ))}
        </div>

        <Caption exhibit={shown} lang={lang} />

        {n > 1 && (
          <nav aria-label={L.pages[lang]} className="flex max-w-[80vw] flex-wrap justify-center">
            {exhibits.map((exhibit, i) => {
              const active = i === shownIndex;
              return (
                <button
                  key={exhibit.id}
                  type="button"
                  {...DWELL}
                  aria-label={`${i + 1} / ${n}: ${textFor(exhibit, lang)?.text.name ?? exhibit.id}`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => i !== index && dispatch({ type: "goto", index: i })}
                  className="grid h-16 w-[clamp(2.5rem,3vw,3.75rem)] place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-gold-soft"
                >
                  <motion.span
                    layout
                    transition={SPRING}
                    className={`block h-[clamp(0.5rem,0.7vw,0.85rem)] ${active ? "w-[clamp(1.75rem,2.4vw,3rem)] bg-gold-soft" : "w-[clamp(0.5rem,0.7vw,0.85rem)] bg-white/40"}`}
                    style={{ borderRadius: 999 }}
                  />
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </section>
  );
}

type CardProps = {
  exhibit: Exhibit;
  i: number;
  count: number;
  lang: Lang;
  position: MotionValue<number>;
  cardWidth: number;
  radius: number;
  focused: boolean;
  onActivate: () => void;
};

function Card({ exhibit, i, count, lang, position, cardWidth, radius, focused, onActivate }: CardProps) {
  const offset = useTransform(position, (p) => wrappedOffset(i, p, count));
  const x = useTransform(offset, (o) => `${o * SPREAD}%`);
  const rotateY = useTransform(offset, (o) => clamp(-o * TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG));
  const scale = useTransform(offset, (o) => 1 - Math.min(Math.abs(o), 2) * 0.11);
  const z = useTransform(offset, (o) => -Math.min(Math.abs(o), 3) * cardWidth * 0.22);
  const opacity = useTransform(offset, (o) => cardOpacity(o, count));
  const visibility = useTransform(opacity, (v) => (v < 0.01 ? "hidden" : "visible"));
  const zIndex = useTransform(offset, (o) => 100 - Math.round(Math.abs(o) * 10));
  const dim = useTransform(offset, (o) => Math.min(Math.abs(o), 1.5) * 0.3);
  const shadow = useTransform(offset, (o) => 1 - Math.min(Math.abs(o), 1));

  const name = textFor(exhibit, lang)?.text.name ?? exhibit.id;
  const photo = mediaUrl(exhibit.photo);

  return (
    <motion.div
      className="relative col-start-1 row-start-1 h-[var(--card-h)] w-[var(--card-w)]"
      style={{ x, rotateY, scale, z, opacity, zIndex, visibility }}
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-x-[10%] -bottom-[8%] h-[14%] rounded-[50%] bg-black/70 blur-2xl"
        style={{ opacity: shadow }}
      />
      <button
        type="button"
        {...DWELL}
        aria-label={focused ? `${L.open[lang]}: ${name}` : name}
        aria-current={focused ? "true" : undefined}
        onClick={onActivate}
        className="relative block h-full w-full shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] outline-none focus-visible:ring-4 focus-visible:ring-gold-soft"
        style={{ borderRadius: radius }}
      >
        <motion.div
          layoutId={focused ? photoLayoutId(exhibit.id) : undefined}
          className="absolute inset-0 overflow-hidden bg-lapis"
          style={{ borderRadius: radius }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" draggable={false} decoding="async" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full w-full place-items-center bg-[radial-gradient(circle_at_50%_35%,var(--lapis)_0%,var(--lapis-deep)_75%)]">
              <div className="flex flex-col items-center gap-4">
                <span lang={textFor(exhibit, lang)?.text.lang} className="font-serif text-[calc(var(--card-h)*0.3)] leading-none text-gold-soft/80">
                  {name.charAt(0)}
                </span>
                <div aria-hidden className="ornament-band h-5 w-[60%] min-w-32 opacity-60" />
              </div>
            </div>
          )}
        </motion.div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(160deg,rgba(255,255,255,0.16)_0%,transparent_36%)] ring-1 ring-white/15 ring-inset"
          style={{ borderRadius: radius }}
        />
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-black" style={{ borderRadius: radius, opacity: dim }} />
      </button>
    </motion.div>
  );
}

function Caption({ exhibit, lang }: { exhibit: Exhibit; lang: Lang }) {
  const picked = textFor(exhibit, lang);
  const era = eraFor(exhibit, lang);
  return (
    <div className="relative flex w-full max-w-[min(72rem,86vw)] justify-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={`${exhibit.id}-${lang}`}
          className="flex flex-col items-center text-center"
          initial={{ opacity: 0, y: 18, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -14, filter: "blur(10px)" }}
          transition={{ duration: 0.45, ease: EASE_OUT }}
        >
          {era && (
            <span
              lang={exhibit.era?.[lang] ? lang : undefined}
              className="rounded-full bg-gold/90 px-[1.1em] py-[0.3em] text-[clamp(0.8rem,min(1vw,1.9vh),1.35rem)] font-semibold tracking-wide text-white shadow-[0_6px_24px_rgba(0,0,0,0.35)]"
            >
              {era}
            </span>
          )}
          <h3
            lang={picked?.text.lang}
            className="mt-[clamp(0.4rem,1vh,1rem)] line-clamp-2 font-serif text-[clamp(1.5rem,min(3.2vw,5.4vh),5.5rem)] leading-[1.08] font-semibold text-balance drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]"
          >
            {picked?.text.name ?? exhibit.id}
          </h3>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** The focused exhibit's photo, heavily blurred, cross-fading behind everything. */
function Ambient({ photo }: { photo: string | null }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div
        className="absolute -inset-[8%]"
        animate={{ x: ["-2%", "2%", "-2%"], y: ["1.5%", "-1.5%", "1.5%"], rotate: [0, 1.5, 0] }}
        transition={{ duration: 48, repeat: Infinity, ease: "easeInOut" }}
      >
        <AnimatePresence initial={false}>
          {photo && (
            // Blurring a small image and scaling it up is far cheaper than blurring a full-screen one.
            <motion.img
              key={photo}
              src={photo}
              alt=""
              className="absolute inset-[30%] h-[40%] w-[40%] object-cover"
              style={{ scale: 3.3, filter: "blur(20px) saturate(1.6)" }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.9 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: EASE_OUT }}
            />
          )}
        </AnimatePresence>
      </motion.div>
      <div className="absolute inset-0" style={{ background: OVERLAY }} />
    </div>
  );
}
