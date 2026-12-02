"use client";
import { useId, useState } from "react";
import type { Lang } from "@/lib/i18n/locales";
import { storyLabels, type QuoteSource } from "@/lib/stories/labels";
import { HIGHLIGHT_SOURCE_EVENT, type HighlightSourceDetail } from "@/lib/ui/source-anchor";

/**
 * Asks the card to highlight a verbatim quote in the original text. Dispatched two frames later
 * so a caller that closes an overlay first (and unlocks page scroll) lets the card lay out before
 * it scrolls to the mark.
 */
export function highlightSource(quote: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      window.dispatchEvent(new CustomEvent<HighlightSourceDetail>(HIGHLIGHT_SOURCE_EVENT, { detail: { quote } })),
    ),
  );
}

export function QuoteMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M10 6.5C6.6 7.6 4.5 10.3 4.5 14v3.5h5.2v-5.2H7.3c.2-2 1.4-3.4 3.4-4.2L10 6.5zm9 0c-3.4 1.1-5.5 3.8-5.5 7.5v3.5h5.2v-5.2h-2.4c.2-2 1.4-3.4 3.4-4.2L19 6.5z" />
    </svg>
  );
}

/**
 * Small "From the museum text" chip, reusable by Stories and the AI guide. Tapping it highlights
 * the quote in the card's original text. With `expandable`, the first tap reveals the quote inline
 * and a second action jumps to it.
 */
export function CitationChip({
  quote,
  lang,
  source = "museum",
  tone = "light",
  expandable = false,
  onActivate,
  className = "",
}: {
  quote: string;
  lang: Lang;
  source?: QuoteSource;
  tone?: "light" | "dark";
  expandable?: boolean;
  /** Called before the highlight is dispatched, e.g. to close an overlay. */
  onActivate?: () => void;
  className?: string;
}) {
  const labels = storyLabels(lang);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const jump = () => {
    onActivate?.();
    highlightSource(quote);
  };

  const chip = (
    <button
      type="button"
      className={`citation-chip citation-chip--${tone}`}
      onClick={expandable ? () => setOpen((v) => !v) : jump}
      aria-label={expandable ? undefined : `${labels.from[source]}. ${labels.showInText}`}
      aria-expanded={expandable ? open : undefined}
      aria-controls={expandable ? panelId : undefined}
    >
      <QuoteMark className="citation-chip__mark" />
      <span>{labels.from[source]}</span>
      <svg viewBox="0 0 24 24" className="citation-chip__arrow" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {expandable && !open ? <path d="M6 9l6 6 6-6" /> : expandable ? <path d="M6 15l6-6 6 6" /> : <path d="M7 17L17 7M9 7h8v8" />}
      </svg>
    </button>
  );

  if (!expandable) return <span className={className}>{chip}</span>;
  return (
    <span className={`citation-chip-wrap ${className}`}>
      {chip}
      {open && (
        <span id={panelId} className={`citation-quote citation-quote--${tone}`}>
          <q className="citation-quote__text">{quote}</q>
          <button type="button" className="citation-quote__jump" onClick={jump}>
            {labels.showInText}
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        </span>
      )}
    </span>
  );
}
