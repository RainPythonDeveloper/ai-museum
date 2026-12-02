"use client";
// The kiosk audio guide player: plays a narration SCRIPT step by step (src/lib/narration/script.ts).
// Engines, per step: recorded audio (segment route or /api/tts story), else the browser voice, else
// timed captions, so the script always flows with subtitles. One run token guards every async
// callback: a new run, a skip or a stop silences the old step before anything else starts.
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useMotionValue, type MotionValue } from "motion/react";
import { pickVoice, SPEECH_LANG } from "@/lib/exhibits/read-aloud";
import type { Lang } from "@/lib/i18n/locales";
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
  STEP_GAP_MS,
  stepAudioUrl,
  stepCues,
  stepKind,
  stepProgress,
  stopQueue,
  type AudioHealth,
  type Engine,
  type Queue,
} from "@/lib/narration/player";
import type { ScriptStep, SegmentKind } from "@/lib/narration/script";

export type NarratorState = {
  /** A script is running (also while its audio loads or between two steps). */
  playing: boolean;
  paused: boolean;
  /** The line being said right now: the current sentence of a segment or the current cue of a story. */
  caption: string | null;
  kind: SegmentKind | "story" | null;
  /** Index into transcriptCues(storyText) being spoken during a story step, else null. */
  storyCue: number | null;
  /** The browser blocked sound until a real tap: show "Tap to turn on sound" and call unlock() on click. */
  needsTap: boolean;
  engine: Engine;
};

export type NarratorOptions = {
  lang: Lang;
  enabled: boolean;
  /** The exhibit's description in `lang` (the text /api/tts narrates), or null when there is none. */
  storyText: (exhibitId: string) => string | null;
};

export type Narrator = {
  run(steps: ScriptStep[]): void;
  stop(): void;
  pause(): void;
  resume(): void;
  skip(): void;
  /** Call from a real click: unlocks audio and continues a step the browser blocked. */
  unlock(): void;
  state: NarratorState;
  /** 0..1 within the current step; updated per frame without React renders. */
  progress: MotionValue<number>;
};

// --- Session-wide: which engine works, the shared <audio>, fetched clips -------------------------

let audioHealth: AudioHealth = "unknown";
/**
 * Robotic browser voices (speechSynthesis) sound far below the ElevenLabs narrator and have no Kazakh
 * at all. Without ElevenLabs audio the guide therefore runs silently on timed subtitles; flip this to
 * read with the browser voice instead.
 */
const BROWSER_VOICE_FALLBACK = false;

/** Set once speechSynthesis fails with a real error: later steps go straight to timed captions. */
let speechBroken = false;
let sharedAudio: HTMLAudioElement | null = null;
let audioPrimed = false;
let silentUri: string | null = null;

type Fetched = { ok: true; blob: Blob } | { ok: false; failure: number | "network" | "timeout" | "unconfigured" };
const MAX_CACHED_CLIPS = 12;
const clips = new Map<string, Promise<Fetched>>();

/** Fetches a clip once per session (prefetch and replay share it); failures are not kept. */
function fetchClip(url: string, timeoutMs: number): Promise<Fetched> {
  const hit = clips.get(url);
  if (hit) return hit;
  const p: Promise<Fetched> = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.status === 503) {
        // Only a missing key means "no ElevenLabs on this server"; a 503 for a busy or failed
        // generation (e.g. ElevenLabs' concurrency limit) is worth retrying on the next step.
        const body: unknown = await res.json().catch(() => null);
        const missing = Boolean((body as { error?: { missingEnv?: unknown } } | null)?.error?.missingEnv);
        return { ok: false, failure: missing ? "unconfigured" : 503 };
      }
      if (!res.ok) return { ok: false, failure: res.status };
      return { ok: true, blob: await res.blob() };
    } catch (e) {
      return { ok: false, failure: e instanceof DOMException && e.name === "TimeoutError" ? "timeout" : "network" };
    }
  })();
  clips.set(url, p);
  void p.then((r) => {
    if (!r.ok && clips.get(url) === p) clips.delete(url);
  });
  while (clips.size > MAX_CACHED_CLIPS) clips.delete(clips.keys().next().value as string);
  return p;
}

function audioElement(): HTMLAudioElement {
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = "auto";
  }
  return sharedAudio;
}

function silentClip(): string {
  if (!silentUri) silentUri = `data:audio/wav;base64,${btoa(String.fromCharCode(...silentWavBytes()))}`;
  return silentUri;
}

const speechSupported = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** The voice list; Chrome fills it asynchronously, so wait briefly the first time. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      synth.removeEventListener("voiceschanged", done);
      resolve(synth.getVoices());
    };
    const timer = setTimeout(done, 1000);
    synth.addEventListener("voiceschanged", done);
  });
}

// --- Controller ----------------------------------------------------------------------------------

/** What is going on inside the current step (loading, audio, speech, timer, gap). */
type Phase = { pause(): void; resume(): void; dispose(): void };

const idle = (engine: Engine): NarratorState => ({
  playing: false,
  paused: false,
  caption: null,
  kind: null,
  storyCue: null,
  needsTap: false,
  engine,
});

class NarratorController {
  state: NarratorState = idle(pickStepEngine(audioHealth, BROWSER_VOICE_FALLBACK && !speechBroken));
  private queue: Queue = EMPTY_QUEUE;
  private paused = false;
  private phase: Phase | null = null;
  /** Continues a step the browser blocked (autoplay policy); run by unlock() inside a real click. */
  private tapResume: (() => void) | null = null;
  private usingAudio = false;
  private raf = 0;
  /** Language of the running script (its segments carry it; a story uses the options' language). */
  private lang: Lang;
  private options: NarratorOptions;

  constructor(
    options: NarratorOptions,
    private readonly progress: MotionValue<number>,
    private readonly publish: (s: NarratorState) => void,
  ) {
    this.options = options;
    this.lang = options.lang;
  }

  run = (steps: ScriptStep[]) => {
    if (!this.options.enabled) return;
    // Segments know their language, so a script run from an event handler in the same tick as a
    // language switch is not mistaken for a stale one when the new options arrive.
    this.lang = steps.find((s) => s.kind === "segment")?.segment.lang ?? this.options.lang;
    this.clearStep();
    this.paused = false;
    this.queue = runQueue(this.queue, steps);
    this.startStep();
  };

  stop = () => {
    this.clearStep();
    this.queue = stopQueue(this.queue);
    this.paused = false;
    this.progress.set(0);
    this.emit(idle(this.state.engine));
  };

  pause = () => {
    if (!this.state.playing || this.paused) return;
    this.paused = true;
    this.phase?.pause();
    this.emit({ paused: true });
  };

  resume = () => {
    if (!this.state.playing || !this.paused) return;
    this.paused = false;
    this.emit({ paused: false });
    this.phase?.resume();
  };

  skip = () => {
    if (!currentStep(this.queue)) return;
    this.paused = false;
    this.advance(this.queue.token);
  };

  unlock = () => {
    this.prime();
    const resume = this.tapResume;
    this.tapResume = null;
    if (!resume) return;
    this.paused = false;
    this.emit({ needsTap: false, paused: false });
    resume();
  };

  /** Latest options from the hook: turning the guide off or switching language silences it. */
  sync(o: NarratorOptions) {
    this.options = o;
    if (this.state.playing && (o.lang !== this.lang || !o.enabled)) this.stop();
  }

  /** A real pointerdown/keydown anywhere: unlock audio once, and continue a blocked step. */
  onUserGesture() {
    if (this.tapResume) this.unlock();
    else this.prime();
  }

  // --- Steps ---

  private live(token: number) {
    return isLive(this.queue, token);
  }

  private startStep() {
    const step = currentStep(this.queue);
    if (!step) {
      this.progress.set(0);
      this.emit(idle(this.state.engine));
      return;
    }
    const token = this.queue.token;
    const lang = step.kind === "segment" ? step.segment.lang : this.lang;
    const cues = stepCues(step, step.kind === "story" ? this.options.storyText(step.exhibitId) : null);
    if (!cues.length) return this.advance(token); // nothing to say (an exhibit without a description)
    this.progress.set(0);
    this.emit({ playing: true, paused: this.paused, kind: stepKind(step), caption: null, storyCue: null, needsTap: false });
    if (audioHealth === "failed") void this.playFallback(token, step, cues, lang, 0);
    else void this.playAudio(token, step, cues, lang);
    this.prefetchNext();
  }

  private prefetchNext() {
    if (audioHealth === "failed") return;
    const next = this.queue.steps[this.queue.index + 1];
    if (next?.kind === "segment") void fetchClip(stepAudioUrl(next, this.lang), audioTimeoutMs(next));
  }

  /** The step finished: a short breath, then the next one. */
  private afterStep(token: number) {
    if (!this.live(token)) return;
    this.clearStep();
    this.progress.set(1);
    this.emit({ caption: null, needsTap: false });
    let timer = setTimeout(() => this.advance(token), STEP_GAP_MS);
    this.phase = {
      pause: () => clearTimeout(timer),
      resume: () => {
        timer = setTimeout(() => this.advance(token), STEP_GAP_MS);
      },
      dispose: () => clearTimeout(timer),
    };
    if (this.paused) clearTimeout(timer);
  }

  private advance(token: number) {
    if (!this.live(token)) return;
    this.clearStep();
    this.queue = advanceQueue(this.queue, token);
    this.startStep();
  }

  private clearStep() {
    this.phase?.dispose();
    this.phase = null;
    this.tapResume = null;
    cancelAnimationFrame(this.raf);
  }

  // --- Engines ---

  private async playAudio(token: number, step: ScriptStep, cues: string[], lang: Lang) {
    this.phase = { pause() {}, resume() {}, dispose() {} }; // loading: playBlob checks `paused` when it arrives
    const got = await fetchClip(stepAudioUrl(step, lang), audioTimeoutMs(step));
    if (!this.live(token)) return;
    if (!got.ok) {
      if (audioFailureScope(got.failure) === "session") audioHealth = "failed";
      return this.playFallback(token, step, cues, lang, 0);
    }
    audioHealth = "ok";
    this.playBlob(token, step, cues, lang, got.blob);
  }

  private playBlob(token: number, step: ScriptStep, cues: string[], lang: Lang, blob: Blob) {
    const el = audioElement();
    const src = URL.createObjectURL(blob);
    let index = -1;
    const tick = () => {
      if (!this.live(token)) return;
      const d = el.duration;
      if (Number.isFinite(d) && d > 0) {
        const f = Math.min(1, el.currentTime / d);
        this.progress.set(f);
        const i = cueAt(cues, f);
        if (i !== index) {
          index = i;
          this.emit({ caption: cues[i], storyCue: step.kind === "story" ? i : null });
        }
      }
      if (!el.paused) this.raf = requestAnimationFrame(tick);
    };
    const start = () => {
      el.play()
        .then(() => {
          if (this.live(token)) this.emit({ engine: "audio", needsTap: false });
        })
        .catch((e: unknown) => {
          if (!this.live(token) || !(e instanceof DOMException) || e.name === "AbortError") return;
          if (e.name === "NotAllowedError") {
            this.tapResume = start;
            return this.emit({ needsTap: true });
          }
          this.clearStep();
          void this.playFallback(token, step, cues, lang, Math.max(0, index)); // not playable audio
        });
    };
    this.usingAudio = true;
    el.onplaying = () => {
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(tick);
    };
    el.onended = () => this.afterStep(token);
    // Late events of the previous source (queued by its load/unload) must not touch this step.
    el.onerror = () => {
      if (!this.live(token) || el.src !== src) return;
      this.clearStep();
      void this.playFallback(token, step, cues, lang, Math.max(0, index));
    };
    // Paused by the system (headphones out, another tab took audio focus): reflect it in the pill.
    el.onpause = () => {
      if (this.live(token) && el.src === src && el.paused && !this.paused && !el.ended && !this.tapResume) {
        this.paused = true;
        this.emit({ paused: true });
      }
    };
    el.src = src;
    this.phase = {
      pause: () => {
        el.pause();
        cancelAnimationFrame(this.raf);
      },
      resume: start,
      dispose: () => {
        el.onplaying = el.onended = el.onerror = el.onpause = null;
        el.pause();
        el.removeAttribute("src");
        el.load();
        URL.revokeObjectURL(src);
        this.usingAudio = false;
      },
    };
    this.emit({ engine: "audio" });
    if (!this.paused) start();
  }

  private async playFallback(token: number, step: ScriptStep, cues: string[], lang: Lang, from: number) {
    this.phase = { pause() {}, resume() {}, dispose() {} };
    const voices = speechBroken || !BROWSER_VOICE_FALLBACK ? [] : await loadVoices();
    if (!this.live(token)) return;
    const voice = pickVoice(voices, lang);
    if (voice && speechSupported()) this.speak(token, step, cues, lang, from, voice);
    else this.timed(token, step, cues, from);
  }

  private speak(token: number, step: ScriptStep, cues: string[], lang: Lang, from: number, voice: SpeechSynthesisVoice) {
    const synth = window.speechSynthesis;
    let i = from;
    let utterance = 0; // bumped to silence callbacks of a cancelled utterance
    let startedAt = performance.now();
    const tick = () => {
      if (!this.live(token)) return;
      const within = Math.min(0.95, (performance.now() - startedAt) / readingTimeMs(cues[i]));
      this.progress.set(stepProgress(cues, i, within));
      this.raf = requestAnimationFrame(tick);
    };
    const say = () => {
      const my = ++utterance;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(cues[i]);
      u.lang = SPEECH_LANG[lang];
      u.voice = voice;
      u.onstart = () => {
        if (my !== utterance || !this.live(token)) return;
        startedAt = performance.now();
        this.emit({ engine: "speech", needsTap: false });
        cancelAnimationFrame(this.raf);
        this.raf = requestAnimationFrame(tick);
      };
      u.onend = () => {
        if (my !== utterance || !this.live(token)) return;
        i++;
        if (i >= cues.length) this.afterStep(token);
        else say();
      };
      u.onerror = (e) => {
        if (my !== utterance || !this.live(token)) return;
        if (e.error === "interrupted" || e.error === "canceled") return;
        if (e.error === "not-allowed") {
          this.tapResume = say;
          return this.emit({ needsTap: true });
        }
        speechBroken = true;
        this.clearStep();
        this.timed(token, step, cues, i);
      };
      this.emit({ caption: cues[i], storyCue: step.kind === "story" ? i : null, engine: "speech" });
      this.progress.set(stepProgress(cues, i));
      synth.speak(u);
    };
    const silence = () => {
      utterance++;
      synth.cancel();
      cancelAnimationFrame(this.raf);
    };
    this.phase = { pause: silence, resume: say, dispose: silence }; // resume restarts the current line
    if (!this.paused) say();
  }

  /** No voice at all: captions advance at reading speed so the script still flows. */
  private timed(token: number, step: ScriptStep, cues: string[], from: number) {
    let i = from;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let total = 0;
    let remaining = 0;
    let armedAt = 0;
    let shown = false;
    const tick = () => {
      if (!this.live(token) || total === 0) return;
      const within = (total - remaining + (performance.now() - armedAt)) / total;
      this.progress.set(stepProgress(cues, i, within));
      this.raf = requestAnimationFrame(tick);
    };
    const arm = () => {
      armedAt = performance.now();
      timer = setTimeout(() => {
        if (!this.live(token)) return;
        i++;
        if (i >= cues.length) this.afterStep(token);
        else show();
      }, remaining);
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(tick);
    };
    const show = () => {
      shown = true;
      total = remaining = readingTimeMs(cues[i]);
      this.emit({ caption: cues[i], storyCue: step.kind === "story" ? i : null, engine: "none", needsTap: false });
      arm();
    };
    this.phase = {
      pause: () => {
        clearTimeout(timer);
        cancelAnimationFrame(this.raf);
        remaining = Math.max(0, remaining - (performance.now() - armedAt));
      },
      resume: () => (shown ? arm() : show()),
      dispose: () => {
        clearTimeout(timer);
        cancelAnimationFrame(this.raf);
      },
    };
    if (!this.paused) show();
  }

  /** Plays a silent clip on the shared element inside a real gesture (iOS needs this once). */
  private prime() {
    if (audioPrimed || this.usingAudio || typeof window === "undefined") return;
    const el = audioElement();
    el.src = silentClip();
    el.play()
      .then(() => {
        audioPrimed = true;
      })
      .catch(() => {});
  }

  private emit(next: Partial<NarratorState>) {
    const merged = { ...this.state, ...next };
    const keys = Object.keys(merged) as (keyof NarratorState)[];
    if (keys.every((k) => merged[k] === this.state[k])) return;
    this.state = merged;
    this.publish(merged);
  }
}

// --- Hook ----------------------------------------------------------------------------------------

export function useNarrator(options: NarratorOptions): Narrator {
  const progress = useMotionValue(0);
  const [state, setState] = useState<NarratorState>(() => idle(pickStepEngine(audioHealth, BROWSER_VOICE_FALLBACK && !speechBroken)));
  const [controller] = useState(() => new NarratorController(options, progress, setState));

  // Layout effect: runs before any passive effect, so a language switch stops the old script
  // before the lead's effect reruns the new one.
  useLayoutEffect(() => {
    controller.sync(options);
  });

  useEffect(() => {
    const onGesture = (e: Event) => {
      if (e.isTrusted) controller.onUserGesture();
    };
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);
    return () => {
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      controller.stop(); // unmount: no voice outlives the kiosk
    };
  }, [controller]);

  return useMemo(
    () => ({
      run: controller.run,
      stop: controller.stop,
      pause: controller.pause,
      resume: controller.resume,
      skip: controller.skip,
      unlock: controller.unlock,
      state,
      progress,
    }),
    [controller, state, progress],
  );
}
