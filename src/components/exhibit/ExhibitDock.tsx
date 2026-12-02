"use client";
import { useEffect } from "react";
import type { Lang } from "@/lib/i18n/locales";
import { readAloud, useReadAloud } from "./read-aloud-store";

/**
 * Docked bar at the bottom of the card (pattern: Mindtrip): a mini player for the story and,
 * below it, the guide's question bar passed in as `children` by feat/guide.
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
  const { status, progress } = useReadAloud();
  useEffect(() => {
    readAloud.load(text, lang);
    return () => readAloud.stop();
  }, [text, lang]);

  const playing = status === "playing";
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-2xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto space-y-2">
        <div className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-lg ring-1 ring-sand-2">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-ink-soft">{status === "unsupported" ? labels.noVoice : eyebrow}</p>
            <p className="truncate text-sm font-semibold">{title}</p>
            <div className="mt-1.5 h-1 rounded bg-sand-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
              <div className="h-1 rounded bg-lapis transition-[width] duration-500" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
          <button
            onClick={() => readAloud.toggle()}
            disabled={status === "unsupported"}
            aria-label={playing ? labels.pause : labels.listen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-lapis text-white transition hover:bg-lapis-deep disabled:opacity-40"
          >
            {playing ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden><path d="M8 5v14l11-7z" /></svg>
            )}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
