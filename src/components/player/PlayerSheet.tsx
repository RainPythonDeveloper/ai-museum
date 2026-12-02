"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PlayPauseIcon } from "@/components/exhibit/ExhibitDock";
import { readAloud, useReadAloud } from "@/components/exhibit/read-aloud-store";
import { indexAtFraction } from "@/lib/exhibits/read-aloud";
import { PLAYER_LABELS, sentenceOf } from "@/lib/exhibits/player-labels";
import { t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { OPEN_PLAYER_EVENT } from "@/lib/ui/source-anchor";

const CLOSE_MS = 320;

/**
 * Full-screen "cinema" player (concept B, docs/UI_VISION.md): the photo drifts slowly, the
 * museum text runs below as a karaoke transcript. The sentence being read is highlighted, past
 * ones are dimmed, the current line stays centred, and tapping any sentence reads from there.
 * Opens from the docked mini player or on `OPEN_PLAYER_EVENT`. Text is verbatim museum text.
 */
export function PlayerSheet({ title, era, photo, lang }: { title: string; era: string | null; photo: string | null; lang: Lang }) {
  const s = useReadAloud();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const userScrollUntil = useRef(0);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  const L = PLAYER_LABELS[lang];

  const show = useCallback(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setClosing(false);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setClosing(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        setOpen(false);
        setClosing(false);
        openerRef.current?.focus();
      },
      reduce ? 0 : CLOSE_MS,
    );
  }, []);

  useEffect(() => {
    window.addEventListener(OPEN_PLAYER_EVENT, show);
    return () => window.removeEventListener(OPEN_PLAYER_EVENT, show);
  }, [show]);

  // Dev check for screenshots (speech does not run headless): /e/<id>?player=<sentence index>
  // opens the sheet paused at that sentence. Never active in production builds.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const at = new URLSearchParams(window.location.search).get("player");
    if (at === null) return;
    const timer = window.setTimeout(() => {
      show();
      if (at !== "" && Number.isFinite(Number(at))) readAloud.seek(Number(at));
    }, 50);
    return () => window.clearTimeout(timer);
  }, [show]);

  // While open: lock page scroll, focus the close button, Escape closes, Tab stays inside.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "Tab" && sheetRef.current) {
        const items = [...sheetRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), [href], [tabindex]:not([tabindex='-1'])")];
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const active = s.status === "playing" || s.status === "paused";
  const noVoice = s.status === "unsupported";

  // Keep the current line centred, unless the visitor is scrolling the text themselves.
  const centre = useCallback((smooth: boolean) => {
    const scroller = scrollerRef.current;
    const line = scroller?.querySelector<HTMLElement>("[data-current]");
    if (!scroller || !line) return;
    const top = line.offsetTop - scroller.clientHeight / 2 + line.offsetHeight / 2;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ top, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, []);
  useEffect(() => {
    if (!open || !active || Date.now() < userScrollUntil.current) return;
    centre(true);
  }, [open, active, s.index, centre]);
  useEffect(() => {
    if (open) requestAnimationFrame(() => centre(false));
  }, [open, centre]);

  if (!open) return null;

  const total = s.cues.length;
  const onBar = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    userScrollUntil.current = 0;
    readAloud.seek(indexAtFraction(s.cues.map((c) => c.text), (e.clientX - rect.left) / rect.width));
  };
  const onBarKey = (e: React.KeyboardEvent) => {
    const moves: Record<string, () => void> = {
      ArrowLeft: readAloud.prev,
      ArrowDown: readAloud.prev,
      ArrowRight: readAloud.next,
      ArrowUp: readAloud.next,
      Home: () => readAloud.seek(0),
      End: () => readAloud.seek(total - 1),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      userScrollUntil.current = 0;
      move();
    }
  };

  // Swipe down on the photo (not on the scrolling transcript) closes the sheet.
  const onDragStart = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onDragMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return;
    const dy = Math.max(0, e.clientY - drag.current.y);
    drag.current.dy = dy;
    sheetRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    sheetRef.current.style.transition = "none";
  };
  const onDragEnd = () => {
    const d = drag.current;
    drag.current = null;
    const el = sheetRef.current;
    if (!d || !el) return;
    el.style.transition = "";
    const speed = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > 110 || (d.dy > 40 && speed > 0.6)) {
      el.style.transform = "";
      close();
    } else el.style.transform = "";
  };

  const rateLabel = `${String(s.rate).replace(".", lang === "en" ? "." : ",")}×`;

  return (
    <div className="player-root" data-closing={closing || undefined}>
      <div className="player-backdrop" aria-hidden onClick={close} />
      <div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="player-title" className="player-sheet">
        {/* Stage: the drifting photo with title and era; also the swipe-down handle */}
        <div className="player-stage" onPointerDown={onDragStart} onPointerMove={onDragMove} onPointerUp={onDragEnd} onPointerCancel={onDragEnd}>
          <div className="player-stage__media" aria-hidden>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="player-stage__img" data-playing={s.status === "playing" || undefined} />
            )}
            <div className="player-stage__shade" />
          </div>
          <div className="player-stage__grabber" aria-hidden />
          <button ref={closeRef} type="button" onClick={close} aria-label={L.close} className="player-close">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <div className="player-stage__body">
            {era && <p className="player-stage__era">{era}</p>}
            <h2 id="player-title" className="player-stage__title">
              {title}
            </h2>
          </div>
        </div>

        <div className="player-main">
          {/* Transcript: every sentence of the museum text, verbatim */}
          <div
            ref={scrollerRef}
            className="player-transcript"
            aria-label={L.transcript}
            role="region"
            onWheel={() => (userScrollUntil.current = Date.now() + 4000)}
            onTouchMove={() => (userScrollUntil.current = Date.now() + 4000)}
          >
            <div className="player-transcript__inner">
              {!noVoice && <p className="player-hint">{L.tapToJump}</p>}
              {s.cues.map((cue, i) => {
                const newParagraph = i > 0 && cue.paragraph !== s.cues[i - 1].paragraph;
                const state = !active ? "idle" : i < s.index ? "past" : i === s.index ? "current" : "future";
                const current = state === "current";
                const className = `player-line${newParagraph ? " player-line--para" : ""}`;
                const body =
                  current && s.spoken > 0 ? (
                    <>
                      <span className="player-line__spoken">{cue.text.slice(0, s.spoken)}</span>
                      {cue.text.slice(s.spoken)}
                    </>
                  ) : current && (!s.wordTiming || s.status !== "playing") ? (
                    <span className="player-line__sweep">{cue.text}</span>
                  ) : (
                    cue.text
                  );
                if (noVoice)
                  return (
                    <p key={i} className={className} data-state="idle">
                      {cue.text}
                    </p>
                  );
                return (
                  <button
                    key={i}
                    type="button"
                    className={className}
                    data-state={state}
                    data-current={current || undefined}
                    aria-current={current ? "true" : undefined}
                    onClick={() => {
                      userScrollUntil.current = 0;
                      readAloud.seek(i);
                    }}
                  >
                    {body}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            {active && s.cues[s.index] ? s.cues[s.index].text : ""}
          </p>

          {/* Controls */}
          <div className="player-controls">
            {noVoice ? (
              <div className="player-novoice" role="status">
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M11 5L6 9H3v6h3l5 4V5z" />
                  <path d="M22 9l-6 6M16 9l6 6" />
                </svg>
                <p>
                  <span className="block font-semibold">{t("noVoice", lang)}</span>
                  <span className="text-white/75">{L.readBelow}</span>
                </p>
              </div>
            ) : (
              <>
                <div
                  className="player-bar"
                  role="slider"
                  tabIndex={0}
                  aria-label={L.transcript}
                  aria-valuemin={1}
                  aria-valuemax={Math.max(1, total)}
                  aria-valuenow={s.index + 1}
                  aria-valuetext={sentenceOf(L, s.index + 1, total)}
                  onPointerDown={onBar}
                  onKeyDown={onBarKey}
                >
                  <div className="player-bar__track">
                    {s.cues.map((cue, i) => {
                      const fill = !active ? 0 : i < s.index ? 1 : i === s.index ? (s.spoken > 0 ? s.spoken / cue.text.length : 0) : 0;
                      return (
                        <span key={i} style={{ flexGrow: cue.text.length }} data-current={(active && i === s.index) || undefined}>
                          <i style={{ transform: `scaleX(${fill})` }} />
                        </span>
                      );
                    })}
                  </div>
                </div>
                <div className="player-buttons">
                  <button type="button" onClick={() => readAloud.cycleRate()} aria-label={`${L.speed}: ${rateLabel}`} className="player-rate">
                    {rateLabel}
                  </button>
                  <button type="button" onClick={() => readAloud.prev()} aria-label={L.prev} disabled={!active || s.index === 0} className="player-skip">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
                      <path d="M7 5.5a1 1 0 0 1 2 0v4.6l8.5-5.3A1 1 0 0 1 19 5.7v12.6a1 1 0 0 1-1.5.9L9 13.9v4.6a1 1 0 0 1-2 0z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => readAloud.toggle()}
                    aria-label={s.status === "playing" ? t("pause", lang) : t("listen", lang)}
                    aria-pressed={s.status === "playing"}
                    className="player-play"
                  >
                    <PlayPauseIcon playing={s.status === "playing"} className="h-8 w-8" />
                  </button>
                  <button type="button" onClick={() => readAloud.next()} aria-label={L.next} disabled={total === 0 || (active && s.index >= total - 1 && s.status !== "playing")} className="player-skip">
                    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
                      <path d="M17 5.5a1 1 0 0 0-2 0v4.6L6.5 4.8A1 1 0 0 0 5 5.7v12.6a1 1 0 0 0 1.5.9l8.5-5.3v4.6a1 1 0 0 0 2 0z" />
                    </svg>
                  </button>
                  <span className="player-count" aria-hidden>
                    {total > 0 ? `${active ? s.index + 1 : 1} / ${total}` : ""}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
