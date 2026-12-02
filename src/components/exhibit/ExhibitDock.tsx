"use client";
import { useEffect } from "react";
import { PLAYER_LABELS } from "@/lib/exhibits/player-labels";
import type { Lang } from "@/lib/i18n/locales";
import { OPEN_PLAYER_EVENT } from "@/lib/ui/source-anchor";
import { readAloud, useReadAloud } from "./read-aloud-store";

/**
 * Docked bar at the bottom of the card (pattern: Spotify / Apple Music mini player, museum
 * palette): tap the bar to open the full-screen player with the karaoke transcript, tap the
 * round button to play or pause. Below it sits the guide's question bar, passed in as `children`.
 */
export function ExhibitDock({
  text,
  lang,
  title,
  eyebrow,
  photo,
  labels,
  children,
}: {
  text: string;
  lang: Lang;
  title: string;
  eyebrow: string;
  photo: string | null;
  labels: { listen: string; pause: string; noVoice: string };
  children?: React.ReactNode;
}) {
  const { status, progress, index, cues } = useReadAloud();
  useEffect(() => {
    readAloud.load(text, lang);
    return () => readAloud.stop();
  }, [text, lang]);

  const playing = status === "playing";
  const noVoice = status === "unsupported";
  const active = playing || status === "paused";
  const pl = PLAYER_LABELS[lang];
  const open = () => window.dispatchEvent(new CustomEvent(OPEN_PLAYER_EVENT));

  return (
    <div data-dock className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-2xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto space-y-2">
        {/* The mini player appears once narration starts (or to say there is no voice): before that
            it only repeated the big Listen button and covered the card's actions on phones. */}
        {(active || noVoice) && (
        <div className="player-mini" data-playing={playing || undefined}>
          <button type="button" onClick={open} aria-label={`${pl.openPlayer}: ${title}`} aria-haspopup="dialog" className="player-mini__open">
            <span className="player-mini__art" aria-hidden>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" />
              ) : (
                <span className="player-mini__art-fallback" />
              )}
              <span className="player-mini__eq">
                <i />
                <i />
                <i />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className={noVoice ? "player-mini__note" : "player-mini__eyebrow"}>
                {noVoice ? labels.noVoice : eyebrow}
                {active && cues.length > 0 && !noVoice && (
                  <span className="player-mini__count">
                    {index + 1} / {cues.length}
                  </span>
                )}
              </span>
              <span className="player-mini__title">{title}</span>
            </span>
            <svg viewBox="0 0 24 24" className="player-mini__chevron" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 15l6-6 6 6" />
            </svg>
          </button>
          {noVoice ? (
            <button type="button" onClick={open} aria-label={pl.transcript} className="player-mini__play player-mini__play--text">
              <TextIcon />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => readAloud.toggle()}
              aria-label={playing ? labels.pause : labels.listen}
              aria-pressed={playing}
              className="player-mini__play"
            >
              <PlayPauseIcon playing={playing} />
            </button>
          )}
          {!noVoice && (
            <span
              className="player-mini__progress"
              role="progressbar"
              aria-label={eyebrow}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progress * 100)}
            >
              <span style={{ transform: `scaleX(${progress})` }} />
            </span>
          )}
        </div>
        )}
        <div data-dock-guide>{children}</div>
      </div>
    </div>
  );
}

/** Play and pause glyphs cross-fade and scale (transform/opacity only). */
export function PlayPauseIcon({ playing, className = "h-6 w-6" }: { playing: boolean; className?: string }) {
  return (
    <span className={`player-pp ${className}`} data-playing={playing || undefined} aria-hidden>
      <svg viewBox="0 0 24 24" fill="currentColor" className="player-pp__play">
        <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
      </svg>
      <svg viewBox="0 0 24 24" fill="currentColor" className="player-pp__pause">
        <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
        <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
      </svg>
    </span>
  );
}

function TextIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M5 6h14M5 10.5h14M5 15h9M5 19.5h6" />
    </svg>
  );
}
