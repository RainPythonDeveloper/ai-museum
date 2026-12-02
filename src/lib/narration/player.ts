// Pure logic of the kiosk narrator (src/components/kiosk/narration/useNarrator.ts): the step queue
// with its run token, what each step says and where its audio lives, which engine to use, and
// timing estimates. Client-safe, no DOM: the hook owns the <audio>, speechSynthesis and timers.
import { transcriptCues } from "@/lib/exhibits/read-aloud";
import type { Lang } from "@/lib/i18n/locales";
import { narrationUrl } from "@/lib/narration/url";
import type { ScriptStep, SegmentKind } from "@/lib/narration/script";
import { cueAtFraction, narrationCueCount, ttsUrl } from "@/lib/voice/narration";

/** Natural breath between two steps of the script. */
export const STEP_GAP_MS = 450;
/** Reading speed used when nothing speaks (no audio, no browser voice): captions still advance. */
export const READING_CHARS_PER_SEC = 14;
const MIN_READING_MS = 1600;

// --- Queue ---------------------------------------------------------------------------------------

/**
 * The script being played. `token` changes on every run, stop and step change, so callbacks of a
 * cancelled step (late audio events, timers, fetches) can tell they are stale and do nothing.
 */
export type Queue = { token: number; steps: readonly ScriptStep[]; index: number };

export const EMPTY_QUEUE: Queue = { token: 0, steps: [], index: -1 };

/** Replaces whatever was playing with `steps`, starting at the first one. */
export function runQueue(q: Queue, steps: readonly ScriptStep[]): Queue {
  return { token: q.token + 1, steps, index: steps.length ? 0 : -1 };
}

/** Moves to the next step, but only if `token` is still the live one (a stale callback changes nothing). */
export function advanceQueue(q: Queue, token: number): Queue {
  if (token !== q.token || q.index < 0) return q;
  const index = q.index + 1;
  return index < q.steps.length ? { token: q.token + 1, steps: q.steps, index } : { token: q.token + 1, steps: [], index: -1 };
}

export function stopQueue(q: Queue): Queue {
  return { token: q.token + 1, steps: [], index: -1 };
}

export function currentStep(q: Queue): ScriptStep | null {
  return q.index >= 0 ? (q.steps[q.index] ?? null) : null;
}

export function isLive(q: Queue, token: number): boolean {
  return q.index >= 0 && token === q.token;
}

// --- Steps ---------------------------------------------------------------------------------------

export function stepKind(step: ScriptStep): SegmentKind | "story" {
  return step.kind === "story" ? "story" : step.segment.kind;
}

/**
 * The lines a step speaks, one caption each. A segment is split into sentences; a story is the
 * exhibit's transcript cut exactly like the /api/tts narration (narrationText), so cue i of the
 * audio is cue i of transcriptCues(storyText) and the story sheet can highlight it.
 */
export function stepCues(step: ScriptStep, storyText: string | null): string[] {
  if (step.kind === "segment") return transcriptCues(step.segment.text).map((c) => c.text);
  if (!storyText) return [];
  const cues = transcriptCues(storyText);
  return cues.slice(0, narrationCueCount(cues)).map((c) => c.text);
}

/** Where the step's audio comes from: the segment route, or the exhibit's story narration. */
export function stepAudioUrl(step: ScriptStep, lang: Lang): string {
  return step.kind === "segment" ? narrationUrl(step.segment.id, step.segment.lang) : ttsUrl(step.exhibitId, lang);
}

/** Index of the line being heard at a fraction (0..1) of the step's audio (timing by character share). */
export function cueAt(cues: readonly string[], fraction: number): number {
  return cues.length ? cueAtFraction(cues, fraction).index : 0;
}

/** How long a caption stays up when nothing speaks it (≈ 14 characters per second). */
export function readingTimeMs(text: string, charsPerSec = READING_CHARS_PER_SEC): number {
  return Math.max(MIN_READING_MS, Math.round((text.trim().length / charsPerSec) * 1000));
}

/** Fraction of a step done: finished lines plus `within` (0..1) of the current one, by character share. */
export function stepProgress(cues: readonly string[], index: number, within = 0): number {
  const total = cues.reduce((n, c) => n + c.length, 0);
  if (total === 0 || index < 0) return 0;
  if (index >= cues.length) return 1;
  const done = cues.slice(0, index).reduce((n, c) => n + c.length, 0);
  return Math.min(1, (done + Math.min(1, Math.max(0, within)) * cues[index].length) / total);
}

// --- Engines -------------------------------------------------------------------------------------

export type Engine = "audio" | "speech" | "none";
/** What this session learned about the narration audio: "failed" after a 503 or a network error. */
export type AudioHealth = "unknown" | "ok" | "failed";

/** Engine for the next step: recorded audio unless it failed this session, then the browser voice, then timed captions. */
export function pickStepEngine(audio: AudioHealth, hasVoice: boolean): Engine {
  if (audio !== "failed") return "audio";
  return hasVoice ? "speech" : "none";
}

/**
 * How far an audio failure reaches. 503 (no ElevenLabs key, no credits) and network errors mean
 * no step will get audio, so the session switches engines; anything else (404 for one segment,
 * a slow generation) falls back for this step only.
 */
export function audioFailureScope(failure: number | "network" | "timeout" | "unconfigured"): "session" | "step" {
  return failure === "unconfigured" || failure === "network" ? "session" : "step";
}

/** Audio fetch timeout: a story may need a fresh ElevenLabs generation, a segment is short. */
export function audioTimeoutMs(step: ScriptStep): number {
  return step.kind === "story" ? 30_000 : 15_000;
}

// --- Autoplay unlock -----------------------------------------------------------------------------

/**
 * A tiny silent mono 8-bit WAV. Playing it inside a real tap unlocks the shared <audio> element
 * (iOS Safari), so later steps can start without another gesture.
 */
export function silentWavBytes(ms = 60, sampleRate = 8000): Uint8Array {
  const samples = Math.max(1, Math.round((ms / 1000) * sampleRate));
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44); // 8-bit PCM silence is the midpoint
  return bytes;
}
