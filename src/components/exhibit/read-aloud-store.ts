"use client";
import { useSyncExternalStore } from "react";
import { chunkText, pickVoice, progressOf, SPEECH_LANG } from "@/lib/exhibits/read-aloud";
import type { Lang } from "@/lib/i18n/locales";

/**
 * One read-aloud session per page, shared by the hero "Listen" button and the docked mini
 * player. Engine: the browser's Web Speech API. feat/voice swaps in ElevenLabs audio.
 */
export type ReadAloudState = { status: "idle" | "playing" | "paused" | "unsupported"; progress: number };

let state: ReadAloudState = { status: "idle", progress: 0 };
const listeners = new Set<() => void>();
let chunks: string[] = [];
let index = 0;
let source: { text: string; lang: Lang } | null = null;

function set(next: Partial<ReadAloudState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function supported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function speakFrom(i: number) {
  if (!source) return;
  const synth = window.speechSynthesis;
  if (i >= chunks.length) {
    index = 0;
    set({ status: "idle", progress: 1 });
    return;
  }
  index = i;
  const u = new SpeechSynthesisUtterance(chunks[i]);
  u.lang = SPEECH_LANG[source.lang];
  const voice = pickVoice(synth.getVoices(), source.lang);
  if (voice) u.voice = voice;
  u.onend = () => {
    if (state.status === "playing") speakFrom(index + 1);
  };
  u.onerror = (e) => {
    if (e.error !== "interrupted" && e.error !== "canceled") set({ status: "idle" });
  };
  set({ status: "playing", progress: progressOf(chunks, i) });
  synth.speak(u);
}

export const readAloud = {
  load(text: string, lang: Lang) {
    if (source?.text === text && source.lang === lang) return;
    if (supported()) window.speechSynthesis.cancel();
    source = { text, lang };
    chunks = chunkText(text);
    index = 0;
    set({ status: supported() ? "idle" : "unsupported", progress: 0 });
  },
  toggle() {
    if (!supported() || !source) return set({ status: "unsupported" });
    const synth = window.speechSynthesis;
    if (state.status === "playing") {
      synth.cancel(); // pause() is unreliable on Android Chrome; resume restarts the current chunk
      set({ status: "paused" });
    } else {
      synth.cancel();
      speakFrom(state.status === "paused" ? index : 0);
    }
  },
  stop() {
    if (supported()) window.speechSynthesis.cancel();
    index = 0;
    set({ status: "idle", progress: 0 });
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
