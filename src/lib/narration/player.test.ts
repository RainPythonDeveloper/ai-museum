import { describe, expect, it } from "vitest";
import { transcriptCues } from "@/lib/exhibits/read-aloud";
import type { NarrationSegment, ScriptStep } from "@/lib/narration/script";
import {
  advanceQueue,
  audioFailureScope,
  audioTimeoutMs,
  cueAt,
  currentStep,
  EMPTY_QUEUE,
  isLive,
  pickStepEngine,
  readingTimeMs,
  runQueue,
  silentWavBytes,
  stepAudioUrl,
  stepCues,
  stepKind,
  stepProgress,
  stopQueue,
} from "@/lib/narration/player";
import { NARRATION_MAX_CHARS } from "@/lib/voice/narration";

const segment = (over: Partial<NarrationSegment> = {}): NarrationSegment => ({
  id: "intro:yasawi-mausoleum:j",
  kind: "intro",
  exhibitId: "yasawi-mausoleum",
  lang: "kk",
  text: "Қожа Ахмет Ясауи кесенесі, XIV ғ. Әңгімені тыңдау үшін «Тарихы» батырмасын ашыңыз.",
  ...over,
});
const seg = (over: Partial<NarrationSegment> = {}): ScriptStep => ({ kind: "segment", segment: segment(over) });
const story: ScriptStep = { kind: "story", exhibitId: "yasawi-mausoleum" };

describe("queue", () => {
  it("run starts at the first step with a new token", () => {
    const q = runQueue(EMPTY_QUEUE, [story, seg()]);
    expect(q.index).toBe(0);
    expect(q.token).toBe(1);
    expect(currentStep(q)).toBe(story);
    expect(isLive(q, 1)).toBe(true);
  });

  it("an empty script plays nothing", () => {
    const q = runQueue(EMPTY_QUEUE, []);
    expect(currentStep(q)).toBeNull();
    expect(isLive(q, q.token)).toBe(false);
  });

  it("advances step by step and empties after the last", () => {
    let q = runQueue(EMPTY_QUEUE, [story, seg()]);
    q = advanceQueue(q, q.token);
    expect(q.index).toBe(1);
    expect(stepKind(currentStep(q)!)).toBe("intro");
    q = advanceQueue(q, q.token);
    expect(currentStep(q)).toBeNull();
    expect(q.steps).toHaveLength(0);
  });

  it("ignores a stale token: a late callback of a replaced run changes nothing", () => {
    const first = runQueue(EMPTY_QUEUE, [story, seg()]);
    const second = runQueue(first, [seg({ id: "era:x:1", kind: "era" })]);
    expect(advanceQueue(second, first.token)).toBe(second);
    expect(isLive(second, first.token)).toBe(false);
  });

  it("every step change invalidates the previous step's token", () => {
    const q = runQueue(EMPTY_QUEUE, [story, seg()]);
    const next = advanceQueue(q, q.token);
    expect(next.token).not.toBe(q.token);
    expect(advanceQueue(next, q.token)).toBe(next);
  });

  it("stop clears the queue and bumps the token", () => {
    const q = runQueue(EMPTY_QUEUE, [story]);
    const s = stopQueue(q);
    expect(currentStep(s)).toBeNull();
    expect(s.token).toBe(q.token + 1);
    expect(isLive(s, s.token)).toBe(false);
  });
});

describe("steps", () => {
  it("splits a segment into sentences, keeping the Kazakh century abbreviation", () => {
    expect(stepCues(seg(), null)).toEqual([
      "Қожа Ахмет Ясауи кесенесі, XIV ғ. Әңгімені тыңдау үшін «Тарихы» батырмасын ашыңыз.",
    ]);
    expect(stepCues(seg({ text: "One. Two words. Three!" }), null)).toEqual(["One.", "Two words.", "Three!"]);
  });

  it("a story without text has nothing to say", () => {
    expect(stepCues(story, null)).toEqual([]);
    expect(stepCues(story, "")).toEqual([]);
  });

  it("a story is capped like the /api/tts narration, cue for cue with the transcript", () => {
    const sentence = "Мавзолей построен по приказу Тимура в конце четырнадцатого века.";
    const text = Array.from({ length: 60 }, () => sentence).join(" ");
    const cues = stepCues(story, text);
    expect(cues.join(" ").length).toBeLessThanOrEqual(NARRATION_MAX_CHARS);
    expect(cues.length).toBeGreaterThan(0);
    expect(cues.length).toBeLessThan(60);
    expect(cues).toEqual(transcriptCues(text).slice(0, cues.length).map((c) => c.text));
  });

  it("audio urls: segment route with the segment's language, story via /api/tts", () => {
    expect(stepAudioUrl(seg(), "ru")).toBe("/api/kiosk/narration?id=intro%3Ayasawi-mausoleum%3Aj&lang=kk");
    expect(stepAudioUrl(story, "en")).toBe("/api/tts?exhibit=yasawi-mausoleum&lang=en");
  });

  it("kind of each step", () => {
    expect(stepKind(story)).toBe("story");
    expect(stepKind(seg({ kind: "scene" }))).toBe("scene");
  });

  it("story timeout is longer than a segment's", () => {
    expect(audioTimeoutMs(story)).toBeGreaterThan(audioTimeoutMs(seg()));
  });
});

describe("timing", () => {
  it("cue at a fraction of the audio, by character share", () => {
    const cues = ["aaaa", "bbbb", "cc"];
    expect(cueAt(cues, 0)).toBe(0);
    expect(cueAt(cues, 0.45)).toBe(1);
    expect(cueAt(cues, 0.9)).toBe(2);
    expect(cueAt(cues, 1)).toBe(2);
    expect(cueAt(cues, Number.NaN)).toBe(0);
    expect(cueAt([], 0.5)).toBe(0);
  });

  it("reading time ≈ 14 characters per second, never a flash", () => {
    expect(readingTimeMs("x".repeat(140))).toBe(10_000);
    expect(readingTimeMs("Hi.")).toBe(1600);
    expect(readingTimeMs("   ")).toBe(1600);
  });

  it("step progress counts finished lines and the part of the current one", () => {
    const cues = ["aaaa", "bbbb"];
    expect(stepProgress(cues, 0)).toBe(0);
    expect(stepProgress(cues, 1)).toBe(0.5);
    expect(stepProgress(cues, 1, 0.5)).toBe(0.75);
    expect(stepProgress(cues, 1, 7)).toBe(1);
    expect(stepProgress(cues, 2)).toBe(1);
    expect(stepProgress([], 0)).toBe(0);
  });
});

describe("engines", () => {
  it("audio first; after a session failure the browser voice, then timed captions", () => {
    expect(pickStepEngine("unknown", false)).toBe("audio");
    expect(pickStepEngine("ok", false)).toBe("audio");
    expect(pickStepEngine("failed", true)).toBe("speech");
    expect(pickStepEngine("failed", false)).toBe("none");
  });

  it("no key or offline switch the session; a busy generation (503), a missing segment or a slow one only the step", () => {
    expect(audioFailureScope("unconfigured")).toBe("session");
    expect(audioFailureScope(503)).toBe("step");
    expect(audioFailureScope("network")).toBe("session");
    expect(audioFailureScope(404)).toBe("step");
    expect(audioFailureScope(500)).toBe("step");
    expect(audioFailureScope("timeout")).toBe("step");
  });

  it("the unlock clip is a valid silent WAV", () => {
    const bytes = silentWavBytes(60, 8000);
    const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
    expect(ascii(0, 4)).toBe("RIFF");
    expect(ascii(8, 12)).toBe("WAVE");
    expect(ascii(36, 40)).toBe("data");
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(40, true)).toBe(480);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(bytes.slice(44).every((b) => b === 128)).toBe(true);
  });
});
