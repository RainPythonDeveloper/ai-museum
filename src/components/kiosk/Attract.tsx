"use client";
import { useEffect, useState } from "react";
import type { Exhibit } from "@/lib/exhibits/types";
import { eraFor, textFor } from "@/lib/exhibits/view";
import { LANGS, type Lang } from "@/lib/i18n/locales";
import { mediaUrl } from "@/lib/storage/media";
import { K } from "@/lib/gestures/labels";
import { PALM_PATHS, UiIcon } from "@/components/kiosk/Glyph";

export const SLIDE_MS = 8000;
const CTA_MS = 2800;

/**
 * Attract loop for an empty room: exhibits crossfade full screen with a slow Ken Burns drift,
 * name + era in large serif, and a softly pulsing hand inviting people to wave (kk → ru → en).
 * Only the exhibit's own name, era and photo credit are shown: no invented captions.
 */
export function Attract({
  exhibits,
  lang,
  visible,
  camera,
  startIndex,
  onSlide,
}: {
  exhibits: Exhibit[];
  lang: Lang;
  visible: boolean;
  /** "error" = no camera, so the invitation asks for a key press instead of a wave. */
  camera: "loading" | "ready" | "error";
  startIndex: number;
  onSlide: (index: number) => void;
}) {
  const count = exhibits.length;
  const [slide, setSlide] = useState({ cur: startIndex, prev: -1 });
  const [cta, setCta] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);

  // Each new attract session starts on the exhibit the last visitor left selected.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setSlide({ cur: startIndex % Math.max(1, count), prev: -1 });
  }

  useEffect(() => {
    if (!visible || count < 2) return;
    const id = setInterval(() => setSlide((s) => ({ cur: (s.cur + 1) % count, prev: s.cur })), SLIDE_MS);
    return () => clearInterval(id);
  }, [visible, count]);

  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setCta((c) => (c + 1) % LANGS.length), CTA_MS);
    return () => clearInterval(id);
  }, [visible]);

  useEffect(() => {
    onSlide(slide.cur);
  }, [slide.cur, onSlide]);

  if (count === 0) return null;
  const ex = exhibits[slide.cur] ?? exhibits[0];
  const picked = textFor(ex, lang);
  const era = eraFor(ex, lang);
  const credit = ex.photoCredit ? [ex.photoCredit, ex.photoLicense].filter(Boolean).join(" · ") : null;
  const invite = camera === "error" ? K.pressToBegin : K.waveToBegin;

  return (
    <div className="kiosk-attract" data-visible={visible ? "" : undefined} aria-hidden={!visible}>
      {exhibits.map((e, i) => {
        const photo = mediaUrl(e.photo);
        const state = i === slide.cur ? "active" : i === slide.prev ? "leaving" : undefined;
        return (
          <div key={e.id} className="kiosk-attract-slide" data-state={state}>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="kiosk-kb" data-kb={i % 4} />
            )}
          </div>
        );
      })}
      <div className="kiosk-attract-shade" />

      <p className="absolute top-[5vh] left-[6vw] font-serif text-[clamp(1.1rem,1.5vw,1.9rem)] font-semibold tracking-wide text-white/85">
        AI Museum
      </p>

      {picked && (
        <div key={ex.id} lang={picked.text.lang} className="kiosk-attract-caption absolute bottom-[19vh] left-[6vw] max-w-[min(70rem,58vw)]">
          {era && (
            <p className="mb-[1.6vh] text-[clamp(1rem,1.5vw,1.9rem)] font-semibold tracking-[0.08em] text-gold-soft">{era}</p>
          )}
          <h2 className="font-serif text-[clamp(2.75rem,6.2vw,7.5rem)] leading-[1.02] font-semibold text-balance text-white">
            {picked.text.name}
          </h2>
          <div className="ornament-band mt-[3vh] h-[clamp(1rem,1.6vw,1.75rem)] w-[min(30rem,32vw)] opacity-90" aria-hidden />
        </div>
      )}

      <div className="absolute right-[6vw] bottom-[17vh] flex w-[clamp(16rem,24vw,30rem)] flex-col items-center text-center">
        <div className="kiosk-hand-halo relative grid h-[clamp(7rem,10vw,12rem)] w-[clamp(7rem,10vw,12rem)] place-items-center rounded-full">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.3}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="kiosk-hand-wave h-[55%] w-[55%] text-white"
          >
            {PALM_PATHS.map((d) => (
              <path key={d} d={d} />
            ))}
          </svg>
        </div>
        <div className="mt-[3vh] grid">
          {LANGS.map((l, i) => (
            <p
              key={l}
              lang={l}
              className="kiosk-cta font-serif text-[clamp(1.4rem,2.2vw,2.75rem)] leading-tight font-semibold text-white [grid-area:1/1]"
              data-on={i === cta ? "" : undefined}
            >
              {invite[l]}
            </p>
          ))}
        </div>
      </div>

      {count > 1 && (
        <div className="absolute inset-x-[6vw] bottom-[7vh] flex gap-3" aria-hidden>
          {exhibits.map((e, i) => (
            <span key={e.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
              {i === slide.cur && <span key={`${e.id}-${slide.cur}-${visible}`} className="kiosk-attract-progress block h-full bg-gold" />}
              {i !== slide.cur && i < slide.cur && <span className="block h-full w-full bg-white/45" />}
            </span>
          ))}
        </div>
      )}

      <div className="absolute inset-x-[6vw] bottom-[3vh] flex justify-between gap-6 text-[clamp(0.7rem,0.75vw,0.95rem)] text-white/55">
        <span>{credit ? `© ${credit}` : ""}</span>
        <span className="flex items-center gap-2">
          <UiIcon name="lock" className="h-[1.1em] w-[1.1em]" />
          {K.privacy[lang]}
        </span>
      </div>
    </div>
  );
}
