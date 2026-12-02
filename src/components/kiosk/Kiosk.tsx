"use client";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useMotionValue } from "motion/react";
import type { Exhibit } from "@/lib/exhibits/types";
import { textFor } from "@/lib/exhibits/view";
import type { Lang } from "@/lib/i18n/locales";
import { GestureInterpreter, type HandFrame } from "@/lib/gestures/interpreter";
import { HandPointer, type PointerEvent as HandEvent } from "@/lib/gestures/hand-pointer";
import { DwellTimer } from "@/lib/gestures/dwell";
import { wrappedOffset } from "@/lib/gestures/carousel";
import { actionForGesture, actionForKey, initialKioskState, kioskReducer, type KioskAction, type KioskState } from "@/lib/gestures/kiosk-state";
import { K, type ToastKind } from "@/lib/gestures/labels";
import { useHandTracking } from "@/components/kiosk/useHandTracking";
import { Gallery, type GalleryHandle } from "@/components/kiosk/Gallery";
import { ExhibitScene, type StoryHandle } from "@/components/kiosk/ExhibitScene";
import { AttractScreen } from "@/components/kiosk/AttractScreen";
import { HandCursor } from "@/components/kiosk/HandCursor";
import { CameraBadge, GestureDock, HudPill, TopBar } from "@/components/kiosk/KioskChrome";
import { JourneyScene, type JourneyHandle } from "@/components/kiosk/journey/JourneyScene";
import { useNarrator } from "@/components/kiosk/narration/useNarrator";
import { NarrationPill } from "@/components/kiosk/narration/NarrationPill";
import { Subtitles } from "@/components/kiosk/narration/Subtitles";
import { ChatSheet } from "@/components/kiosk/chat/ChatSheet";
import { scriptFor, type ScriptEvent } from "@/lib/narration/script";
import { transcriptCues } from "@/lib/exhibits/read-aloud";
import type { ReadyJourney } from "@/lib/journey/schema";
import { EASE_OUT, HOVER_ATTR, INTERACTIVE_ATTR, PRESS_ATTR, type Direction, type HudState } from "@/components/kiosk/kiosk-ui";

/** No hand, key or mouse for this long → back to the attract screen for the next visitor. */
const IDLE_MS = 45_000;
/** A hand must stay in view this long to wake the kiosk (people walking past should not). */
const WAKE_HAND_MS = 350;
/** Pinch travel (screen share) after which a pinch is a drag, matching the tap tolerance of HandPointer. */
const DRAG_START = 0.035;
/** Pinch-drag on an exhibit (no story open) of this length flips to the next/previous one. */
const FLIP_DX = 0.12;
const TOAST_MS = 1800;
/** Toasts for actions whose effect is already obvious on screen stay hidden. */
const SILENT_TOASTS: ReadonlySet<ToastKind> = new Set(["next", "prev", "open", "overview"]);

type CursorState = { visible: boolean; pinching: boolean; hovering: boolean };
type DragMode = "gallery" | "story" | "flip" | "timeline" | null;

/** Mutable per-session input state; lives in a ref because it changes on every camera frame. */
type InputState = {
  interpreter: GestureInterpreter;
  pointer: HandPointer;
  dwell: DwellTimer<HTMLElement>;
  hovered: HTMLElement | null;
  pressed: HTMLElement | null;
  drag: DragMode;
  dragging: boolean;
  handSince: number | null;
  lastActivity: number;
};
const createInputState = (): InputState => ({
  interpreter: new GestureInterpreter(),
  pointer: new HandPointer(),
  dwell: new DwellTimer<HTMLElement>(),
  hovered: null,
  pressed: null,
  drag: null,
  dragging: false,
  handSince: null,
  lastActivity: performance.now(),
});

/** localStorage key for the visitor's input choice (a per-device convenience, not shared state). */
const INPUT_KEY = "kiosk.input";
/** The visitor must stay this long on a place before its narration is requested. */
const NARRATION_SETTLE_MS = 650;
/** A horizontal swipe of at least this many pixels, done within this time, flips to the next exhibit / era. */
const SWIPE_PX = 60;
const SWIPE_MAX_MS = 700;

/** ?input=touch|gestures in the URL, else the remembered choice, else touch on phones and tablets. */
function initialInputMode(): "gestures" | "touch" {
  const fromUrl = new URLSearchParams(location.search).get("input");
  if (fromUrl === "touch" || fromUrl === "gestures") return fromUrl;
  try {
    const saved = localStorage.getItem(INPUT_KEY);
    if (saved === "touch" || saved === "gestures") return saved;
  } catch {
    // storage unavailable: fall through to the device check
  }
  const phoneLike = matchMedia("(pointer: coarse)").matches && !matchMedia("(pointer: fine)").matches;
  return phoneLike ? "touch" : "gestures";
}

const NO_HUD: HudState = { hand: false, gesture: "None", hold: null, holdProgress: 0, pinching: false, pointing: false };

/** The interactive element under a screen point, ignoring full-screen ones (the attract backdrop). */
function interactiveAt(x: number, y: number): HTMLElement | null {
  const hit = document.elementFromPoint(x, y);
  return hit instanceof Element ? hit.closest<HTMLElement>(`[${INTERACTIVE_ATTR}]`) : null;
}
const isHuge = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width * r.height > window.innerWidth * window.innerHeight * 0.6;
};

/**
 * Full-screen touchless kiosk. The hand drives a visionOS-style cursor (hover + pinch to click,
 * pinch-drag to scroll); canned gestures (palm swipe, fist, victory) are shortcuts. Keyboard and
 * mouse go through the same reducer.
 */
export function Kiosk({
  exhibits,
  initialLang,
  journeys = {},
  initialState,
}: {
  exhibits: Exhibit[];
  initialLang: Lang;
  /** Journeys through time by exhibit id (data/journeys). */
  journeys?: Record<string, ReadyJourney>;
  /** Deep link from the visitor site (`?exhibit=<id>&view=journey`), see initialFromLink. */
  initialState?: KioskState;
}) {
  const count = exhibits.length;
  const [state, dispatch] = useReducer(kioskReducer, initialState ?? initialKioskState(count, initialLang, "attract", "pending"));
  const { lang, view, index, story, toast, input: inputMode } = state;
  const live = useRef(state);
  useEffect(() => {
    live.current = state;
  });

  // Direction of travel for slide transitions (shortest way round the ring).
  const [shown, setShown] = useState({ index, direction: 1 as Direction });
  if (shown.index !== index) {
    setShown({ index, direction: wrappedOffset(index, shown.index, count) >= 0 ? 1 : -1 });
  }

  // --- Hand input ------------------------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gallery = useRef<GalleryHandle>(null);
  const storyRef = useRef<StoryHandle>(null);
  const journeyRef = useRef<JourneyHandle>(null);

  /**
   * Every input (gesture, key) goes through here. Inside a journey, next/prev travel between eras and
   * back first steps out of a walked-into scene; the journey key is ignored for exhibits without one.
   */
  const act = useCallback(
    (a: KioskAction) => {
      const s = live.current;
      if (s.view === "journey") {
        const j = journeyRef.current;
        if (a.type === "next") return j?.nextEra();
        if (a.type === "prev") return j?.prevEra();
        if (a.type === "back" || a.type === "overview") {
          if (!j?.back()) dispatch({ type: "back" });
          return;
        }
      }
      // The chat sheet is open: a palm swipe must not swap the exhibit under the conversation.
      if (s.chat && (a.type === "next" || a.type === "prev")) return;
      if (a.type === "journey" && s.view !== "journey") {
        const ex = exhibits[s.index];
        if (s.view !== "exhibit" || !ex || !journeys[ex.id]) return;
      }
      dispatch(a);
    },
    [exhibits, journeys],
  );
  const input = useRef<InputState | null>(null);
  const io = useCallback(() => (input.current ??= createInputState()), []);

  const cursorX = useMotionValue(-200);
  const cursorY = useMotionValue(-200);
  const dwellProgress = useMotionValue(0);
  const [cursor, setCursor] = useState<CursorState>({ visible: false, pinching: false, hovering: false });
  const [hud, setHud] = useState<HudState>(NO_HUD);

  const updateCursor = useCallback((patch: Partial<CursorState>) => {
    setCursor((c) => {
      const next = { ...c, ...patch };
      return next.visible === c.visible && next.pinching === c.pinching && next.hovering === c.hovering ? c : next;
    });
  }, []);

  const touch = useCallback(() => {
    io().lastActivity = performance.now();
  }, [io]);

  const setHovered = useCallback(
    (el: HTMLElement | null) => {
      const s = io();
      const target = el && !isHuge(el) ? el : null;
      if (s.hovered === target) return;
      s.hovered?.removeAttribute(HOVER_ATTR);
      target?.setAttribute(HOVER_ATTR, "");
      s.hovered = target;
      updateCursor({ hovering: target !== null });
    },
    [io, updateCursor],
  );

  const onPointer = useCallback(
    (e: HandEvent, t: number) => {
      const s = io();
      const view = live.current.view;
      switch (e.type) {
        case "hover": {
          const x = e.x * window.innerWidth;
          const y = e.y * window.innerHeight;
          cursorX.set(x);
          cursorY.set(y);
          if (view === "journey") journeyRef.current?.look(e.x, e.y);
          const el = interactiveAt(x, y);
          if (!s.pressed) setHovered(el);
          // Dwell-to-click only in the deliberate "pointing" pose, never while pinching.
          if (s.interpreter.snapshot.pointing && !s.pointer.isPinching) {
            const r = s.dwell.update(el, t);
            dwellProgress.set(r.progress);
            if (r.fire) r.fire.click();
          } else {
            s.dwell.reset();
            if (dwellProgress.get() !== 0) dwellProgress.set(0);
          }
          updateCursor({ visible: true });
          return;
        }
        case "hover-end":
          setHovered(null);
          s.dwell.reset();
          dwellProgress.set(0);
          updateCursor({ visible: false, pinching: false });
          return;
        case "pinch-start": {
          if (view === "attract") {
            dispatch({ type: "wake" });
            return;
          }
          s.pressed = s.hovered ?? interactiveAt(e.x * window.innerWidth, e.y * window.innerHeight);
          s.pressed?.setAttribute(PRESS_ATTR, "");
          s.drag = view === "overview" ? "gallery" : view === "journey" ? "timeline" : live.current.story ? "story" : "flip";
          s.dragging = false;
          updateCursor({ pinching: true });
          return;
        }
        case "pinch-move": {
          if (!s.dragging && Math.hypot(e.dx, e.dy) > DRAG_START) {
            s.dragging = true;
            s.pressed?.removeAttribute(PRESS_ATTR);
            s.pressed = null;
          }
          if (!s.dragging) return;
          if (s.drag === "gallery") gallery.current?.dragBy(e.dx);
          else if (s.drag === "story") storyRef.current?.dragBy(e.dy);
          else if (s.drag === "timeline") journeyRef.current?.scrubBy(e.dx);
          return;
        }
        case "pinch-end": {
          const pressed = s.pressed;
          pressed?.removeAttribute(PRESS_ATTR);
          s.pressed = null;
          updateCursor({ pinching: false });
          if (s.dragging) {
            if (s.drag === "gallery") gallery.current?.release(e.dx, e.vx);
            else if (s.drag === "story") storyRef.current?.release(e.dy, e.vy);
            else if (s.drag === "timeline") journeyRef.current?.release(e.dx, e.vx);
            else if (s.drag === "flip" && Math.abs(e.dx) > FLIP_DX) dispatch({ type: e.dx < 0 ? "next" : "prev" });
          } else if (e.tap && pressed?.isConnected) {
            pressed.click();
          }
          s.drag = null;
          s.dragging = false;
          return;
        }
      }
    },
    [io, cursorX, cursorY, dwellProgress, setHovered, updateCursor],
  );

  const handleFrame = useCallback(
    (frame: HandFrame | null) => {
      const s = io();
      const t = frame?.t ?? performance.now();
      const pointerEvents = s.pointer.update(frame);
      const pinching = s.pointer.isPinching;
      const gestureEvents = s.interpreter.update(frame ? { ...frame, pinching } : null);

      if (frame) {
        s.lastActivity = performance.now();
        s.handSince ??= t;
        if (live.current.view === "attract" && t - s.handSince >= WAKE_HAND_MS) dispatch({ type: "wake" });
      } else {
        s.handSince = null;
      }

      for (const e of pointerEvents) onPointer(e, t);
      for (const e of gestureEvents) {
        const action = actionForGesture(e);
        if (action) act(action);
      }

      const next: HudState = { ...s.interpreter.snapshot, hand: frame !== null, pinching };
      setHud((h) =>
        h.gesture === next.gesture &&
        h.hold === next.hold &&
        h.hand === next.hand &&
        h.pointing === next.pointing &&
        h.pinching === next.pinching &&
        Math.round(h.holdProgress * 20) === Math.round(next.holdProgress * 20)
          ? h
          : next,
      );
    },
    [io, onPointer, act],
  );

  const status = useHandTracking(videoRef, canvasRef, handleFrame, inputMode === "gestures");

  // Decide the input mode once on load (before the camera may start), then remember the visitor's choice.
  useEffect(() => {
    dispatch({ type: "input", mode: initialInputMode(), silent: true });
  }, []);
  useEffect(() => {
    if (inputMode === "pending") return;
    try {
      localStorage.setItem(INPUT_KEY, inputMode);
    } catch {
      // private mode or blocked storage: the choice just is not remembered
    }
    // Leaving gesture mode: drop any hover/press highlight and start the hand pipeline fresh next time.
    if (inputMode === "touch" && input.current) {
      input.current.hovered?.removeAttribute(HOVER_ATTR);
      input.current.pressed?.removeAttribute(PRESS_ATTR);
      input.current = null;
    }
  }, [inputMode]);

  // Touch / mouse swipe between exhibits and eras (the gallery and the story sheet handle their own drags).
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onSwipeStart = (e: ReactPointerEvent) => {
    touch();
    const v = live.current.view;
    const onControl = e.target instanceof Element && e.target.closest("button, a, nav, aside, input, [data-no-swipe]");
    swipe.current = (v === "exhibit" || v === "journey") && !onControl ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  };
  const onSwipeEnd = (e: ReactPointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5 && performance.now() - start.t < SWIPE_MAX_MS) {
      act({ type: dx < 0 ? "next" : "prev" });
    }
  };

  // Dev-only hook to drive the pipeline without a webcam (synthetic frames from the console).
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const w = window as Window & { __kiosk?: unknown };
    w.__kiosk = { feed: handleFrame, dispatch: act, state: () => live.current };
    return () => {
      delete w.__kiosk;
    };
  }, [handleFrame, act]);

  // --- Keyboard, idle, toasts ------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      touch();
      if (live.current.view === "attract") {
        e.preventDefault();
        dispatch({ type: "wake" });
        return;
      }
      const onControl = e.target instanceof Element && e.target.closest("button, a, input, textarea");
      if (onControl && (e.key === "Enter" || e.key === " ")) return; // the focused button handles it
      const action = actionForKey(e.key);
      if (!action) return;
      e.preventDefault();
      act(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [touch, act]);

  useEffect(() => {
    if (count === 0) return;
    const id = setInterval(() => {
      if (live.current.view !== "attract" && performance.now() - io().lastActivity > IDLE_MS) dispatch({ type: "sleep" });
    }, 2000);
    return () => clearInterval(id);
  }, [count, io]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => dispatch({ type: "hideToast", seq: toast.seq }), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const exhibit = exhibits[index];

  // --- Audio guide: the script follows the visitor --------------------------------------------------
  // Where the visitor is inside a journey (reported by JourneyScene once an era settles or a spot is entered).
  type Place = { exhibitId: string; eraIndex: number; sceneId: string; how: "era" | "scene" };
  const [place, setPlace] = useState<Place | null>(null);
  const [placeView, setPlaceView] = useState(view);
  if (placeView !== view) {
    setPlaceView(view);
    if (place) setPlace(null); // a new visit to a journey starts from its title card, not where the last one ended
  }
  const storyTextOf = useCallback(
    (id: string) => {
      const ex = exhibits.find((e) => e.id === id);
      return ex ? (textFor(ex, lang)?.text.description ?? null) : null;
    },
    [exhibits, lang],
  );
  const narrator = useNarrator({ lang, enabled: state.narration, storyText: storyTextOf });
  const journey = exhibit ? journeys[exhibit.id] : undefined;
  const scriptEvent: ScriptEvent | null =
    !exhibit || state.chat
      ? null
      : view === "exhibit"
        ? { type: story ? "story" : "exhibit", exhibit, hasJourney: Boolean(journey) }
        : view === "journey" && journey && place?.exhibitId === exhibit.id
          ? place.how === "era"
            ? { type: "era", journey, eraIndex: place.eraIndex }
            : { type: "scene", journey, eraIndex: place.eraIndex, sceneId: place.sceneId }
          : null;
  const scriptKey = !scriptEvent
    ? "none"
    : scriptEvent.type === "era"
      ? `era:${exhibit?.id}:${place?.eraIndex}`
      : scriptEvent.type === "scene"
        ? `scene:${exhibit?.id}:${place?.eraIndex}:${place?.sceneId}`
        : `${scriptEvent.type}:${exhibit?.id}`;
  const latest = useRef({ scriptEvent, narrator });
  useEffect(() => {
    latest.current = { scriptEvent, narrator };
  });
  // Rerun only when the visitor arrives somewhere new (or switches language / turns the guide on),
  // never on an ordinary re-render: each place has its own lines, and a new place cuts the old one off.
  // The new place cuts the old line off at once, but its own lines start only once the visitor stays:
  // flicking through the gallery must not order (and pay for) a voice for every exhibit passed.
  useEffect(() => {
    const { scriptEvent: event, narrator: n } = latest.current;
    n.stop();
    if (!state.narration || !event) return;
    const timer = setTimeout(() => n.run(scriptFor(event, lang)), NARRATION_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [scriptKey, state.narration, lang]);

  const storyCues = useMemo(() => (exhibit ? transcriptCues(textFor(exhibit, lang)?.text.description ?? "") : []), [exhibit, lang]);
  const storyParagraph =
    narrator.state.kind === "story" && narrator.state.storyCue !== null ? (storyCues[narrator.state.storyCue]?.paragraph ?? null) : null;
  const showSubtitles =
    state.narration && !state.chat && (view === "exhibit" || view === "journey") && narrator.state.kind !== "story" && Boolean(narrator.state.caption);
  const narrationPill = (
    <NarrationPill lang={lang} narrator={narrator} enabled={state.narration} onToggle={() => dispatch({ type: "narration" })} />
  );
  const notice = toast && !SILENT_TOASTS.has(toast.kind) ? { kind: toast.kind, seq: toast.seq } : null;
  const position = { index, count };

  return (
    <MotionConfig reducedMotion="user">
      <main
        className="fixed inset-0 touch-pan-y overflow-hidden bg-lapis-deep font-sans text-white antialiased select-none"
        onPointerDown={onSwipeStart}
        onPointerUp={onSwipeEnd}
        onPointerCancel={() => (swipe.current = null)}
        onPointerMove={touch}
        onWheel={touch}
      >
        <style>{`
          [${INTERACTIVE_ATTR}] { transition: transform .4s cubic-bezier(.22,1,.36,1), box-shadow .4s, filter .4s; -webkit-tap-highlight-color: transparent; }
          [${INTERACTIVE_ATTR}][${HOVER_ATTR}] { transform: scale(1.045); filter: brightness(1.12); box-shadow: 0 0 0 2px rgba(255,255,255,.55), 0 18px 50px rgba(0,0,0,.45); }
          [${INTERACTIVE_ATTR}][${PRESS_ATTR}] { transform: scale(.95); transition-duration: .12s; }
          @media (hover: hover) { [${INTERACTIVE_ATTR}]:hover { filter: brightness(1.1); } }
          [${INTERACTIVE_ATTR}]:focus-visible { outline: 3px solid var(--gold); outline-offset: 4px; }
        `}</style>

        {count === 0 ? (
          <p className="grid h-full place-items-center px-8 text-center font-serif text-3xl">{K.noExhibits[lang]}</p>
        ) : (
          <LayoutGroup>
            <AnimatePresence initial={false}>
              {view === "attract" && <AttractScreen key="attract" exhibits={exhibits} lang={lang} touch={inputMode === "touch"} onWake={() => dispatch({ type: "wake" })} />}
              {view === "overview" && (
                <motion.div
                  key="gallery"
                  className="absolute inset-0"
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.55, ease: EASE_OUT }}
                >
                  <Gallery ref={gallery} exhibits={exhibits} lang={lang} index={index} dispatch={dispatch} />
                </motion.div>
              )}
              {view === "exhibit" && exhibit && (
                <motion.div
                  key="exhibit"
                  className="absolute inset-0"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                >
                  <ExhibitScene
                    exhibit={exhibit}
                    lang={lang}
                    story={story}
                    direction={shown.direction}
                    position={position}
                    dispatch={dispatch}
                    storyRef={storyRef}
                    hasJourney={Boolean(journeys[exhibit.id])}
                    storyParagraph={storyParagraph}
                    onChat={() => dispatch({ type: "chat" })}
                  />
                </motion.div>
              )}
              {view === "journey" && exhibit && journeys[exhibit.id] && (
                <motion.div
                  key="journey"
                  className="absolute inset-0 bg-black"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.7, ease: EASE_OUT }}
                >
                  <JourneyScene
                    ref={journeyRef}
                    journey={journeys[exhibit.id]}
                    exhibitName={textFor(exhibit, lang)?.text.name ?? ""}
                    lang={lang}
                    onExit={() => dispatch({ type: "journey" })}
                    onPlace={(eraIndex, sceneId, how) => setPlace({ exhibitId: exhibit.id, eraIndex, sceneId, how })}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </LayoutGroup>
        )}

        <AnimatePresence>
          {view !== "attract" && view !== "journey" && (
            <TopBar key="top" lang={lang} view={view} position={position} input={inputMode} dispatch={dispatch} extra={narrationPill} />
          )}
          {view !== "attract" && <GestureDock key="dock" lang={lang} view={view} story={story} tracking={status.state} />}
        </AnimatePresence>
        {view === "journey" && !state.chat && (
          <div className="absolute top-[clamp(6.25rem,12vh,8.5rem)] right-[clamp(1rem,2vw,2.5rem)] z-30">{narrationPill}</div>
        )}
        {exhibit && (view === "exhibit" || view === "journey") && (
          <ChatSheet exhibit={exhibit} lang={lang} open={state.chat} canType={inputMode !== "gestures"} onClose={() => dispatch({ type: "chat", open: false })} />
        )}
        {showSubtitles && (
          <Subtitles
            caption={narrator.state.caption}
            lang={lang}
            className="pointer-events-none absolute inset-x-0 bottom-[calc(clamp(160px,14vw,280px)*0.75+5.5rem)] z-30 flex justify-center px-4 md:top-[clamp(5.5rem,10vh,7.5rem)] md:bottom-auto md:px-[24vw]"
          />
        )}
        <HudPill lang={lang} hud={hud} notice={notice} touch={inputMode !== "gestures"} />
        {inputMode === "gestures" && (
          <>
            <CameraBadge lang={lang} status={status} hand={hud.hand} videoRef={videoRef} canvasRef={canvasRef} />
            <HandCursor x={cursorX} y={cursorY} visible={cursor.visible} pinching={cursor.pinching} hovering={cursor.hovering} dwell={dwellProgress} />
          </>
        )}
      </main>
    </MotionConfig>
  );
}
