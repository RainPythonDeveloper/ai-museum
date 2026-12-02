"use client";
import { useSyncExternalStore } from "react";
import {
  clampIndex,
  nextRate,
  overallProgress,
  parseRate,
  pickVoice,
  SPEECH_LANG,
  spokenUntil,
  transcriptCues,
  voiceAvailability,
  type Cue,
  type Rate,
} from "@/lib/exhibits/read-aloud";
import type { Lang } from "@/lib/i18n/locales";

/**
 * One read-aloud session per page, shared by the hero "Listen" button, the docked mini player
 * and the full-screen player. Engine: the browser's Web Speech API, one utterance per transcript
 * cue (sentence). feat/voice swaps in ElevenLabs audio behind the same API.
 *
 * Backward compatible: `load / toggle / stop`, `useReadAloud().status / progress` keep their
 * meaning. New: `cues`, `index`, `spoken`, `rate`, `voice` and `seek / prev / next / setRate`.
 */
export type ReadAloudState = {
  status: "idle" | "playing" | "paused" | "unsupported";
  /** Share of the whole text spoken, 0..1. */
  progress: number;
  /** The transcript: one cue per sentence, in reading order. */
  cues: readonly Cue[];
  /** Cue being read (or where playback resumes when paused). */
  index: number;
  /** Characters of the current cue already spoken; 0 when the engine gives no word positions. */
  spoken: number;
  /** True once the engine has reported word positions (then `spoken` drives the highlight). */
  wordTiming: boolean;
  rate: Rate;
  /** Whether a voice exists for the language ("none" is common for Kazakh). */
  voice: "ok" | "none" | "unknown";
};

const RATE_KEY = "museum.readAloud.rate";

let state: ReadAloudState = { status: "idle", progress: 0, cues: [], index: 0, spoken: 0, wordTiming: false, rate: 1, voice: "unknown" };
const listeners = new Set<() => void>();
let chunks: string[] = [];
let source: { text: string; lang: Lang } | null = null;
/** Bumped on every new utterance so late events of a cancelled one are ignored. */
let token = 0;
let rateLoaded = false;
let watchingVoices = false;

function set(next: Partial<ReadAloudState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function supported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function loadRate() {
  if (rateLoaded) return;
  rateLoaded = true;
  try {
    set({ rate: parseRate(window.localStorage.getItem(RATE_KEY)) });
  } catch {
    // storage blocked (private mode): keep 1×
  }
}

/** Re-checks the voice list; Chrome fills it asynchronously and fires `voiceschanged`. */
function checkVoice() {
  if (!supported() || !source) return;
  const voice = voiceAvailability(window.speechSynthesis.getVoices(), source.lang);
  if (voice === state.voice) return;
  if (voice === "none") {
    window.speechSynthesis.cancel();
    token++;
    set({ voice, status: "unsupported", spoken: 0 });
  } else {
    set({ voice, status: state.status === "unsupported" ? "idle" : state.status });
  }
}

function watchVoices() {
  if (watchingVoices || !supported()) return;
  watchingVoices = true;
  window.speechSynthesis.addEventListener?.("voiceschanged", checkVoice);
}

function speakFrom(i: number) {
  if (!source) return;
  const synth = window.speechSynthesis;
  const my = ++token;
  if (i >= chunks.length) {
    set({ status: "idle", index: 0, spoken: 0, progress: chunks.length ? 1 : 0 });
    return;
  }
  const text = chunks[i];
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LANG[source.lang];
  u.rate = state.rate;
  const voice = pickVoice(synth.getVoices(), source.lang);
  if (voice) u.voice = voice;
  u.onboundary = (e) => {
    if (my !== token || e.name === "sentence") return;
    const spoken = spokenUntil(text, e.charIndex, e.charLength);
    set({ spoken, wordTiming: true, progress: overallProgress(chunks, i, spoken / text.length) });
  };
  u.onend = () => {
    if (my === token && state.status === "playing") speakFrom(i + 1);
  };
  u.onerror = (e) => {
    if (my !== token) return;
    if (e.error !== "interrupted" && e.error !== "canceled") set({ status: "idle", spoken: 0 });
  };
  set({ status: "playing", index: i, spoken: 0, progress: overallProgress(chunks, i) });
  synth.speak(u);
}

/** Moves the playhead; keeps playing if playing, otherwise stays paused at the new cue. */
function seekTo(i: number) {
  if (!source || state.status === "unsupported" || chunks.length === 0) return;
  const index = clampIndex(i, chunks.length);
  if (state.status === "playing") {
    window.speechSynthesis.cancel();
    speakFrom(index);
  } else {
    token++;
    set({ status: "paused", index, spoken: 0, progress: overallProgress(chunks, index) });
  }
}

export const readAloud = {
  load(text: string, lang: Lang) {
    if (source?.text === text && source.lang === lang) return;
    if (supported()) window.speechSynthesis.cancel();
    token++;
    source = { text, lang };
    const cues = transcriptCues(text);
    chunks = cues.map((c) => c.text);
    if (!supported()) return set({ status: "unsupported", cues, index: 0, spoken: 0, progress: 0, voice: "none" });
    loadRate();
    watchVoices();
    const voice = voiceAvailability(window.speechSynthesis.getVoices(), lang);
    set({ status: voice === "none" ? "unsupported" : "idle", cues, index: 0, spoken: 0, progress: 0, voice });
  },
  toggle() {
    if (!supported() || !source) return set({ status: "unsupported" });
    checkVoice();
    if (state.status === "unsupported") return;
    const synth = window.speechSynthesis;
    if (state.status === "playing") {
      synth.cancel(); // pause() is unreliable on Android Chrome; resume restarts the current cue
      token++;
      set({ status: "paused", spoken: 0, progress: overallProgress(chunks, state.index) });
    } else {
      synth.cancel();
      speakFrom(state.status === "paused" ? state.index : 0);
    }
  },
  stop() {
    if (supported()) window.speechSynthesis.cancel();
    token++;
    set({ status: state.status === "unsupported" ? "unsupported" : "idle", index: 0, spoken: 0, progress: 0 });
  },
  seek(i: number) {
    seekTo(i);
  },
  prev() {
    seekTo(state.index - 1);
  },
  next() {
    if (state.index >= chunks.length - 1 && state.status === "playing") {
      window.speechSynthesis.cancel();
      speakFrom(chunks.length);
    } else seekTo(state.index + 1);
  },
  setRate(rate: Rate) {
    const r = parseRate(rate);
    try {
      window.localStorage.setItem(RATE_KEY, String(r));
    } catch {
      // storage blocked: the rate still applies to this page
    }
    set({ rate: r });
    if (state.status === "playing") {
      window.speechSynthesis.cancel();
      speakFrom(state.index); // a running utterance cannot change speed
    }
  },
  cycleRate() {
    readAloud.setRate(nextRate(state.rate));
  },
};

export function useReadAloud(): ReadAloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
