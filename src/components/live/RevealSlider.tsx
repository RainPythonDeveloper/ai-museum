"use client";

// No-WebGL fallback: a before/after slider. The reconstruction is on the left of the handle,
// the painting on the right. A native range input keeps it usable with keyboard and screen readers.
import { sliderPercent } from "@/lib/live/fallback";
import type { LivePortrait } from "@/lib/live/portraits";
import { CroppedPainting } from "@/components/live/CroppedPainting";

type Props = {
  portrait: LivePortrait;
  value: number;
  onChange(value: number): void;
  label: string;
  paintingLabel: string;
  reconstructionLabel: string;
};

export function RevealSlider({ portrait, value, onChange, label, paintingLabel, reconstructionLabel }: Props) {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      onPointerMove={(e) => {
        if (e.buttons !== 1) return;
        const r = e.currentTarget.getBoundingClientRect();
        onChange(sliderPercent(e.clientX, r.left, r.width));
      }}
    >
      <CroppedPainting portrait={portrait} />
      {/* eslint-disable-next-line @next/next/no-img-element -- static public asset, exact pixels matter for alignment */}
      <img
        src={portrait.reconstruction.src}
        alt=""
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-fill"
        style={{ clipPath: `inset(0 ${100 - value}% 0 0)` }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.35)]" style={{ left: `${value}%` }}>
        <span className="absolute top-1/2 left-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/80 bg-white/60 text-lapis-deep backdrop-blur">
          ⟷
        </span>
      </div>
      <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-white/70 px-2.5 py-1 text-[10px] tracking-[0.18em] text-ink uppercase backdrop-blur">{reconstructionLabel}</span>
      <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-white/70 px-2.5 py-1 text-[10px] tracking-[0.18em] text-ink uppercase backdrop-blur">{paintingLabel}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}
