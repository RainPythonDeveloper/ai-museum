"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { shouldCollapse, splitAtRange } from "@/lib/exhibits/reading";
import {
  findQuote,
  HIGHLIGHT_SOURCE_EVENT,
  paragraphId,
  splitParagraphs,
  type HighlightSourceDetail,
  type QuoteLocation,
} from "@/lib/ui/source-anchor";

const MARK_MS = 6500;

/**
 * The museum's original text, the source every quote chip points at. Long texts start collapsed;
 * a HIGHLIGHT_SOURCE_EVENT expands it, marks the quoted fragment in gold and scrolls to it.
 * Every paragraph is always in the DOM (collapsed only visually) so anchors `src-p-<i>` exist.
 */
export function ExpandableText({
  text,
  heading,
  more,
  less,
  previewChars = 650,
}: {
  text: string;
  heading: string;
  more: string;
  less: string;
  previewChars?: number;
}) {
  const paragraphs = useMemo(() => splitParagraphs(text), [text]);
  const collapsible = shouldCollapse(paragraphs, previewChars);
  const [open, setOpen] = useState(false);
  const [mark, setMark] = useState<(QuoteLocation & { nonce: number }) | null>(null);
  const markRef = useRef<HTMLElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const bodyId = "card-original-text";

  useEffect(() => {
    const onHighlight = (e: Event) => {
      const quote = (e as CustomEvent<HighlightSourceDetail>).detail?.quote;
      if (!quote) return;
      const loc = findQuote(paragraphs, quote);
      if (!loc) return;
      setOpen(true);
      setMark({ ...loc, nonce: Date.now() });
    };
    window.addEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
    return () => window.removeEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
  }, [paragraphs]);

  useEffect(() => {
    if (!mark) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Wait a frame so the tab switch and the expansion have been laid out.
    const frame = requestAnimationFrame(() =>
      markRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" }),
    );
    const timer = setTimeout(() => setMark(null), MARK_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [mark]);

  const collapsed = collapsible && !open;

  function toggle() {
    if (open) {
      setOpen(false);
      rootRef.current?.scrollIntoView({ block: "start" });
    } else {
      setOpen(true);
    }
  }

  return (
    <section ref={rootRef} aria-labelledby="card-original-heading" className="card-original">
      <h2 id="card-original-heading" className="card-original__heading">
        <span className="card-original__rule" aria-hidden />
        {heading}
      </h2>
      <div id={bodyId} className={`card-prose ${collapsed ? "card-prose--collapsed" : ""}`}>
        {paragraphs.map((p, i) => {
          if (mark?.paragraph !== i) return <p key={i} id={paragraphId(i)}>{p}</p>;
          const { before, match, after } = splitAtRange(p, mark.start, mark.end);
          return (
            <p key={i} id={paragraphId(i)}>
              {before}
              <mark key={mark.nonce} ref={markRef} className="card-mark">
                {match}
              </mark>
              {after}
            </p>
          );
        })}
      </div>
      {collapsible && (
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId} className="card-more">
          {open ? less : more}
          <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      )}
    </section>
  );
}
