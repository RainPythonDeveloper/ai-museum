"use client";
import { readAloud, useReadAloud } from "./read-aloud-store";

/** "Listen" chip on the hero photo (pattern: Mindtrip's "Listening" chip). Drives the docked player. */
export function ListenChip({ listen, pause }: { listen: string; pause: string }) {
  const { status } = useReadAloud();
  if (status === "unsupported") return null;
  const playing = status === "playing";
  return (
    <button
      onClick={() => readAloud.toggle()}
      aria-pressed={playing}
      className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-semibold text-ink backdrop-blur transition hover:bg-white"
    >
      <HeadphonesIcon />
      {playing ? pause : listen}
    </button>
  );
}

function HeadphonesIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4" height="6" rx="1.5" />
      <rect x="17" y="14" width="4" height="6" rx="1.5" />
    </svg>
  );
}
