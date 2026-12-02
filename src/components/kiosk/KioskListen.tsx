"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Volume2 } from "lucide-react";
import { t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { GLASS } from "@/components/kiosk/kiosk-ui";

type State = "hidden" | "idle" | "loading" | "playing" | "paused";

/**
 * "Listen" on the kiosk: plays the exhibit's ElevenLabs narration from /api/tts.
 * Shown only when the narration is ready (committed or cached): live generation takes ~40 s and
 * spends credits, which a wall screen should not do. `data-dwell` makes it clickable by gesture.
 * The audio stops when the visitor moves to another exhibit or leaves the scene.
 */
export function KioskListen({ exhibitId, textLang, uiLang }: { exhibitId: string; textLang: Lang; uiLang: Lang }) {
  const [state, setState] = useState<State>("hidden");
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = `/api/tts?exhibit=${encodeURIComponent(exhibitId)}&lang=${textLang}`;

  useEffect(() => {
    let alive = true;
    fetch(`${url}&check=1`)
      .then((r) => r.json())
      .then((j: { available?: boolean; source?: string }) => {
        if (alive) setState(j.available && j.source !== "key" ? "idle" : "hidden");
      })
      .catch(() => {
        if (alive) setState("hidden");
      });
    return () => {
      alive = false;
      audio.current?.pause();
      audio.current = null;
    };
  }, [url]);

  if (state === "hidden") return null;

  const toggle = () => {
    if (!audio.current) {
      const a = new Audio(url);
      a.onplaying = () => setState("playing");
      a.onpause = () => setState(a.ended ? "idle" : "paused");
      a.onended = () => setState("idle");
      a.onerror = () => setState("hidden");
      audio.current = a;
    }
    const a = audio.current;
    if (a.paused) {
      setState("loading");
      void a.play().catch(() => setState("idle"));
    } else a.pause();
  };

  const playing = state === "playing";
  return (
    <button
      type="button"
      data-dwell
      aria-pressed={playing}
      onClick={toggle}
      className={`${GLASS} inline-flex min-h-[clamp(64px,5vw,96px)] items-center gap-[0.6em] rounded-full px-[1.6em] text-[clamp(1.05rem,1.2vw,1.6rem)] font-semibold text-white transition-colors`}
    >
      {playing ? (
        <Pause className="h-[1.2em] w-[1.2em] text-gold-soft" strokeWidth={2} aria-hidden />
      ) : (
        <Volume2 className={`h-[1.2em] w-[1.2em] text-gold-soft ${state === "loading" ? "animate-pulse" : ""}`} strokeWidth={2} aria-hidden />
      )}
      {playing ? t("pause", uiLang) : t("listen", uiLang)}
    </button>
  );
}
