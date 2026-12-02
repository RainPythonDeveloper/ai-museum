"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { CitationChip, QuoteMark } from "@/components/citations/CitationChip";
import type { Lang } from "@/lib/i18n/locales";
import { factOf, slideSeconds, storyLabels, type QuoteSource, type StoryLabels } from "@/lib/stories/labels";
import { OPEN_PLAYER_EVENT, OPEN_STORIES_EVENT, paragraphId } from "@/lib/ui/source-anchor";

export interface ExhibitStoriesProps {
  /** Verbatim sentences from the description (pickStoryFacts, computed on the server). */
  facts: string[];
  photo: string | null;
  name: string;
  era: string | null;
  /** Visitor UI language. */
  lang: Lang;
  /** Language of the text the facts come from (differs from `lang` on a fallback). */
  textLang: Lang;
  source: QuoteSource;
}

/**
 * "The essentials in 30 seconds": a full-screen, Instagram-style story viewer over the exhibit
 * photo. Opens on OPEN_STORIES_EVENT; every slide is a verbatim sentence of the original text with
 * a chip that jumps to it in the card.
 */
export function ExhibitStories(props: ExhibitStoriesProps) {
  // `session` remounts the viewer on every opening, so it always starts at the first fact.
  const [state, setState] = useState({ open: false, session: 0 });
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onOpen = () => {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setState((s) => (s.open ? s : { open: true, session: s.session + 1 }));
    };
    window.addEventListener(OPEN_STORIES_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_STORIES_EVENT, onOpen);
  }, []);

  const close = useCallback(() => {
    setState((s) => ({ ...s, open: false }));
    returnFocus.current?.focus({ preventScroll: true });
  }, []);

  if (!state.open || props.facts.length === 0) return null;
  return createPortal(<StoriesViewer key={state.session} {...props} onClose={close} />, document.body);
}

const CROPS = 4;

function StoriesViewer({ facts, photo, name, era, lang, textLang, source, onClose }: ExhibitStoriesProps & { onClose: () => void }) {
  const labels = storyLabels(lang);
  const total = facts.length;
  // `starts[i]` changes each time slide i becomes active: it keys the photo so its camera move
  // restarts, while the outgoing slide (`prev`) keeps its element and freezes mid-move as it fades.
  const [nav, setNav] = useState({ index: 0, prev: -1, tick: 0, starts: [] as number[] });
  const { index, prev: outgoing, tick } = nav;
  const [paused, setPaused] = useState(false);
  const [holding, setHolding] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dragY, setDragY] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const gesture = useRef<{ x: number; y: number; moved: boolean; held: boolean; timer: number } | null>(null);

  const isEnd = index >= total;
  const running = !paused && !holding && !hidden && !isEnd && dragY === 0;

  const go = useCallback(
    (to: number) => {
      const target = Math.max(0, Math.min(total, to));
      setNav((n) => {
        const starts = [...n.starts];
        starts[target] = n.tick + 1;
        return { index: target, prev: n.index === target ? n.prev : n.index, tick: n.tick + 1, starts };
      });
    },
    [total],
  );
  const next = useCallback(() => {
    if (index < total) go(index + 1);
  }, [go, index, total]);
  const prev = useCallback(() => go(index - 1), [go, index]);

  // Body scroll lock, initial focus and pausing in a background tab.
  useEffect(() => {
    const html = document.documentElement;
    const before = { html: html.style.overflow, body: document.body.style.overflow };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onVisibility = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      html.style.overflow = before.html;
      document.body.style.overflow = before.body;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const closeThen = (after?: () => void) => {
    onClose();
    if (after) requestAnimationFrame(() => requestAnimationFrame(after));
  };

  const listen = () => closeThen(() => window.dispatchEvent(new CustomEvent(OPEN_PLAYER_EVENT)));
  const readOriginal = () =>
    closeThen(() => {
      const el = document.getElementById(paragraphId(0));
      if (!el) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = el.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
    });

  function onKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    } else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      setPaused((p) => !p);
    } else if (e.key === "Tab") {
      trapFocus(e, rootRef.current);
    }
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-released pointers cannot be captured; the gesture still works.
    }
    const timer = window.setTimeout(() => {
      if (gesture.current) gesture.current.held = true;
      setHolding(true);
    }, 220);
    gesture.current = { x: e.clientX, y: e.clientY, moved: false, held: false, timer };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) > 10) {
      g.moved = true;
      window.clearTimeout(g.timer);
    }
    if (g.moved && dy > 0 && dy > Math.abs(dx)) setDragY(dy);
  }

  function endGesture(e: ReactPointerEvent<HTMLDivElement>, cancelled = false) {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    window.clearTimeout(g.timer);
    setHolding(false);
    setDragY(0);
    if (cancelled) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (dy > 110 && dy > Math.abs(dx)) return onClose();
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? next() : prev();
    if (g.held || g.moved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX - rect.left < rect.width * 0.3) prev();
    else next();
  }

  const current = isEnd ? null : facts[index];
  const seconds = current ? slideSeconds(current) : 0;
  const frameStyle = {
    "--stories-play": running ? "running" : "paused",
    "--stories-dur": `${seconds}s`,
    transform: dragY ? `translate3d(0, ${dragY}px, 0) scale(${1 - Math.min(dragY, 400) / 2400})` : undefined,
    transition: dragY ? "none" : undefined,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className="stories"
      role="dialog"
      aria-modal="true"
      aria-label={`${labels.title}: ${name}`}
      onKeyDown={onKeyDown}
      style={{ "--stories-backdrop": String(1 - Math.min(dragY, 400) / 600) } as CSSProperties}
    >
      <div className="stories__frame" style={frameStyle}>
        {/* Slides: same photo, a different crop and slow camera move per fact */}
        {facts.map((fact, i) => {
          const active = i === index;
          return (
            <section
              key={i}
              className="stories-slide"
              data-active={active || undefined}
              aria-hidden={!active}
              inert={!active}
              aria-roledescription="slide"
              aria-label={factOf(labels, i + 1, total)}
            >
              <Photo photo={photo} crop={i % CROPS} state={active ? "play" : i === outgoing ? "freeze" : "idle"} start={nav.starts[i] ?? 0} />
              <div className="stories-slide__shade" aria-hidden />
              <div className="stories-slide__body">
                <p className="stories-eyebrow stories-rise">
                  <span className="stories-eyebrow__count">
                    {String(i + 1).padStart(2, "0")}
                    <span className="stories-eyebrow__of"> / {String(total).padStart(2, "0")}</span>
                  </span>
                  <span className="stories-eyebrow__rule" aria-hidden />
                  <span className="stories-eyebrow__title">{labels.title}</span>
                </p>
                <QuoteMark className="stories-quote-mark stories-rise" />
                <blockquote lang={textLang} className={`stories-quote stories-rise ${quoteSize(fact)}`}>
                  {fact}
                </blockquote>
                <CitationChip
                  quote={fact}
                  lang={lang}
                  source={source}
                  tone="dark"
                  onActivate={onClose}
                  className="stories-chip stories-rise"
                />
              </div>
            </section>
          );
        })}

        <EndCard
          active={isEnd}
          photo={photo}
          name={name}
          labels={labels}
          onListen={listen}
          onRead={readOriginal}
          onReplay={() => go(0)}
        />

        {/* Tap / hold / swipe surface under the text; the text layer lets pointers through */}
        <div
          className="stories__touch"
          aria-hidden
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endGesture(e)}
          onPointerCancel={(e) => endGesture(e, true)}
          onContextMenu={(e) => e.preventDefault()}
          data-end={isEnd || undefined}
        />

        {index === 0 && tick === 0 && (
          <p className="stories-hint" aria-hidden>
            {labels.hint}
          </p>
        )}

        {/* Top: segmented progress, exhibit, pause and close */}
        <div className="stories__top">
          <div className="stories-progress" aria-hidden>
            {[...facts, null].map((_, i) => (
              <span key={i} className="stories-progress__seg">
                <span
                  key={i === index ? `active-${tick}` : `seg-${i}`}
                  className="stories-progress__fill"
                  data-state={i < index || (isEnd && i === total) ? "done" : i === index ? "active" : "todo"}
                  onAnimationEnd={i === index && !isEnd ? next : undefined}
                />
              </span>
            ))}
          </div>
          <div className="stories__bar">
            <span className="stories__thumb" aria-hidden>
              {photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" />
              )}
            </span>
            <span className="stories__who">
              <span className="stories__name">{name}</span>
              {era && <span className="stories__era">{era}</span>}
            </span>
            {!isEnd && (
              <button
                type="button"
                className="stories-icon-btn"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? labels.play : labels.pause}
              >
                {paused ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                    <path d="M8 5.5v13l10.5-6.5L8 5.5z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
                    <rect x="6.5" y="5" width="3.6" height="14" rx="1.2" />
                    <rect x="13.9" y="5" width="3.6" height="14" rx="1.2" />
                  </svg>
                )}
              </button>
            )}
            <button ref={closeRef} type="button" className="stories-icon-btn" onClick={onClose} aria-label={labels.close}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Keyboard and screen-reader navigation; visible only when focused */}
        <div className="stories__sr-nav">
          <button type="button" className="stories-sr-btn" onClick={prev} disabled={index === 0}>
            {labels.previous}
          </button>
          <button type="button" className="stories-sr-btn" onClick={next} disabled={isEnd}>
            {labels.next}
          </button>
        </div>
        <p className="sr-only" aria-live="polite">
          {current ? `${factOf(labels, index + 1, total)}. ${current}` : labels.endTitle}
        </p>
      </div>
    </div>
  );
}

function Photo({ photo, crop, state, start }: { photo: string | null; crop: number; state: "play" | "freeze" | "idle"; start: number }) {
  if (!photo) return <div className="stories-photo stories-photo--empty" aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={start}
      src={photo}
      alt=""
      aria-hidden
      draggable={false}
      className={`stories-photo stories-photo--crop${crop}`}
      data-motion={state === "idle" ? undefined : state}
    />
  );
}
function EndCard({
  active,
  photo,
  name,
  labels,
  onListen,
  onRead,
  onReplay,
}: {
  active: boolean;
  photo: string | null;
  name: string;
  labels: StoryLabels;
  onListen: () => void;
  onRead: () => void;
  onReplay: () => void;
}) {
  return (
    <section className="stories-slide stories-end" data-active={active || undefined} aria-hidden={!active} inert={!active}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" aria-hidden draggable={false} className="stories-photo stories-end__photo" />
      ) : (
        <div className="stories-photo stories-photo--empty" aria-hidden />
      )}
      <div className="stories-end__veil" aria-hidden />
      <div className="stories-end__body">
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" aria-hidden draggable={false} className="stories-end__medallion stories-rise" />
        )}
        <span className="stories-end__ornament ornament-band stories-rise" aria-hidden />
        <p className="stories-end__name stories-rise">{name}</p>
        <h2 className="stories-end__title stories-rise">{labels.endTitle}</h2>
        <p className="stories-end__note stories-rise">
          <svg viewBox="0 0 24 24" className="stories-end__note-mark" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 12.2l2.4 2.4 4.8-5" />
          </svg>
          {labels.endNote}
        </p>
        <div className="stories-end__actions stories-rise">
          <button type="button" className="stories-cta stories-cta--primary" onClick={onListen}>
            <span className="stories-cta__icon" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor">
                <path d="M8 5.5v13l10.5-6.5L8 5.5z" />
              </svg>
            </span>
            {labels.listenFull}
          </button>
          <button type="button" className="stories-cta stories-cta--glass" onClick={onRead}>
            <span className="stories-cta__icon" aria-hidden>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5v13c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5v-13z" />
                <path d="M12 6v13" />
              </svg>
            </span>
            {labels.readOriginal}
          </button>
          <button type="button" className="stories-replay" onClick={onReplay}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 12a8 8 0 1 0 2.4-5.7" />
              <path d="M4 4v4.5h4.5" />
            </svg>
            {labels.watchAgain}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Large display type for short facts, a calmer size for long (often Kazakh) sentences. */
function quoteSize(fact: string): string {
  if (fact.length <= 100) return "stories-quote--xl";
  if (fact.length <= 160) return "stories-quote--lg";
  return "stories-quote--md";
}

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

function trapFocus(e: ReactKeyboardEvent, root: HTMLElement | null) {
  if (!root) return;
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest("[inert]"));
  if (items.length === 0) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  } else if (!root.contains(document.activeElement)) {
    e.preventDefault();
    first.focus();
  }
}
