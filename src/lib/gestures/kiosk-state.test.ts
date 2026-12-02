import { describe, expect, it } from "vitest";
import {
  actionForGesture,
  actionForKey,
  initialFromLink,
  initialKioskState,
  introParagraphs,
  kioskReducer,
  type KioskAction,
  type KioskState,
} from "@/lib/gestures/kiosk-state";

const apply = (s: KioskState, ...actions: KioskAction[]) => actions.reduce(kioskReducer, s);

describe("gesture → action", () => {
  it("maps every gesture of the kiosk", () => {
    expect(actionForGesture({ type: "swipe", dir: "left" })).toEqual({ type: "next" });
    expect(actionForGesture({ type: "swipe", dir: "right" })).toEqual({ type: "prev" });
    expect(actionForGesture({ type: "hold", gesture: "Victory" })).toEqual({ type: "lang" });
    expect(actionForGesture({ type: "hold", gesture: "Closed_Fist" })).toEqual({ type: "overview" });
    expect(actionForGesture({ type: "hold", gesture: "Thumb_Up" })).toEqual({ type: "quiz", answer: "yes" });
    expect(actionForGesture({ type: "hold", gesture: "Thumb_Down" })).toEqual({ type: "quiz", answer: "no" });
    expect(actionForGesture({ type: "pointer", x: 0.5, y: 0.5 })).toBeNull();
  });

  it("keyboard fallback covers the same actions", () => {
    expect(actionForKey("ArrowRight")).toEqual({ type: "next" });
    expect(actionForKey("ArrowLeft")).toEqual({ type: "prev" });
    expect(actionForKey("Enter")).toEqual({ type: "story" });
    expect(actionForKey("Escape")).toEqual({ type: "back" });
    expect(actionForKey("l")).toEqual({ type: "lang" });
    expect(actionForKey("2")).toEqual({ type: "lang", lang: "ru" });
    expect(actionForKey("x")).toBeNull();
  });
});

describe("kioskReducer", () => {
  const start = initialKioskState(3, "kk", "overview");

  it("starts on the overview and opens the selected exhibit", () => {
    expect(start.view).toBe("overview");
    const s = apply(start, { type: "next" }, { type: "story" });
    expect(s).toMatchObject({ view: "exhibit", index: 1, story: false, toast: { kind: "open" } });
  });

  it("wraps around in both directions", () => {
    expect(apply(start, { type: "prev" }).index).toBe(2);
    expect(apply(start, { type: "next" }, { type: "next" }, { type: "next" }).index).toBe(0);
  });

  it("toggles the story and closes it when moving on", () => {
    const open = apply(start, { type: "open", index: 0 }, { type: "story" });
    expect(open).toMatchObject({ story: true, toast: { kind: "storyOpen" } });
    expect(apply(open, { type: "story" })).toMatchObject({ story: false, toast: { kind: "storyClose" } });
    expect(apply(open, { type: "next" }).story).toBe(false);
  });

  it("back closes the story first, then returns to the overview", () => {
    const open = apply(start, { type: "open", index: 2 }, { type: "story" });
    const once = apply(open, { type: "back" });
    expect(once).toMatchObject({ view: "exhibit", story: false });
    expect(apply(once, { type: "back" })).toMatchObject({ view: "overview", index: 2, toast: { kind: "overview" } });
  });

  it("cycles kk → ru → en → kk", () => {
    const langs = [1, 2, 3].map((n) => apply(start, ...Array(n).fill({ type: "lang" })).lang);
    expect(langs).toEqual(["ru", "en", "kk"]);
    expect(apply(start, { type: "lang", lang: "en" }).lang).toBe("en");
  });

  it("thumbs only show a toast", () => {
    const s = apply(start, { type: "quiz", answer: "no" });
    expect(s).toMatchObject({ view: "overview", index: 0, toast: { kind: "quizDown" } });
  });

  it("hides only the toast it was scheduled for", () => {
    const a = apply(start, { type: "next" });
    const b = apply(a, { type: "next" });
    expect(apply(b, { type: "hideToast", seq: a.toast!.seq }).toast).not.toBeNull();
    expect(apply(b, { type: "hideToast", seq: b.toast!.seq }).toast).toBeNull();
  });

  it("does nothing harmful with an empty collection", () => {
    const empty = initialKioskState(0, "ru", "overview");
    expect(apply(empty, { type: "next" }, { type: "open" }, { type: "story" })).toEqual(empty);
  });

  it("reset returns to a quiet overview for the next visitor", () => {
    const busy = apply(start, { type: "open", index: 2 }, { type: "story" }, { type: "lang", lang: "en" });
    const r = apply(busy, { type: "reset", lang: "kk", index: 1 });
    expect(r).toMatchObject({ view: "overview", story: false, index: 1, lang: "kk", toast: null });
    expect(apply(busy, { type: "reset" })).toMatchObject({ index: 2, lang: "en" });
    expect(apply(start, { type: "reset", index: 99 }).index).toBe(2);
    expect(apply(initialKioskState(0, "ru"), { type: "reset", index: 3 }).index).toBe(0);
  });

  it("clamps an out-of-range open index", () => {
    expect(apply(start, { type: "open", index: 99 }).index).toBe(2);
  });
});

describe("introParagraphs", () => {
  it("keeps whole paragraphs up to the limit", () => {
    const text = "Бірінші абзац.\n\nЕкінші абзац.\n\n" + "Ұзын. ".repeat(200);
    expect(introParagraphs(text, 100)).toEqual(["Бірінші абзац.", "Екінші абзац."]);
  });

  it("cuts a single long paragraph at a sentence end", () => {
    const text = "First sentence is here. Second sentence is longer than the rest of it. Third.";
    expect(introParagraphs(text, 40)).toEqual(["First sentence is here."]);
  });

  it("handles empty text", () => {
    expect(introParagraphs("")).toEqual([]);
  });
});

describe("attract screen and gallery focus", () => {
  const idle = initialKioskState(3, "kk");

  it("starts on the attract screen; any input wakes it into the gallery without skipping a card", () => {
    expect(idle.view).toBe("attract");
    for (const a of [{ type: "wake" }, { type: "next" }, { type: "prev" }, { type: "story" }] as KioskAction[]) {
      expect(apply(idle, a)).toMatchObject({ view: "overview", index: 0 });
    }
  });

  it("back does nothing on the attract screen; sleep returns to it from anywhere and closes the story", () => {
    expect(apply(idle, { type: "back" })).toBe(idle);
    const reading = apply(idle, { type: "wake" }, { type: "open", index: 2 }, { type: "story" });
    expect(reading).toMatchObject({ view: "exhibit", story: true });
    expect(apply(reading, { type: "sleep" })).toMatchObject({ view: "attract", story: false, toast: null, index: 2 });
  });

  it("goto focuses a card, wrapping out-of-range indexes, and keeps state when nothing changes", () => {
    const gallery = apply(idle, { type: "wake" });
    expect(apply(gallery, { type: "goto", index: 4 }).index).toBe(1);
    expect(apply(gallery, { type: "goto", index: -1 }).index).toBe(2);
    expect(apply(gallery, { type: "goto", index: 0 })).toBe(gallery);
    expect(apply(gallery, { type: "goto", index: 2 }).view).toBe("overview");
  });
});

describe("journey through time", () => {
  const exhibit = apply(initialKioskState(3, "ru"), { type: "wake" }, { type: "open", index: 1 }, { type: "story" });

  it("opens from an exhibit (closing the story) and toggles back", () => {
    const j = apply(exhibit, { type: "journey" });
    expect(j).toMatchObject({ view: "journey", index: 1, story: false });
    expect(apply(j, { type: "journey" }).view).toBe("exhibit");
  });

  it("back leaves the journey to its exhibit; next/prev and story belong to the journey scene", () => {
    const j = apply(exhibit, { type: "journey" });
    expect(apply(j, { type: "back" })).toMatchObject({ view: "exhibit", index: 1 });
    expect(apply(j, { type: "next" })).toBe(j);
    expect(apply(j, { type: "prev" })).toBe(j);
    expect(apply(j, { type: "story" })).toBe(j);
  });

  it("idles back to the attract screen and ignores the journey key there", () => {
    const j = apply(exhibit, { type: "journey" });
    expect(apply(j, { type: "sleep" }).view).toBe("attract");
    const idle = initialKioskState(3, "ru");
    expect(apply(idle, { type: "journey" })).toBe(idle);
  });

  it("J or T opens it from the keyboard", () => {
    expect(actionForKey("j")).toEqual({ type: "journey" });
    expect(actionForKey("T")).toEqual({ type: "journey" });
  });
});

describe("input mode (gestures ⇄ touch)", () => {
  const start = initialKioskState(3, "ru", "overview");

  it("toggles with a notice, and sets an explicit mode", () => {
    const touch = apply(start, { type: "input" });
    expect(touch).toMatchObject({ input: "touch", toast: { kind: "inputTouch" } });
    expect(apply(touch, { type: "input" })).toMatchObject({ input: "gestures", toast: { kind: "inputGestures" } });
    expect(apply(start, { type: "input", mode: "gestures" })).toBe(start);
  });

  it("resolves a pending mode silently (no notice on page load)", () => {
    const pending = initialKioskState(3, "ru", "attract", "pending");
    expect(apply(pending, { type: "input", mode: "touch", silent: true })).toMatchObject({ input: "touch", toast: null });
  });

  it("G toggles from the keyboard", () => {
    expect(actionForKey("g")).toEqual({ type: "input" });
  });
});

describe("initialFromLink (deep link from the visitor card)", () => {
  const ids = ["a", "b", "c"];
  const hasJourney = (id: string) => id === "b";

  it("opens the journey of a known exhibit that has one", () => {
    const s = initialFromLink(ids, "ru", { exhibit: "b", view: "journey" }, hasJourney);
    expect(s).toMatchObject({ view: "journey", index: 1, count: 3, lang: "ru", story: false });
  });

  it("opens the exhibit itself for view=exhibit or when there is no journey", () => {
    expect(initialFromLink(ids, "en", { exhibit: "c", view: "exhibit" }, hasJourney)).toMatchObject({ view: "exhibit", index: 2 });
    expect(initialFromLink(ids, "en", { exhibit: "c", view: "journey" }, hasJourney)).toMatchObject({ view: "exhibit", index: 2 });
    expect(initialFromLink(ids, "en", { exhibit: "a" }, hasJourney)).toMatchObject({ view: "exhibit", index: 0 });
  });

  it("falls back to the attract screen for a missing or unknown exhibit", () => {
    expect(initialFromLink(ids, "kk", {}, hasJourney)).toEqual(initialKioskState(3, "kk", "attract", "pending"));
    expect(initialFromLink(ids, "kk", { exhibit: "../x", view: "journey" }, hasJourney)).toEqual(initialKioskState(3, "kk", "attract", "pending"));
  });
});

describe("chat sheet and audio guide", () => {
  const exhibit = apply(initialKioskState(3, "ru", "overview"), { type: "open", index: 1 });

  it("chat and story share the right side: opening one closes the other", () => {
    const chat = apply(exhibit, { type: "story" }, { type: "chat" });
    expect(chat).toMatchObject({ chat: true, story: false });
    expect(apply(chat, { type: "story" })).toMatchObject({ chat: false, story: true });
  });

  it("back closes the chat first, also inside a journey", () => {
    const j = apply(exhibit, { type: "journey" }, { type: "chat" });
    expect(j).toMatchObject({ view: "journey", chat: true });
    expect(apply(j, { type: "back" })).toMatchObject({ view: "journey", chat: false });
  });

  it("the chat only opens on an exhibit or a journey and closes on navigation", () => {
    const overview = initialKioskState(3, "ru", "overview");
    expect(apply(overview, { type: "chat" })).toBe(overview);
    const chat = apply(exhibit, { type: "chat" });
    expect(apply(chat, { type: "next" }).chat).toBe(false);
    expect(apply(chat, { type: "sleep" }).chat).toBe(false);
    expect(apply(chat, { type: "chat", open: true })).toBe(chat);
  });

  it("the audio guide is on by default and toggles", () => {
    expect(exhibit.narration).toBe(true);
    expect(apply(exhibit, { type: "narration" }).narration).toBe(false);
    expect(apply(exhibit, { type: "narration", on: true })).toBe(exhibit);
  });

  it("Q opens the chat, A toggles the audio guide", () => {
    expect(actionForKey("q")).toEqual({ type: "chat" });
    expect(actionForKey("A")).toEqual({ type: "narration" });
  });
});
