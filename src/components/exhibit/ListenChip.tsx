"use client";
import { readAloud, useReadAloud } from "./read-aloud-store";

/** Primary "Listen" action on the hero photo. Drives the same read-aloud session as the docked player. */
export function ListenChip({ listen, pause }: { listen: string; pause: string }) {
  const { status } = useReadAloud();
  if (status === "unsupported") return null;
  const playing = status === "playing";
  return (
    <button
      type="button"
      onClick={() => readAloud.toggle()}
      aria-pressed={playing}
      data-listen
      className="card-action card-action--primary"
    >
      <span className="card-action__icon" aria-hidden>
        {playing ? (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4 translate-x-[1px]" fill="currentColor"><path d="M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5z" /></svg>
        )}
      </span>
      <span className="card-action__label">{playing ? pause : listen}</span>
      {playing && (
        <span className="card-eq" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  );
}
