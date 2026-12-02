/**
 * Anti-hallucination gate for the AI guide (brief 3.3: "never invents facts").
 *
 * The model must answer as a list of claims, each with a verbatim `quote` from the museum's
 * source text. A claim survives only if its quote is really in the source. This catches invented
 * facts with a supporting quote that does not exist; it cannot catch a real quote attached to a
 * sentence that distorts it, which is what `npm run eval` checks.
 */

export interface GuideClaim {
  /** Sentence shown to the visitor, in the visitor's language. */
  text: string;
  /** Verbatim fragment of the source text (in the source language) that supports `text`. */
  quote: string;
}

export type RejectionReason = "empty_text" | "empty_quote" | "quote_too_short" | "quote_not_in_source";

export interface VerificationResult {
  supported: GuideClaim[];
  rejected: { claim: GuideClaim; reason: RejectionReason }[];
}

export interface VerifyOptions {
  /** A quote shorter than this many words can match almost anything, so it does not count as support. */
  minQuoteWords?: number;
}

const QUOTE_CHARS = /["'`«»“”„‟‘’‚‛]/g;
const DASHES = /[‐‑‒–—―−]/g;

/**
 * Normalizes text so formatting differences do not break matching:
 * Unicode form, case, ё→е, quote marks, dash variants, whitespace, and punctuation at the edges.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(QUOTE_CHARS, "")
    .replace(DASHES, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s.,;:!?…-]+|[\s.,;:!?…-]+$/g, "");
}

const countWords = (normalized: string) => (normalized ? normalized.split(" ").length : 0);

export function verifyClaims(claims: GuideClaim[], sourceText: string, options: VerifyOptions = {}): VerificationResult {
  const minWords = options.minQuoteWords ?? 3;
  const source = normalizeForMatch(sourceText);
  const result: VerificationResult = { supported: [], rejected: [] };

  for (const claim of claims) {
    const quote = normalizeForMatch(claim.quote ?? "");
    let reason: RejectionReason | null = null;
    if (!claim.text?.trim()) reason = "empty_text";
    else if (!quote) reason = "empty_quote";
    else if (countWords(quote) < minWords) reason = "quote_too_short";
    else if (!source.includes(quote)) reason = "quote_not_in_source";

    if (reason) result.rejected.push({ claim, reason });
    else result.supported.push(claim);
  }
  return result;
}
