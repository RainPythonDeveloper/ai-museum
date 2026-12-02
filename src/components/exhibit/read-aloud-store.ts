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
import { cueAtFraction, cueStartFraction, exhibitIdFromPath, narrationCueCount, pickEngine, ttsUrl } from "@/lib/voice/narration";

/**
 * One read-aloud session per page, shared by the hero "Listen" button, the docked mini player
 * and the full-screen player. Engine: the browser's Web Speech API, one utterance per transcript
 * cue (sentence). feat/voice: ElevenLabs audio from /api/tts is tried first (an <audio> element,
 * cue timing approximated by each sentence's share of the characters); when the server cannot
 * serve it (no key, no credits, error) the Web Speech path below runs unchanged.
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

// ---- ElevenLabs audio engine ----
/** "unknown" until the /api/tts check answers; "failed" switches the card to the browser voice. */
let audioState: "unknown" | "available" | "failed" = "failed";
let audioUrl: string | null = null;
let audio: HTMLAudioElement | null = null;
/** Full transcript; in audio mode `chunks` is its prefix that the narration covers. */
let fullCues: Cue[] = [];
let narratedCount = 0;
/** Fraction to seek to once the audio's duration is known. */
let pendingFraction: number | null = null;
let loadId = 0;
let frame = 0;

const audioMode = () => pickEngine(audioState) === "audio" && audioUrl !== null;

function narratedCues() {
  const cues = fullCues.slice(0, narratedCount);
  chunks = cues.map((c) => c.text);
  return cues;
}

function teardownAudio() {
  cancelAnimationFrame(frame);
  if (!audio) return;
  const el = audio;
  audio = null;
  el.pause();
  el.removeAttribute("src");
  el.load();
}

function trackAudio() {
  const el = audio;
  if (!el || !audioMode()) return;
  const d = el.duration;
  if (Number.isFinite(d) && d > 0 && state.status === "playing") {
    const f = Math.min(1, el.currentTime / d);
    const { index, spoken } = cueAtFraction(chunks, f);
    if (index !== state.index || spoken !== state.spoken || Math.abs(f - state.progress) > 0.002) {
      set({ index, spoken, wordTiming: true, progress: f });
    }
  }
  cancelAnimationFrame(frame);
  if (state.status === "playing") frame = requestAnimationFrame(trackAudio);
}

function applyFraction(f: number) {
  const el = audio;
  if (el && el.readyState >= 1 && Number.isFinite(el.duration) && el.duration > 0) {
    el.currentTime = f * el.duration;
    pendingFraction = null;
  } else pendingFraction = f;
}

/** The server could not give audio: switch this card to the browser voice. */
function audioFailed(my: number, resume: boolean) {
  if (my !== loadId || audioState === "failed") return;
  audioState = "failed";
  const at = state.index;
  const wasPlaying = state.status === "playing";
  teardownAudio();
  chunks = fullCues.map((c) => c.text);
  const voice = supported() ? voiceAvailability(window.speechSynthesis.getVoices(), source?.lang ?? "en") : "none";
  if (!supported() || voice === "none") {
    set({ cues: fullCues, voice, status: "unsupported", index: 0, spoken: 0, wordTiming: false, progress: 0 });
    return;
  }
  set({ cues: fullCues, voice, wordTiming: false, spoken: 0 });
  if (resume && wasPlaying) speakFrom(clampIndex(at, chunks.length));
}

/** Creates the <audio> element synchronously (iOS Safari needs play() inside the tap). */
function ensureAudio(): HTMLAudioElement {
  if (audio) return audio;
  const my = loadId;
  const el = new Audio();
  el.preload = "auto";
  el.addEventListener("loadedmetadata", () => {
    if (my !== loadId || audio !== el) return;
    if (pendingFraction !== null) applyFraction(pendingFraction);
  });
  el.addEventListener("playing", () => {
    if (my !== loadId || audio !== el) return;
    if (audioState === "unknown") audioState = "available";
    trackAudio();
  });
  el.addEventListener("pause", () => {
    // paused by the system (call, other tab, headphones out)
    if (my === loadId && audio === el && !el.ended && state.status === "playing") set({ status: "paused" });
  });
  el.addEventListener("ended", () => {
    if (my !== loadId || audio !== el) return;
    cancelAnimationFrame(frame);
    set({ status: "idle", index: 0, spoken: 0, progress: 1 });
  });
  el.addEventListener("error", () => {
    if (audio === el) audioFailed(my, true);
  });
  el.src = audioUrl!;
  audio = el;
  return el;
}

function playAudio(fromFraction: number | null) {
  const el = ensureAudio();
  const my = loadId;
  if (fromFraction !== null) applyFraction(fromFraction);
  el.playbackRate = state.rate;
  set({ status: "playing" });
  const p = el.play();
  p?.catch((e: unknown) => {
    if (my !== loadId || audio !== el) return;
    if (e instanceof DOMException && e.name === "AbortError") return; // paused before it started
    if (e instanceof DOMException && e.name === "NotAllowedError") return set({ status: "paused" });
    audioFailed(my, true);
  });
}

/** Asks the server (free, no credits) whether narration audio exists for this card. */
function probeAudio(my: number) {
  if (!audioUrl || typeof fetch === "undefined") return;
  fetch(`${audioUrl}&check=1`)
    .then((r) => r.ok)
    .catch(() => false)
    .then((ok) => {
      if (my !== loadId || audioState !== "unknown") return;
      if (!ok) return audioFailed(my, false);
      audioState = "available";
      set({ voice: "ok" });
    });
}

function exhibitFromLocation(): string | null {
  return typeof window === "undefined" ? null : exhibitIdFromPath(window.location.pathname);
}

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
  if (!supported() || !source || audioMode()) return;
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
  if (audioMode()) {
    const f = cueStartFraction(chunks, index);
    applyFraction(f);
    set({ index, spoken: 0, progress: f, status: state.status === "playing" ? "playing" : "paused" });
    return;
  }
  if (state.status === "playing") {
    window.speechSynthesis.cancel();
    speakFrom(index);
  } else {
    token++;
    set({ status: "paused", index, spoken: 0, progress: overallProgress(chunks, index) });
  }
}

export const readAloud = {
  /** `exhibitId` enables ElevenLabs audio; by default it is read from a /e/<id> URL. */
  load(text: string, lang: Lang, exhibitId: string | null = exhibitFromLocation()) {
    if (source?.text === text && source.lang === lang) return;
    if (supported()) window.speechSynthesis.cancel();
    token++;
    const my = ++loadId;
    teardownAudio();
    pendingFraction = null;
    source = { text, lang };
    const cues = transcriptCues(text);
    fullCues = cues;
    narratedCount = narrationCueCount(cues);
    chunks = cues.map((c) => c.text);
    audioUrl = exhibitId ? ttsUrl(exhibitId, lang) : null;
    audioState = audioUrl ? "unknown" : "failed";
    if (audioMode()) {
      // The karaoke transcript shows exactly what the narration reads (capped to save credits).
      if (typeof window !== "undefined") loadRate();
      set({ status: "idle", cues: narratedCues(), index: 0, spoken: 0, wordTiming: false, progress: 0, voice: "unknown" });
      watchVoices();
      probeAudio(my);
      return;
    }
    if (!supported()) return set({ status: "unsupported", cues, index: 0, spoken: 0, progress: 0, voice: "none" });
    loadRate();
    watchVoices();
    const voice = voiceAvailability(window.speechSynthesis.getVoices(), lang);
    set({ status: voice === "none" ? "unsupported" : "idle", cues, index: 0, spoken: 0, progress: 0, voice });
  },
  toggle() {
    if (source && audioMode()) {
      if (state.status === "playing") {
        audio?.pause();
        cancelAnimationFrame(frame);
        return set({ status: "paused" });
      }
      // Resume where the audio stopped; from idle start over; a seek while paused set the spot.
      const from = state.status === "paused" ? (audio ? null : cueStartFraction(chunks, state.index)) : 0;
      return playAudio(from);
    }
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
    if (audio) {
      audio.pause();
      cancelAnimationFrame(frame);
      applyFraction(0);
    }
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
    if (audioMode() && state.index >= chunks.length - 1 && state.status === "playing") {
      audio?.pause();
      cancelAnimationFrame(frame);
      applyFraction(0);
      set({ status: "idle", index: 0, spoken: 0, progress: 1 });
    } else if (state.index >= chunks.length - 1 && state.status === "playing") {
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
    if (audioMode()) {
      if (audio) audio.playbackRate = r; // audio changes speed without restarting
      return;
    }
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
