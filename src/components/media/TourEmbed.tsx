"use client";
import { useState } from "react";

/**
 * Mir3d 360° tour embedded in the card. The tour is heavy, so the iframe is created only after
 * a tap on the poster: opening a card never downloads it.
 */
export function TourEmbed({
  url,
  title,
  loadLabel,
  note,
  credit,
}: {
  url: string;
  title: string;
  loadLabel: string;
  note: string;
  credit: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <figure className="mt-6">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#0a1222] ring-1 ring-white/10">
        {open ? (
          <iframe
            src={url}
            title={title}
            loading="lazy"
            allow="fullscreen; accelerometer; gyroscope; xr-spatial-tracking"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 h-full w-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_40%,#22406e,#0a1222)] text-white"
          >
            <span
              aria-hidden
              className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-white/80 text-xl font-semibold"
            >
              360°
            </span>
            <span className="text-base font-semibold">{loadLabel}</span>
            <span className="text-xs text-white/70">{note}</span>
          </button>
        )}
      </div>
      <figcaption className="mt-2 flex justify-between gap-3 text-xs text-ink-soft">
        <span>{title}</span>
        <a
          href="https://mir3d.kz"
          target="_blank"
          rel="noopener"
          className="underline underline-offset-2"
        >
          {credit}
        </a>
      </figcaption>
    </figure>
  );
}
