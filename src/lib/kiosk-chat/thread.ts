/**
 * The kiosk's "Ask the guide" thread about one exhibit, as pure data: a reducer, the history the
 * guide API gets, which suggestion chips remain, and how an /api/guide response becomes a message.
 * Guide messages only ever hold claims that passed verifyClaims on the server, or the museum's
 * honest "not in our data" refusal.
 */
import { NOT_IN_MUSEUM_DATA } from "@/lib/guide/messages";
import { MAX_HISTORY_TURNS, type GuideMode, type GuideTurn } from "@/lib/guide/prompt";
import type { GuideClaim } from "@/lib/guide/verify-claims";
import type { Lang } from "@/lib/i18n/locales";

/** Suggested questions: the only input in gesture mode. "story" asks for the guide's story mode. */
export const CHIPS = ["story", "when", "who", "special"] as const;
export type ChipId = (typeof CHIPS)[number];

/** Same limit as the turn schema of POST /api/guide. */
export const MAX_TURN_TEXT = 2000;

export type ChatErrorKind = "unavailable" | "not_configured";

export type ThreadMessage =
  | { id: number; role: "visitor"; text: string; chip: ChipId | null }
  | { id: number; role: "guide"; claims: GuideClaim[] }
  | { id: number; role: "refusal"; text: string }
  | { id: number; role: "error"; kind: ChatErrorKind };

export interface ChatRequest {
  mode: GuideMode;
  question?: string;
  chip: ChipId | null;
}

export interface Thread {
  /** Exhibit + language the thread is about; actions for another key reset or are ignored. */
  key: string;
  messages: ThreadMessage[];
  /** The request waiting for the guide (typing indicator), or null. */
  pending: ChatRequest | null;
  /** The last request sent, so a failed one can be retried. */
  lastRequest: ChatRequest | null;
  nextId: number;
}

export type Outcome =
  | { type: "answer"; claims: GuideClaim[] }
  | { type: "refusal"; message: string }
  | { type: "error"; kind: ChatErrorKind };

export type ThreadAction =
  | { type: "ask"; key: string; request: ChatRequest; text: string }
  | { type: "retry"; key: string }
  | (Outcome & { key: string });

export const threadKey = (exhibitId: string, lang: Lang) => `${exhibitId}:${lang}`;

export function emptyThread(key: string): Thread {
  return { key, messages: [], pending: null, lastRequest: null, nextId: 1 };
}

function append(thread: Thread, message: ThreadMessage extends infer M ? (M extends ThreadMessage ? Omit<M, "id"> : never) : never): Thread {
  return { ...thread, messages: [...thread.messages, { ...message, id: thread.nextId } as ThreadMessage], nextId: thread.nextId + 1 };
}

export function threadReducer(state: Thread, action: ThreadAction): Thread {
  switch (action.type) {
    case "ask": {
      const base = state.key === action.key ? state : emptyThread(action.key);
      const text = action.text.trim();
      if (base.pending || !text) return base;
      const asked = append(base, { role: "visitor", text, chip: action.request.chip });
      return { ...asked, pending: action.request, lastRequest: action.request };
    }
    case "retry": {
      const last = state.messages.at(-1);
      if (state.key !== action.key || state.pending || !state.lastRequest || last?.role !== "error") return state;
      return { ...state, messages: state.messages.slice(0, -1), pending: state.lastRequest };
    }
    default: {
      // An answer for an exhibit or language the visitor has already left is dropped.
      if (state.key !== action.key || !state.pending) return state;
      const settled = { ...state, pending: null };
      if (action.type === "answer") return append(settled, { role: "guide", claims: action.claims });
      if (action.type === "refusal") return append(settled, { role: "refusal", text: action.message });
      return append(settled, { role: "error", kind: action.kind });
    }
  }
}

const clip = (text: string) => text.slice(0, MAX_TURN_TEXT);

/**
 * What the guide sees of the chat: answered questions and the guide's verified sentences (or its
 * refusal). A question that failed or is still waiting is not context; errors never are.
 */
export function historyFor(messages: ThreadMessage[], max = MAX_HISTORY_TURNS): GuideTurn[] {
  const turns: GuideTurn[] = [];
  messages.forEach((m, i) => {
    const next = messages[i + 1];
    if (m.role === "visitor" && (next?.role === "guide" || next?.role === "refusal")) turns.push({ role: "visitor", text: clip(m.text) });
    else if (m.role === "guide" && messages[i - 1]?.role === "visitor") turns.push({ role: "guide", text: clip(m.claims.map((c) => c.text).join(" ")) });
    else if (m.role === "refusal" && messages[i - 1]?.role === "visitor") turns.push({ role: "guide", text: clip(m.text) });
  });
  // Turns come in visitor/guide pairs; keep whole pairs.
  const keep = max - (max % 2);
  return keep > 0 ? turns.slice(-keep) : [];
}

/** Chips not yet answered, in their fixed order. A chip whose question failed stays available. */
export function remainingChips(messages: ThreadMessage[]): ChipId[] {
  const answered = new Set<ChipId>();
  messages.forEach((m, i) => {
    const next = messages[i + 1];
    if (m.role === "visitor" && m.chip && (next?.role === "guide" || next?.role === "refusal")) answered.add(m.chip);
  });
  return CHIPS.filter((c) => !answered.has(c));
}

/** The guide is not configured on this server: asking again will not help. */
export const isBlocked = (thread: Thread) => thread.messages.some((m) => m.role === "error" && m.kind === "not_configured");

/** The last message is a failure the visitor can retry. */
export function canRetry(thread: Thread): boolean {
  const last = thread.messages.at(-1);
  return !thread.pending && last?.role === "error" && last.kind === "unavailable";
}

export function guideRequestBody(exhibitId: string, lang: Lang, request: ChatRequest, history: GuideTurn[]) {
  return {
    exhibit: exhibitId,
    lang,
    mode: request.mode,
    age: "adult" as const,
    ...(request.mode === "ask" && request.question ? { question: request.question } : {}),
    history,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function claimsOf(value: unknown): GuideClaim[] | null {
  if (!Array.isArray(value)) return null;
  const claims = value.filter(
    (c): c is GuideClaim => isRecord(c) && typeof c.text === "string" && typeof c.quote === "string" && c.text.trim() !== "",
  );
  return claims.length === value.length ? claims.map((c) => ({ text: c.text, quote: c.quote })) : null;
}

/**
 * Reads a POST /api/guide response. Anything unexpected becomes a calm "try again", never a raw
 * error; a 503 naming a missing env variable means the guide is not configured.
 */
export function outcomeFromResponse(status: number, body: unknown, lang: Lang): Outcome {
  const answer = isRecord(body) && isRecord(body.answer) ? body.answer : null;
  if (status >= 200 && status < 300 && answer) {
    if (answer.kind === "refusal") {
      return { type: "refusal", message: typeof answer.message === "string" && answer.message ? answer.message : NOT_IN_MUSEUM_DATA[lang] };
    }
    if (answer.kind === "answer") {
      const claims = claimsOf(answer.claims);
      if (claims && claims.length > 0) return { type: "answer", claims };
      if (claims) return { type: "refusal", message: NOT_IN_MUSEUM_DATA[lang] };
    }
  }
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  if (status === 503 && typeof error?.missingEnv === "string") return { type: "error", kind: "not_configured" };
  return { type: "error", kind: "unavailable" };
}
