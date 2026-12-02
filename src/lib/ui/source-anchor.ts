/**
 * Shared contract between visitor-card features that point at the museum's original text
 * (citation chips, stories, the guide, the karaoke player). Pure: no React, no DOM access.
 *
 * - The story text is split into paragraphs with `splitParagraphs`; paragraph i renders with id
 *   `paragraphId(i)` so any feature can scroll to it.
 * - A feature asks the card to highlight a quote by dispatching `HIGHLIGHT_SOURCE_EVENT` on
 *   `window` with a `HighlightSourceDetail`. The story text component listens, expands itself,
 *   marks the quote and scrolls it into view.
 */
import { normalizeForMatch } from "@/lib/guide/verify-claims";

export const HIGHLIGHT_SOURCE_EVENT = "museum:highlight-source";
export const OPEN_STORIES_EVENT = "museum:open-stories";
export const OPEN_PLAYER_EVENT = "museum:open-player";

export interface HighlightSourceDetail {
  /** Verbatim fragment of the source text. */
  quote: string;
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function paragraphId(index: number): string {
  return `src-p-${index}`;
}

export interface QuoteLocation {
  paragraph: number;
  /** Character range inside the paragraph's original (un-normalized) text. */
  start: number;
  end: number;
}

/**
 * Finds a quote in the paragraphs, tolerant to the same formatting differences as
 * `verifyClaims` (case, ё/е, quote marks, dashes, whitespace). Returns null when absent.
 */
export function findQuote(paragraphs: readonly string[], quote: string): QuoteLocation | null {
  const want = normalizeForMatch(quote);
  if (!want) return null;
  for (let p = 0; p < paragraphs.length; p++) {
    const { normalized, map } = normalizeWithMap(paragraphs[p]);
    const at = normalized.indexOf(want);
    if (at === -1) continue;
    return { paragraph: p, start: map[at], end: map[at + want.length - 1] + 1 };
  }
  return null;
}

/**
 * Character-by-character version of normalizeForMatch that remembers where each normalized
 * character came from, so a match can be mapped back to the original text for <mark>.
 */
function normalizeWithMap(text: string): { normalized: string; map: number[] } {
  let normalized = "";
  const map: number[] = [];
  let lastWasSpace = true;
  for (let i = 0; i < text.length; i++) {
    let ch = text[i].normalize("NFKC").toLowerCase();
    if (ch === "ё") ch = "е";
    if (/["'`«»“”„‟‘’‚‛]/.test(ch)) continue;
    if (/[‐‑‒–—―−]/.test(ch)) ch = "-";
    if (/\s/.test(ch)) {
      if (lastWasSpace) continue;
      ch = " ";
      lastWasSpace = true;
    } else {
      lastWasSpace = false;
    }
    for (const c of ch) {
      normalized += c;
      map.push(i);
    }
  }
  return { normalized, map };
}
