/** Pure helpers for the visitor card's reading panel (original text, highlight, text size). */

export const TEXT_SIZES = ["m", "l", "xl"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export const DEFAULT_TEXT_SIZE: TextSize = "m";
export const TEXT_SIZE_STORAGE_KEY = "museum:text-size";

/** Value read from localStorage (or anything else) → a known size, defaulting to "m". */
export function parseTextSize(raw: unknown): TextSize {
  return TEXT_SIZES.includes(raw as TextSize) ? (raw as TextSize) : DEFAULT_TEXT_SIZE;
}

/**
 * Whether the text is long enough to start collapsed. A small margin above the preview length
 * avoids a "Read more" button that would reveal only a line or two.
 */
export function shouldCollapse(paragraphs: readonly string[], previewChars: number): boolean {
  const total = paragraphs.reduce((n, p) => n + p.length, 0);
  return total > previewChars * 1.25;
}

export interface Segments {
  before: string;
  match: string;
  after: string;
}

/** Splits a paragraph around [start, end) for a <mark>; out-of-range bounds are clamped. */
export function splitAtRange(text: string, start: number, end: number): Segments {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  return { before: text.slice(0, s), match: text.slice(s, e), after: text.slice(e) };
}
