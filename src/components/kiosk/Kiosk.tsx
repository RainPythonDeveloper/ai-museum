"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { LANGS, LANG_LABEL, type Lang } from "@/lib/i18n/locales";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";
import { mediaUrl } from "@/lib/storage/media";
import { GestureInterpreter, type HandFrame } from "@/lib/gestures/interpreter";
import { DwellTimer } from "@/lib/gestures/dwell";
import {
  actionForGesture,
  actionForKey,
  initialKioskState,
  introParagraphs,
  kioskReducer,
  type KioskAction,
  type KioskState,
} from "@/lib/gestures/kiosk-state";
import { IDLE_CONFIG, READING_IDLE_MS, createIdle, inputAllowed, isDeliberateMove, onActivity, onHand, tick, type IdleState } from "@/lib/gestures/idle";
import { handoffUrl } from "@/lib/gestures/handoff";
import { K, TOAST } from "@/lib/gestures/labels";
import { useHandTracking, type TrackingStatus } from "@/components/kiosk/useHandTracking";
import { CameraPanel, type Hud } from "@/components/kiosk/CameraPanel";
import { Attract } from "@/components/kiosk/Attract";
import { PhoneHandoff } from "@/components/kiosk/PhoneHandoff";
import { Glyph, UiIcon } from "@/components/kiosk/Glyph";

type Cursor = { x: number; y: number; progress: number };

const TOAST_MS = 1800;
const HOVER_ATTR = "data-dwell-hover";

/** Full-screen touchless kiosk. Gestures, keyboard and mouse all go through the same reducer. */
export function Kiosk({ exhibits, initialLang, baseUrl }: { exhibits: Exhibit[]; initialLang: Lang; baseUrl?: string }) {
  const [state, dispatch] = useReducer(kioskReducer, initialKioskState(exhibits.length, initialLang));
  const { lang, view, index, story, toast } = state;
  const stateRef = useRef<KioskState>(state);
  useEffect(() => {
    stateRef.current = state;
  });

  // --- Gesture input state ----------------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interpreter = useRef<GestureInterpreter | null>(null);
  const dwell = useRef<DwellTimer<HTMLElement> | null>(null);
  const [hud, setHud] = useState<Hud>({ gesture: "None", hold: null, holdProgress: 0, pointing: false, hand: false });
  const [cursor, setCursor] = useState<Cursor | null>(null);

  // --- Attract mode (src/lib/gestures/idle.ts) ------------------------------------------------
  const idle = useRef<IdleState | null>(null);
  const [attract, setAttract] = useState(true);
  const attractSlide = useRef(0);
  const onSlide = useCallback((i: number) => {
    attractSlide.current = i;
  }, []);

  const endPointer = useCallback(() => {
    dwell.current?.reset()?.removeAttribute(HOVER_ATTR);
    setCursor(null);
  }, []);

  /** Store the next idle state; on a mode change, reset the kiosk for the next visitor. */
  const syncIdle = useCallback(
    (next: IdleState) => {
      const was = idle.current?.attract;
      idle.current = next;
      if (was === next.attract) return;
      setAttract(next.attract);
      if (next.attract) {
        endPointer();
        dispatch({ type: "reset", lang: initialLang });
      } else {
        dispatch({ type: "reset", index: attractSlide.current });
      }
    },
    [endPointer, initialLang],
  );

  const idleNow = useCallback(() => (idle.current ??= createIdle(performance.now())), []);

  useEffect(() => {
    const id = setInterval(() => {
      const s = stateRef.current;
      syncIdle(tick(idleNow(), performance.now(), s.view === "exhibit" && s.story ? READING_IDLE_MS : IDLE_CONFIG.idleMs));
    }, 1000);
    return () => clearInterval(id);
  }, [syncIdle, idleNow]);

  const movePointer = useCallback((nx: number, ny: number, t: number) => {
    const x = nx * window.innerWidth;
    const y = ny * window.innerHeight;
    const hit = document.elementFromPoint(x, y);
    const target = hit instanceof Element ? hit.closest<HTMLElement>("[data-dwell]") : null;
    dwell.current ??= new DwellTimer<HTMLElement>();
    const prev = dwell.current;
    const before = document.querySelector(`[${HOVER_ATTR}]`);
    const r = prev.update(target, t);
    if (r.changed) {
      before?.removeAttribute(HOVER_ATTR);
      target?.setAttribute(HOVER_ATTR, "");
    }
    if (r.fire) r.fire.click();
    setCursor({ x, y, progress: r.progress });
  }, []);

  const handleFrame = useCallback(
    (frame: HandFrame | null) => {
      const now = frame?.t ?? performance.now();
      syncIdle(onHand(idleNow(), frame !== null, now));
      const live = inputAllowed(idleNow(), now);
      interpreter.current ??= new GestureInterpreter();
      const g = interpreter.current;
      for (const event of g.update(frame)) {
        // While attract is up (and just after the wave that ended it) gestures do not drive the kiosk.
        if (!live) continue;
        if (event.type === "pointer") movePointer(event.x, event.y, now);
        else if (event.type === "pointer-end") endPointer();
        else {
          const action = actionForGesture(event);
          // No quiz on the kiosk yet: thumbs are recognised but do nothing rather than promise one.
          if (action && action.type !== "quiz") dispatch(action);
        }
      }
      if (!live) endPointer();
      const next: Hud = { ...g.snapshot, hand: frame !== null };
      setHud((h) =>
        h.gesture === next.gesture &&
        h.hold === next.hold &&
        h.hand === next.hand &&
        h.pointing === next.pointing &&
        Math.round(h.holdProgress * 20) === Math.round(next.holdProgress * 20)
          ? h
          : next,
      );
    },
    [movePointer, endPointer, syncIdle, idleNow],
  );

  const tracked = useHandTracking(videoRef, canvasRef, handleFrame);
  const [statusOverride, setStatusOverride] = useState<TrackingStatus | null>(null);
  const status = statusOverride ?? tracked;

  // Dev-only hook to drive the kiosk without a webcam (used to verify the wiring and take screenshots).
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const w = window as Window & { __kiosk?: unknown };
    w.__kiosk = {
      feed: handleFrame,
      dispatch: (a: KioskAction) => dispatch(a),
      wake: () => syncIdle({ ...idleNow(), attract: false, exitedAt: performance.now() - IDLE_CONFIG.exitGraceMs }),
      sleep: () => syncIdle(tick(idleNow(), performance.now(), 0)),
      status: (s: TrackingStatus | null) => setStatusOverride(s),
    };
    return () => {
      delete w.__kiosk;
    };
  }, [handleFrame, syncIdle, idleNow]);

  // --- Keyboard / mouse / toasts -------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (idleNow().attract) {
        syncIdle(onActivity(idleNow(), performance.now()));
        e.preventDefault(); // the key that wakes the kiosk does not also navigate
        return;
      }
      syncIdle(onActivity(idleNow(), performance.now()));
      const onControl = e.target instanceof Element && e.target.closest("button, a, input, textarea");
      if (onControl && (e.key === "Enter" || e.key === " ")) return; // the focused button handles it
      const action = actionForKey(e.key);
      if (!action) return;
      e.preventDefault();
      dispatch(action);
    };
    let last: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => {
      const moved = last !== null && isDeliberateMove(e.clientX - last.x, e.clientY - last.y);
      if (last === null || moved) last = { x: e.clientX, y: e.clientY };
      if (moved) syncIdle(onActivity(idleNow(), performance.now()));
    };
    const onDown = () => syncIdle(onActivity(idleNow(), performance.now()));
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("wheel", onDown, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("wheel", onDown);
    };
  }, [syncIdle, idleNow]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => dispatch({ type: "hideToast", seq: toast.seq }), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const exhibit = exhibits[index];
  // The exhibit view only renders after interaction (never on the server), so window is safe here.
  const origin = baseUrl ?? (typeof window === "undefined" ? "" : window.location.origin);

  return (
    <main
      className="kiosk fixed inset-0 overflow-hidden bg-lapis-deep text-white select-none"
      style={{ ["--panel" as string]: "clamp(250px, 21vw, 420px)" }}
    >
      <div inert={attract} className="contents">
        {exhibits.length === 0 ? (
          <p className="grid h-full place-items-center font-serif text-3xl">{K.noExhibits[lang]}</p>
        ) : view === "overview" || !exhibit ? (
          <Overview exhibits={exhibits} lang={lang} selected={index} onOpen={(i) => dispatch({ type: "open", index: i })} />
        ) : (
          <ExhibitView
            exhibit={exhibit}
            lang={lang}
            story={story}
            dispatch={dispatch}
            handoff={origin ? { url: handoffUrl(origin, exhibit.id, lang), baseUrl: origin } : null}
          />
        )}

        <TopBar lang={lang} view={view} position={`${index + 1} / ${exhibits.length}`} dispatch={dispatch} />
      </div>

      <CameraPanel lang={lang} status={status} hud={hud} videoRef={videoRef} canvasRef={canvasRef} />

      {toast && !attract && (
        <div
          key={toast.seq}
          role="status"
          className="kiosk-toast pointer-events-none fixed top-[6.5rem] left-1/2 z-50 flex items-center gap-3 rounded-full bg-white/95 py-[0.7em] pr-[1.4em] pl-[0.8em] font-serif text-[clamp(1.25rem,1.8vw,2.1rem)] font-semibold text-lapis-deep shadow-2xl"
          style={{ animationDuration: `${TOAST_MS}ms` }}
        >
          <span className="grid h-[1.7em] w-[1.7em] place-items-center rounded-full bg-lapis text-white">
            <Glyph name={TOAST[toast.kind].icon} className="h-[60%] w-[60%]" strokeWidth={2} />
          </span>
          {TOAST[toast.kind].text[lang]}
        </div>
      )}

      {cursor && <AirCursor {...cursor} />}

      <Attract
        exhibits={exhibits}
        lang={lang}
        visible={attract}
        camera={status.state}
        startIndex={index}
        onSlide={onSlide}
      />
    </main>
  );
}

// ------------------------------------------------------------------------------------------------

const pill = "kiosk-pill inline-flex items-center gap-[0.55em] rounded-full font-semibold transition";

function TopBar({ lang, view, position, dispatch }: { lang: Lang; view: string; position: string; dispatch: (a: KioskAction) => void }) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-4 bg-gradient-to-b from-black/60 to-transparent px-[3vw] py-[clamp(1rem,1.6vw,1.75rem)]">
      <div className="flex items-center gap-[clamp(0.75rem,1.2vw,1.5rem)]">
        <span className="hidden font-serif text-[clamp(1.2rem,1.6vw,2rem)] font-semibold sm:inline">AI Museum</span>
        <span className="hidden rounded-full border border-gold/50 px-[0.9em] py-[0.3em] text-[clamp(0.8rem,0.85vw,1.05rem)] font-semibold text-gold-soft sm:inline">
          {K.title[lang]}
        </span>
        {view === "exhibit" && (
          <>
            <button data-dwell onClick={() => dispatch({ type: "overview" })} className={`${pill} px-[1.1em] py-[0.7em] text-[clamp(0.95rem,1.05vw,1.3rem)]`}>
              <Glyph name="grid" className="h-[1.2em] w-[1.2em]" />
              <span className="hidden sm:inline">{t("allExhibits", lang)}</span>
            </button>
            <span className="hidden text-[clamp(0.9rem,0.95vw,1.2rem)] text-white/70 tabular-nums sm:inline">{position}</span>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <nav aria-label="Language" className="flex gap-1 rounded-full bg-black/35 p-1 backdrop-blur">
          {LANGS.map((l) => (
            <button
              key={l}
              data-dwell
              aria-current={l === lang ? "true" : undefined}
              onClick={() => dispatch({ type: "lang", lang: l })}
              className={`min-h-[2.75rem] rounded-full px-[0.95em] text-[clamp(0.9rem,1vw,1.25rem)] font-semibold transition ${
                l === lang ? "bg-white text-lapis-deep" : "text-white/85 hover:text-white"
              }`}
            >
              {LANG_LABEL[l]}
            </button>
          ))}
        </nav>
        <button
          data-dwell
          title={K.fullscreen[lang]}
          aria-label={K.fullscreen[lang]}
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            else document.documentElement.requestFullscreen?.().catch(() => {});
          }}
          className="hidden h-[clamp(2.9rem,3.2vw,3.6rem)] w-[clamp(2.9rem,3.2vw,3.6rem)] place-items-center rounded-full bg-black/35 backdrop-blur hover:bg-black/50 sm:grid"
        >
          <UiIcon name="expand" className="h-[45%] w-[45%]" />
        </button>
      </div>
    </header>
  );
}

function Overview({ exhibits, lang, selected, onOpen }: { exhibits: Exhibit[]; lang: Lang; selected: number; onOpen: (i: number) => void }) {
  return (
    <section className="h-full overflow-y-auto bg-lapis-deep px-[3vw] pt-[clamp(6rem,9vh,8rem)] pb-10 lg:pr-[calc(var(--panel)+4.5vw)]">
      <div className="mb-[clamp(1.25rem,3vh,2.5rem)] flex items-end justify-between gap-6">
        <h1 className="font-serif text-[clamp(2rem,3.4vw,4.25rem)] leading-none font-semibold">{t("allExhibits", lang)}</h1>
        <div className="ornament-band mb-2 h-[clamp(1rem,1.3vw,1.5rem)] min-w-0 flex-1 opacity-50" aria-hidden />
      </div>
      <ul className="grid grid-cols-1 gap-[1.6vw] sm:grid-cols-2 xl:grid-cols-3">
        {exhibits.map((ex, i) => {
          const picked = textFor(ex, lang);
          const photo = mediaUrl(ex.photo);
          const era = eraFor(ex, lang);
          return (
            <li key={ex.id}>
              <button
                data-dwell
                data-selected={i === selected ? "" : undefined}
                onClick={() => onOpen(i)}
                className="kiosk-card group relative block aspect-[4/3] w-full overflow-hidden rounded-[1.75rem] bg-lapis text-left"
              >
                {photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-[clamp(1rem,1.6vw,2rem)]">
                  {era && (
                    <span className="mb-[0.6em] block text-[clamp(0.85rem,0.95vw,1.2rem)] font-semibold tracking-[0.06em] text-gold-soft">
                      {era}
                    </span>
                  )}
                  <span lang={picked?.text.lang} className="block font-serif text-[clamp(1.35rem,1.9vw,2.4rem)] leading-[1.1] font-semibold text-balance">
                    {picked?.text.name}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ExhibitView({
  exhibit,
  lang,
  story,
  dispatch,
  handoff,
}: {
  exhibit: Exhibit;
  lang: Lang;
  story: boolean;
  dispatch: (a: KioskAction) => void;
  handoff: { url: string; baseUrl: string } | null;
}) {
  const picked = textFor(exhibit, lang);
  const photo = mediaUrl(exhibit.photo);
  const era = eraFor(exhibit, lang);
  if (!picked) return null;
  const { text, isFallback } = picked;
  const credit = exhibit.photoCredit ? [exhibit.photoCredit, exhibit.photoLicense].filter(Boolean).join(" · ") : null;

  return (
    <section key={exhibit.id} className="kiosk-enter absolute inset-0">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={text.name} className="kiosk-kb-soft absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 to-black/5" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />

      <div
        lang={text.lang}
        className="relative flex h-full flex-col justify-end pt-[clamp(6rem,10vh,8rem)] pr-[3vw] pb-[6vh] pl-[7.5vw] md:max-w-[min(80rem,calc(100vw-var(--panel)-7vw))]"
      >
        {story ? (
          <StoryPanel name={text.name} description={text.description} lang={lang} onClose={() => dispatch({ type: "story" })} />
        ) : (
          <>
            {era && <p className="mb-[1.2vh] text-[clamp(1rem,1.25vw,1.6rem)] font-semibold tracking-[0.06em] text-gold-soft">{era}</p>}
            <h1 className="font-serif text-[clamp(2.5rem,4.6vw,5.75rem)] leading-[1.04] font-semibold text-balance">{text.name}</h1>
            <div className="ornament-band my-[2.6vh] h-[clamp(1rem,1.3vw,1.5rem)] w-[min(24rem,26vw)] opacity-85" aria-hidden />
            <div className="max-w-[62rem] space-y-4 text-[clamp(1.1rem,1.35vw,1.75rem)] leading-[1.6] text-white/92">
              {introParagraphs(text.description, 520).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <Notes lang={lang} textLang={text.lang} isFallback={isFallback} machine={text.origin === "machine_translation" && !text.verified} />
            <div className="mt-[4vh] flex flex-wrap items-center gap-x-[2.5vw] gap-y-5">
              <button
                data-dwell
                onClick={() => dispatch({ type: "story" })}
                className="kiosk-cta-btn inline-flex items-center gap-[0.6em] rounded-full bg-turquoise py-[0.8em] pr-[1.5em] pl-[1.1em] text-[clamp(1.1rem,1.35vw,1.75rem)] font-semibold"
              >
                <Glyph name="palm" className="h-[1.3em] w-[1.3em]" />
                {t("story", lang)}
                <Glyph name="next" className="h-[1.05em] w-[1.05em]" strokeWidth={2} />
              </button>
              {handoff && <PhoneHandoff url={handoff.url} baseUrl={handoff.baseUrl} lang={lang} />}
            </div>
          </>
        )}
      </div>

      <NavArrow side="left" label={K.prev[lang]} onClick={() => dispatch({ type: "prev" })} />
      <NavArrow side="right" label={K.next[lang]} onClick={() => dispatch({ type: "next" })} />

      {credit && <p className="absolute bottom-[1.6vh] left-[7.5vw] text-[clamp(0.7rem,0.72vw,0.9rem)] text-white/55">© {credit}</p>}
    </section>
  );
}

function Notes({ lang, textLang, isFallback, machine }: { lang: Lang; textLang: Lang; isFallback: boolean; machine: boolean }) {
  if (!isFallback && !machine) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-2 text-[clamp(0.85rem,0.9vw,1.1rem)]">
      {isFallback && (
        <p className="rounded-xl bg-gold-soft px-4 py-2 text-ink">
          {t("fallbackNote", lang)} <b>{LANG_NAME[textLang][lang]}</b>
        </p>
      )}
      {machine && <p className="rounded-xl bg-turquoise-soft px-4 py-2 text-ink">{t("machineNote", lang)}</p>}
    </div>
  );
}

function StoryPanel({ name, description, lang, onClose }: { name: string; description: string; lang: Lang; onClose: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => scroller.current?.scrollBy({ top: dir * scroller.current.clientHeight * 0.7, behavior: "smooth" });
  return (
    <div className="kiosk-glass flex max-h-[calc(100vh-9rem)] flex-col rounded-[2rem] p-[clamp(1.25rem,2.4vw,3rem)]">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-[clamp(0.8rem,0.9vw,1.1rem)] font-semibold tracking-[0.2em] text-gold-soft uppercase">{t("story", lang)}</p>
          <h2 className="mt-1 font-serif text-[clamp(1.6rem,2.6vw,3.25rem)] leading-tight font-semibold">{name}</h2>
        </div>
        <button data-dwell onClick={onClose} className={`${pill} shrink-0 px-[1.1em] py-[0.7em] text-[clamp(0.95rem,1.05vw,1.3rem)]`}>
          <UiIcon name="close" className="h-[1.2em] w-[1.2em]" />
          {K.close[lang]}
        </button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-3 text-[clamp(1.1rem,1.3vw,1.65rem)] leading-[1.65] text-white/92">
        {description
          .split(/\n\s*\n/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <p key={i}>{p.trim()}</p>
          ))}
      </div>
      <div className="mt-5 flex gap-3">
        <button data-dwell onClick={() => scroll(-1)} className={`${pill} px-[1.2em] py-[0.7em] text-[clamp(0.95rem,1.05vw,1.3rem)]`}>
          <UiIcon name="chevronUp" className="h-[1.2em] w-[1.2em]" />
          {K.scrollUp[lang]}
        </button>
        <button data-dwell onClick={() => scroll(1)} className={`${pill} px-[1.2em] py-[0.7em] text-[clamp(0.95rem,1.05vw,1.3rem)]`}>
          <UiIcon name="chevronDown" className="h-[1.2em] w-[1.2em]" />
          {K.scrollDown[lang]}
        </button>
      </div>
    </div>
  );
}

function NavArrow({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  return (
    <button
      data-dwell
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`kiosk-pill absolute top-1/2 z-20 -translate-y-1/2 grid h-[clamp(3.5rem,4.6vw,5.5rem)] w-[clamp(3.5rem,4.6vw,5.5rem)] place-items-center rounded-full ${
        side === "left" ? "left-[1.2vw]" : "right-[1.5vw]"
      }`}
    >
      <Glyph name={side === "left" ? "prev" : "next"} className="h-[42%] w-[42%]" strokeWidth={2} />
    </button>
  );
}

function AirCursor({ x, y, progress }: Cursor) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg
      aria-hidden
      width={72}
      height={72}
      viewBox="0 0 72 72"
      className="pointer-events-none fixed z-[60] -translate-x-1/2 -translate-y-1/2 drop-shadow-lg"
      style={{ left: x, top: y }}
    >
      <circle cx={36} cy={36} r={r} fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.85)" strokeWidth={3} />
      <circle
        cx={36}
        cy={36}
        r={r}
        fill="none"
        stroke="var(--gold)"
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - progress)}
        transform="rotate(-90 36 36)"
      />
      <circle cx={36} cy={36} r={5} fill="white" />
    </svg>
  );
}
