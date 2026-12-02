// Browser side of the passport: localStorage read/write plus a React hook that hydrates without a
// mismatch (the server snapshot is "unknown", the client then renders the real stamps).
import { useMemo, useSyncExternalStore } from "react";
import {
  EMPTY_PASSPORT,
  PASSPORT_STORAGE_KEY,
  addStamp,
  parsePassport,
  serializePassport,
  type PassportState,
} from "@/lib/passport/state";

const CHANGE_EVENT = "museum:passport-change";

function readRaw(): string {
  try {
    return window.localStorage.getItem(PASSPORT_STORAGE_KEY) ?? "";
  } catch {
    return ""; // storage disabled (privacy mode, sandboxed iframe)
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === PASSPORT_STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export interface PassportView {
  /** False during server render and hydration: progress is not known yet. */
  ready: boolean;
  state: PassportState;
}

export function usePassport(): PassportView {
  const raw = useSyncExternalStore<string | null>(subscribe, readRaw, () => null);
  return useMemo(() => (raw === null ? { ready: false, state: EMPTY_PASSPORT } : { ready: true, state: parsePassport(raw).state }), [raw]);
}

/** Stamps the exhibit on the first visit. `added` is false on a repeat visit or when storage is unavailable. */
export function recordVisit(exhibitId: string, now = new Date()): { added: boolean; state: PassportState } {
  const parsed = parsePassport(readRaw());
  if (!parsed.writable) return { added: false, state: parsed.state };
  const next = addStamp(parsed.state, exhibitId, now);
  if (next === parsed.state) return { added: false, state: next };
  try {
    window.localStorage.setItem(PASSPORT_STORAGE_KEY, serializePassport(next));
  } catch {
    return { added: false, state: parsed.state };
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return { added: true, state: next };
}
