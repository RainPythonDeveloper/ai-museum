/**
 * "Жолжазба" passport: which exhibit cards a visitor has opened, kept in the browser's localStorage
 * (no account). Pure: the browser store in src/components/passport reads and writes the strings.
 */

export const PASSPORT_STORAGE_KEY = "ai-museum.passport";
export const PASSPORT_VERSION = 1;

/** Same rule as EXHIBIT_ID_PATTERN in src/lib/exhibits/id.ts, copied because that module imports node:crypto. */
const STAMP_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;

/** Guards against a tampered value filling memory; far above any real collection. */
export const MAX_STAMPS = 500;

export interface PassportState {
  /** Exhibit id → ISO time of the first visit. */
  stamps: Readonly<Record<string, string>>;
}

export type PassportIssue = "corrupt" | "invalid" | "future-version";

export interface ParsedPassport {
  state: PassportState;
  /**
   * False when the stored value was written by a newer app version: we show an empty passport
   * but never overwrite data we do not understand.
   */
  writable: boolean;
  issue: PassportIssue | null;
}

export const EMPTY_PASSPORT: PassportState = Object.freeze({ stamps: Object.freeze({}) });

export interface Progress {
  collected: number;
  total: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function normalizeTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function parsePassport(raw: string | null): ParsedPassport {
  if (raw === null || raw.trim() === "") return { state: EMPTY_PASSPORT, writable: true, issue: null };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state: EMPTY_PASSPORT, writable: true, issue: "corrupt" };
  }
  if (!isRecord(data) || typeof data.v !== "number" || !Number.isInteger(data.v) || data.v < 1) {
    return { state: EMPTY_PASSPORT, writable: true, issue: "invalid" };
  }
  if (data.v > PASSPORT_VERSION) return { state: EMPTY_PASSPORT, writable: false, issue: "future-version" };
  if (!isRecord(data.stamps)) return { state: EMPTY_PASSPORT, writable: true, issue: "invalid" };

  const stamps: Record<string, string> = {};
  let count = 0;
  for (const [id, time] of Object.entries(data.stamps)) {
    if (count >= MAX_STAMPS) break;
    const at = normalizeTime(time);
    if (!STAMP_ID_PATTERN.test(id) || !at) continue; // drop the bad entry, keep the rest
    stamps[id] = at;
    count++;
  }
  return { state: { stamps }, writable: true, issue: null };
}

export function serializePassport(state: PassportState): string {
  const stamps: Record<string, string> = {};
  for (const id of Object.keys(state.stamps).sort()) stamps[id] = state.stamps[id];
  return JSON.stringify({ v: PASSPORT_VERSION, stamps });
}

export const hasStamp = (state: PassportState, id: string): boolean => Object.hasOwn(state.stamps, id);

/** Records the first visit; a repeat visit or an invalid id returns the same object unchanged. */
export function addStamp(state: PassportState, id: string, now: Date): PassportState {
  if (!STAMP_ID_PATTERN.test(id) || hasStamp(state, id)) return state;
  if (Object.keys(state.stamps).length >= MAX_STAMPS) return state;
  return { stamps: { ...state.stamps, [id]: now.toISOString() } };
}

/** Progress against the published list: stamps of unknown or unpublished ids do not count. */
export function progressOf(state: PassportState, publishedIds: readonly string[]): Progress {
  const unique = [...new Set(publishedIds)];
  return { collected: unique.filter((id) => hasStamp(state, id)).length, total: unique.length };
}

export const isComplete = (p: Progress): boolean => p.total > 0 && p.collected >= p.total;

/** The first published exhibit without a stamp, in list order; null when all are collected. */
export function nextUncollected(state: PassportState, publishedIds: readonly string[]): string | null {
  return publishedIds.find((id) => !hasStamp(state, id)) ?? null;
}

/** Time of the stamp that completed the route, or null while it is incomplete. */
export function completedAt(state: PassportState, publishedIds: readonly string[]): string | null {
  if (!isComplete(progressOf(state, publishedIds))) return null;
  return publishedIds.map((id) => state.stamps[id]).reduce((a, b) => (b > a ? b : a));
}
