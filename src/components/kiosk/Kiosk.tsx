"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { LANGS, LANG_LABEL, type Lang } from "@/lib/i18n/locales";
import { LANG_NAME, t } from "@/lib/i18n/dictionary";
import { mediaUrl } from "@/lib/storage/media";
import { GestureInterpreter, type HandFrame, type InterpreterSnapshot } from "@/lib/gestures/interpreter";
import { DwellTimer } from "@/lib/gestures/dwell";
import {
  actionForGesture,
  actionForKey,
  initialKioskState,
  introParagraphs,
  kioskReducer,
  type KioskAction,
} from "@/lib/gestures/kiosk-state";
import { CAMERA_ERROR, GESTURE_NAME, K, LEGEND, TOAST } from "@/lib/gestures/labels";
import { useHandTracking, type TrackingStatus } from "@/components/kiosk/useHandTracking";

type Hud = InterpreterSnapshot & { hand: boolean };
type Cursor = { x: number; y: number; progress: number };

const TOAST_MS = 1800;
const HOVER_ATTR = "data-dwell-hover";

/** Full-screen touchless kiosk. Gestures, keyboard and mouse all go through the same reducer. */
export function Kiosk({ exhibits, initialLang }: { exhibits: Exhibit[]; initialLang: Lang }) {
  const [state, dispatch] = useReducer(kioskReducer, initialKioskState(exhibits.length, initialLang));
  const { lang, view, index, story, toast } = state;

  // --- Gesture input -------------------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interpreter = useRef<GestureInterpreter | null>(null);
  const dwell = useRef<DwellTimer<HTMLElement> | null>(null);
  const [hud, setHud] = useState<Hud>({ gesture: "None", hold: null, holdProgress: 0, pointing: false, hand: false });
  const [cursor, setCursor] = useState<Cursor | null>(null);

  const endPointer = useCallback(() => {
    dwell.current?.reset()?.removeAttribute(HOVER_ATTR);
    setCursor(null);
  }, []);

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
      interpreter.current ??= new GestureInterpreter();
      const g = interpreter.current;
      for (const event of g.update(frame)) {
        if (event.type === "pointer") movePointer(event.x, event.y, frame?.t ?? performance.now());
        else if (event.type === "pointer-end") endPointer();
        else {
          const action = actionForGesture(event);
          if (action) dispatch(action);
        }
      }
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
    [movePointer, endPointer],
  );

  const status = useHandTracking(videoRef, canvasRef, handleFrame);

  // Dev-only hook to drive the gesture pipeline without a webcam (used to verify the wiring).
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const w = window as Window & { __kiosk?: unknown };
    w.__kiosk = { feed: handleFrame, dispatch: (a: KioskAction) => dispatch(a) };
    return () => {
      delete w.__kiosk;
    };
  }, [handleFrame]);

  // --- Keyboard / toasts ---------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const onControl = e.target instanceof Element && e.target.closest("button, a, input, textarea");
      if (onControl && (e.key === "Enter" || e.key === " ")) return; // the focused button handles it
      const action = actionForKey(e.key);
      if (!action) return;
      e.preventDefault();
      dispatch(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => dispatch({ type: "hideToast", seq: toast.seq }), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const exhibit = exhibits[index];

  return (
    <main
      className="fixed inset-0 overflow-hidden bg-lapis-deep text-white select-none"
      style={{ ["--panel" as string]: "clamp(150px, 18vw, 340px)" }}
    >
      <style>{`
        [${HOVER_ATTR}] { outline: 4px solid var(--gold); outline-offset: 4px; }
        @keyframes kiosk-toast { 0% { opacity: 0; transform: translate(-50%, -12px) } 12%, 80% { opacity: 1; transform: translate(-50%, 0) } 100% { opacity: 0 } }
        @keyframes kiosk-fade { from { opacity: 0; transform: scale(1.03) } to { opacity: 1; transform: none } }
      `}</style>

      {exhibits.length === 0 ? (
        <p className="grid h-full place-items-center font-serif text-3xl">{K.noExhibits[lang]}</p>
      ) : view === "overview" || !exhibit ? (
        <Overview exhibits={exhibits} lang={lang} selected={index} onOpen={(i) => dispatch({ type: "open", index: i })} />
      ) : (
        <ExhibitView exhibit={exhibit} lang={lang} story={story} dispatch={dispatch} />
      )}

      <TopBar lang={lang} view={view} position={`${index + 1} / ${exhibits.length}`} dispatch={dispatch} />

      <CameraPanel lang={lang} status={status} hud={hud} videoRef={videoRef} canvasRef={canvasRef} />

      {toast && (
        <div
          key={toast.seq}
          role="status"
          className="pointer-events-none fixed top-24 left-1/2 z-50 flex items-center gap-3 rounded-full bg-white/95 px-7 py-4 font-serif text-[clamp(1.25rem,2vw,2rem)] font-semibold text-lapis shadow-2xl"
          style={{ animation: `kiosk-toast ${TOAST_MS}ms ease forwards` }}
        >
          <span aria-hidden>{TOAST[toast.kind].icon}</span>
          {TOAST[toast.kind].text[lang]}
        </div>
      )}

      {cursor && <AirCursor {...cursor} />}
    </main>
  );
}

// ------------------------------------------------------------------------------------------------

function TopBar({ lang, view, position, dispatch }: { lang: Lang; view: string; position: string; dispatch: (a: KioskAction) => void }) {
  return (
    <header className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-4 bg-gradient-to-b from-black/55 to-transparent px-[3vw] py-5">
      <div className="flex items-center gap-4">
        <span className="hidden font-serif text-[clamp(1.1rem,1.6vw,1.75rem)] font-semibold sm:inline">AI Museum</span>
        <span className="hidden rounded-full bg-white/15 px-3 py-1 text-sm font-semibold text-gold-soft sm:inline">{K.title[lang]}</span>
        {view === "exhibit" && (
          <>
            <button
              data-dwell
              onClick={() => dispatch({ type: "overview" })}
              className="rounded-full bg-white/15 px-5 py-3 text-[clamp(0.9rem,1.1vw,1.2rem)] font-semibold backdrop-blur transition hover:bg-white/25"
            >
              ✊ <span className="hidden sm:inline">{t("allExhibits", lang)}</span>
            </button>
            <span className="hidden text-sm text-white/70 tabular-nums sm:inline">{position}</span>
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
              className={`rounded-full px-3 py-2.5 sm:px-4 text-[clamp(0.85rem,1vw,1.1rem)] font-semibold transition ${
                l === lang ? "bg-white text-lapis" : "text-white/85 hover:text-white"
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
          className="hidden h-12 w-12 place-items-center rounded-full sm:grid bg-black/35 text-xl backdrop-blur hover:bg-black/50"
        >
          ⛶
        </button>
      </div>
    </header>
  );
}

function Overview({ exhibits, lang, selected, onOpen }: { exhibits: Exhibit[]; lang: Lang; selected: number; onOpen: (i: number) => void }) {
  return (
    <section className="h-full overflow-y-auto bg-lapis-deep px-[3vw] pt-28 pb-10 lg:pr-[calc(var(--panel)+4vw)]">
      <div className="ornament-band mb-8 h-5 w-full opacity-60" aria-hidden />
      <h1 className="mb-6 font-serif text-[clamp(1.75rem,3vw,3.25rem)] font-semibold">{t("allExhibits", lang)}</h1>
      <ul className="grid grid-cols-1 gap-[2vw] sm:grid-cols-2 xl:grid-cols-3">
        {exhibits.map((ex, i) => {
          const picked = textFor(ex, lang);
          const photo = mediaUrl(ex.photo);
          const era = eraFor(ex, lang);
          return (
            <li key={ex.id}>
              <button
                data-dwell
                onClick={() => onOpen(i)}
                className={`group relative block aspect-[4/3] w-full overflow-hidden rounded-3xl bg-lapis text-left shadow-xl transition ${
                  i === selected ? "ring-4 ring-turquoise" : ""
                }`}
              >
                {photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                )}
                <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-[clamp(1rem,1.5vw,1.75rem)]">
                  {era && <span className="mb-2 inline-block rounded-full bg-gold/90 px-3 py-1 text-sm font-semibold">{era}</span>}
                  <span lang={picked?.text.lang} className="block font-serif text-[clamp(1.25rem,1.8vw,2rem)] leading-tight font-semibold">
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

function ExhibitView({ exhibit, lang, story, dispatch }: { exhibit: Exhibit; lang: Lang; story: boolean; dispatch: (a: KioskAction) => void }) {
  const picked = textFor(exhibit, lang);
  const photo = mediaUrl(exhibit.photo);
  const era = eraFor(exhibit, lang);
  if (!picked) return null;
  const { text, isFallback } = picked;
  const credit = exhibit.photoCredit ? [exhibit.photoCredit, exhibit.photoLicense].filter(Boolean).join(" · ") : null;

  return (
    <section key={exhibit.id} className="absolute inset-0" style={{ animation: "kiosk-fade 500ms ease" }}>
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt={text.name} className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30" />

      <div
        lang={text.lang}
        className="relative flex h-full flex-col justify-end px-[6vw] pt-28 pb-[8vh] md:max-w-[min(64rem,calc(100vw-var(--panel)-10vw))]"
      >
        {story ? (
          <StoryPanel name={text.name} description={text.description} lang={lang} onClose={() => dispatch({ type: "story" })} />
        ) : (
          <>
            {era && (
              <span className="mb-4 self-start rounded-full bg-gold/90 px-4 py-1.5 text-[clamp(0.9rem,1.1vw,1.25rem)] font-semibold">{era}</span>
            )}
            <h1 className="font-serif text-[clamp(2.25rem,4.5vw,5rem)] leading-[1.05] font-semibold">{text.name}</h1>
            <div className="ornament-band my-6 h-4 w-64 opacity-80" aria-hidden />
            <div className="space-y-4 text-[clamp(1rem,1.35vw,1.5rem)] leading-relaxed text-white/90">
              {introParagraphs(text.description).map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </div>
            <Notes lang={lang} textLang={text.lang} isFallback={isFallback} machine={text.origin === "machine_translation" && !text.verified} />
            <button
              data-dwell
              onClick={() => dispatch({ type: "story" })}
              className="mt-8 self-start rounded-full bg-turquoise px-8 py-4 text-[clamp(1rem,1.3vw,1.5rem)] font-semibold shadow-lg transition hover:brightness-110"
            >
              🖐 {t("story", lang)} →
            </button>
          </>
        )}
      </div>

      <NavArrow side="left" label={K.prev[lang]} onClick={() => dispatch({ type: "prev" })} />
      <NavArrow side="right" label={K.next[lang]} onClick={() => dispatch({ type: "next" })} />

      {credit && <p className="absolute bottom-3 left-[6vw] text-xs text-white/60">© {credit}</p>}
    </section>
  );
}

function Notes({ lang, textLang, isFallback, machine }: { lang: Lang; textLang: Lang; isFallback: boolean; machine: boolean }) {
  if (!isFallback && !machine) return null;
  return (
    <div className="mt-5 space-y-2 text-sm">
      {isFallback && (
        <p className="inline-block rounded-xl bg-gold-soft px-4 py-2 text-ink">
          {t("fallbackNote", lang)} <b>{LANG_NAME[textLang][lang]}</b>
        </p>
      )}
      {machine && <p className="inline-block rounded-xl bg-turquoise-soft px-4 py-2 text-ink">{t("machineNote", lang)}</p>}
    </div>
  );
}

function StoryPanel({ name, description, lang, onClose }: { name: string; description: string; lang: Lang; onClose: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) => scroller.current?.scrollBy({ top: dir * scroller.current.clientHeight * 0.7, behavior: "smooth" });
  return (
    <div className="flex max-h-[calc(100vh-9rem)] flex-col rounded-3xl bg-black/60 p-[clamp(1.25rem,2.5vw,3rem)] shadow-2xl backdrop-blur-md">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold tracking-[0.18em] text-gold-soft uppercase">{t("story", lang)}</p>
          <h2 className="font-serif text-[clamp(1.5rem,2.6vw,3rem)] leading-tight font-semibold">{name}</h2>
        </div>
        <button data-dwell onClick={onClose} className="shrink-0 rounded-full bg-white/15 px-5 py-3 font-semibold hover:bg-white/25">
          ✕ {K.close[lang]}
        </button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-2 text-[clamp(1rem,1.3vw,1.45rem)] leading-relaxed text-white/90">
        {description
          .split(/\n\s*\n/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <p key={i}>{p.trim()}</p>
          ))}
      </div>
      <div className="mt-4 flex gap-3">
        <button data-dwell onClick={() => scroll(-1)} className="rounded-full bg-white/15 px-6 py-3 font-semibold hover:bg-white/25">
          ▲ {K.scrollUp[lang]}
        </button>
        <button data-dwell onClick={() => scroll(1)} className="rounded-full bg-white/15 px-6 py-3 font-semibold hover:bg-white/25">
          ▼ {K.scrollDown[lang]}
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
      className={`absolute top-[26%] z-20 grid h-[clamp(3.5rem,5vw,6rem)] w-[clamp(3.5rem,5vw,6rem)] place-items-center rounded-full bg-black/40 text-[clamp(1.5rem,2.4vw,2.75rem)] backdrop-blur transition hover:bg-black/60 ${
        side === "left" ? "left-[1.5vw]" : "right-[1.5vw]"
      }`}
    >
      {side === "left" ? "←" : "→"}
    </button>
  );
}

function CameraPanel({
  lang,
  status,
  hud,
  videoRef,
  canvasRef,
}: {
  lang: Lang;
  status: TrackingStatus;
  hud: Hud;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const name = GESTURE_NAME[hud.gesture];
  return (
    <aside className="fixed right-[1.5vw] bottom-[1.5vw] z-40 w-[var(--panel)] overflow-hidden rounded-2xl bg-black/70 text-white shadow-2xl backdrop-blur-md">
      <div className="relative aspect-[4/3] bg-black">
        <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-cover" />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full object-cover" />
        {status.state === "loading" && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm">{K.loading[lang]}</p>}
        {status.state === "error" && (
          <div role="alert" className="absolute inset-0 overflow-y-auto bg-lapis-deep p-2 text-[11px] sm:p-3 sm:text-sm">
            <p className="font-semibold text-gold-soft">⚠ {CAMERA_ERROR[status.error][lang]}</p>
            <p className="mt-2 leading-snug text-white/85">{K.keys[lang]}</p>
          </div>
        )}
        {status.state === "ready" && !hud.hand && (
          <p className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-center text-xs">{K.showHand[lang]}</p>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="flex items-center gap-2 font-semibold">
          <span aria-hidden className="text-2xl">{name.icon}</span>
          <span className="text-sm leading-tight">{name.text[lang]}</span>
        </span>
        {status.state === "ready" && <span className="text-[10px] text-white/50">{status.delegate}</span>}
      </div>
      <div className="mx-3 h-1.5 overflow-hidden rounded-full bg-white/15">
        <div className="h-full bg-gold transition-[width] duration-100" style={{ width: `${Math.round(hud.holdProgress * 100)}%` }} />
      </div>

      <p className="hidden px-3 pt-3 text-[11px] sm:block font-bold tracking-[0.15em] text-turquoise-soft uppercase">{K.gestures[lang]}</p>
      <ul className="hidden space-y-1 px-3 pt-1 pb-2 sm:block text-[clamp(0.7rem,0.75vw,0.85rem)] leading-snug">
        {LEGEND.map((item) => (
          <li key={item.icon} className="flex gap-2">
            <span aria-hidden className="w-9 shrink-0 text-center">{item.icon}</span>
            <span className="text-white/85">{item.text[lang]}</span>
          </li>
        ))}
      </ul>
      <p className="hidden border-t border-white/10 px-3 py-1.5 text-[10px] sm:block text-white/50">🔒 {K.privacy[lang]}</p>
    </aside>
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
