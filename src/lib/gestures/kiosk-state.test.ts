import { describe, expect, it } from "vitest";
import {
  actionForGesture,
  actionForKey,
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
    expect(actionForGesture({ type: "hold", gesture: "Open_Palm" })).toEqual({ type: "story" });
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
  const start = initialKioskState(3, "kk");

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
    const empty = initialKioskState(0, "ru");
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
