// Kiosk navigation state and the mapping from gestures / keys to actions. Pure, so it is unit-tested
// and shared by gesture, keyboard and mouse input.
import { LANGS, type Lang } from "@/lib/i18n/locales";
import type { GestureEvent, HoldGesture } from "@/lib/gestures/interpreter";
import type { ToastKind } from "@/lib/gestures/labels";

export type KioskAction =
  | { type: "next" }
  | { type: "prev" }
  | { type: "open"; index?: number }
  | { type: "goto"; index: number } // focus a gallery card without opening it
  | { type: "wake" } // a visitor arrived: leave the attract screen
  | { type: "sleep" } // nobody around: back to the attract screen
  | { type: "overview" }
  | { type: "back" } // close the story if open, else go to the overview
  | { type: "story" } // toggle the story; in the overview it opens the selected exhibit
  | { type: "journey" } // exhibit ⇄ its journey through time (the kiosk only sends it when one exists)
  | { type: "chat"; open?: boolean } // the "ask the guide" sheet; no `open` = toggle
  | { type: "narration"; on?: boolean } // the audio guide; no `on` = toggle
  | { type: "input"; mode?: InputMode; silent?: boolean } // gestures ⇄ touch; no mode = toggle
  | { type: "lang"; lang?: Lang } // no lang = next in kk → ru → en
  | { type: "quiz"; answer: "yes" | "no" }
  | { type: "hideToast"; seq: number }
  // Attract mode starts or ends: back to the overview, no toast, story closed (the next visitor starts fresh).
  | { type: "reset"; index?: number; lang?: Lang };

/**
 * How visitors drive the kiosk. "gestures" runs the camera; "touch" turns it off for taps and swipes
 * (phones, or a screen without a camera). "pending" = not decided yet: the camera must not start.
 */
export type InputMode = "pending" | "gestures" | "touch";

export type KioskState = {
  /** attract = idle slideshow, overview = gallery, exhibit = one exhibit, journey = its journey through time. */
  view: "attract" | "overview" | "exhibit" | "journey";
  index: number;
  count: number;
  lang: Lang;
  input: InputMode;
  story: boolean;
  /** The chat sheet is open (exhibit or journey). Story and chat share the right side: one at a time. */
  chat: boolean;
  /** The audio guide speaks the script as the visitor moves through the museum. */
  narration: boolean;
  seq: number;
  toast: { kind: ToastKind; seq: number } | null;
};

export function initialKioskState(
  count: number,
  lang: Lang,
  view: KioskState["view"] = "attract",
  input: InputMode = "gestures",
): KioskState {
  return { view, index: 0, count, lang, input, story: false, chat: false, narration: true, seq: 0, toast: null };
}

/**
 * Initial state for a deep link from the visitor site: `/kiosk?exhibit=<id>&view=journey|exhibit`.
 * An unknown exhibit falls back to the attract screen; a journey link for an exhibit without a journey opens the exhibit.
 */
export function initialFromLink(
  ids: readonly string[],
  lang: Lang,
  link: { exhibit?: string | null; view?: string | null },
  hasJourney: (id: string) => boolean,
): KioskState {
  const base = initialKioskState(ids.length, lang, "attract", "pending"); // input mode resolves on the client, as in Kiosk
  const index = link.exhibit ? ids.indexOf(link.exhibit) : -1;
  if (index < 0) return base;
  const view = link.view === "journey" && hasJourney(ids[index]!) ? "journey" : "exhibit";
  return { ...base, index, view };
}

const HOLD_ACTION: Record<HoldGesture, KioskAction> = {
  Victory: { type: "lang" },
  Closed_Fist: { type: "overview" },
  Thumb_Up: { type: "quiz", answer: "yes" },
  Thumb_Down: { type: "quiz", answer: "no" },
};

/**
 * Swiping the palm to the left pulls the next exhibit in, as on a phone. Pointer events are not
 * actions: the air cursor clicks buttons through the dwell timer instead.
 */
export function actionForGesture(event: GestureEvent): KioskAction | null {
  if (event.type === "swipe") return { type: event.dir === "left" ? "next" : "prev" };
  if (event.type === "hold") return HOLD_ACTION[event.gesture];
  return null;
}

export function actionForKey(key: string): KioskAction | null {
  switch (key) {
    case "ArrowRight":
    case "PageDown":
      return { type: "next" };
    case "ArrowLeft":
    case "PageUp":
      return { type: "prev" };
    case "Enter":
    case " ":
      return { type: "story" };
    case "Escape":
    case "Backspace":
      return { type: "back" };
    case "l":
    case "L":
      return { type: "lang" };
    case "g":
    case "G":
      return { type: "input" };
    case "q":
    case "Q":
      return { type: "chat" };
    case "a":
    case "A":
      return { type: "narration" };
    case "j":
    case "J":
    case "t":
    case "T":
      return { type: "journey" };
    case "1":
      return { type: "lang", lang: "kk" };
    case "2":
      return { type: "lang", lang: "ru" };
    case "3":
      return { type: "lang", lang: "en" };
    default:
      return null;
  }
}

export function nextLang(lang: Lang): Lang {
  return LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length];
}

export function kioskReducer(s: KioskState, a: KioskAction): KioskState {
  const toast = (kind: ToastKind) => ({ seq: s.seq + 1, toast: { kind, seq: s.seq + 1 } });
  switch (a.type) {
    case "next":
    case "prev": {
      if (s.count === 0) return s;
      if (s.view === "attract") return kioskReducer(s, { type: "wake" });
      if (s.view === "journey") return s; // inside a journey, next/prev move between eras (handled by the scene)
      const step = a.type === "next" ? 1 : -1;
      return { ...s, index: (s.index + step + s.count) % s.count, story: false, chat: false, ...toast(a.type) };
    }
    case "open": {
      if (s.count === 0) return s;
      const index = a.index === undefined ? s.index : Math.min(Math.max(0, a.index), s.count - 1);
      return { ...s, view: "exhibit", index, story: false, chat: false, ...toast("open") };
    }
    case "goto": {
      if (s.count === 0) return s;
      const index = ((Math.trunc(a.index) % s.count) + s.count) % s.count;
      return index === s.index ? s : { ...s, index };
    }
    case "wake":
      return s.view === "attract" ? { ...s, view: "overview" } : s;
    case "sleep":
      return s.view === "attract" ? s : { ...s, view: "attract", story: false, chat: false, toast: null };
    case "overview":
      if (s.view === "overview") return s;
      return { ...s, view: "overview", story: false, chat: false, ...toast("overview") };
    case "back":
      if (s.view === "attract") return s;
      if (s.chat) return { ...s, chat: false };
      if (s.view === "journey") return { ...s, view: "exhibit" };
      if (s.story) return { ...s, story: false, chat: false, ...toast("storyClose") };
      return kioskReducer(s, { type: "overview" });
    case "story":
      if (s.view === "attract") return kioskReducer(s, { type: "wake" });
      if (s.view === "overview") return kioskReducer(s, { type: "open" });
      if (s.view === "journey") return s;
      return { ...s, story: !s.story, chat: false, ...toast(s.story ? "storyClose" : "storyOpen") };
    case "journey":
      if (s.count === 0 || s.view === "attract") return s;
      return { ...s, view: s.view === "journey" ? "exhibit" : "journey", story: false, chat: false, toast: null };
    case "chat": {
      if (s.view !== "exhibit" && s.view !== "journey") return s;
      const open = a.open ?? !s.chat;
      return open === s.chat ? s : { ...s, chat: open, story: open ? false : s.story };
    }
    case "narration": {
      const on = a.on ?? !s.narration;
      return on === s.narration ? s : { ...s, narration: on };
    }
    case "input": {
      const mode = a.mode ?? (s.input === "touch" ? "gestures" : "touch");
      if (mode === s.input) return s;
      if (a.silent || mode === "pending") return { ...s, input: mode };
      return { ...s, input: mode, ...toast(mode === "touch" ? "inputTouch" : "inputGestures") };
    }
    case "lang":
      return { ...s, lang: a.lang ?? nextLang(s.lang), ...toast("lang") };
    case "quiz":
      return { ...s, ...toast(a.answer === "yes" ? "quizUp" : "quizDown") };
    case "hideToast":
      return s.toast?.seq === a.seq ? { ...s, toast: null } : s;
    case "reset": {
      const index = s.count === 0 ? 0 : Math.min(Math.max(0, a.index ?? s.index), s.count - 1);
      return { ...s, view: "overview", story: false, chat: false, index, lang: a.lang ?? s.lang, toast: null };
    }
  }
}

/** The first paragraphs of a description that fit in `maxChars` (at least one, cut at a sentence end). */
export function introParagraphs(description: string, maxChars = 650): string[] {
  const paragraphs = description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let used = 0;
  for (const p of paragraphs) {
    if (out.length && used + p.length > maxChars) break;
    if (p.length > maxChars) {
      const cut = p.slice(0, maxChars);
      const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
      out.push(end > maxChars / 3 ? cut.slice(0, end + 1) : `${cut.trimEnd()}…`);
      break;
    }
    out.push(p);
    used += p.length;
  }
  return out;
}
