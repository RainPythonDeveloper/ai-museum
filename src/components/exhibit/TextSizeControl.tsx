"use client";
import { useEffect, useId, useRef, useState } from "react";
import { TEXT_SIZES, type TextSize } from "@/lib/exhibits/reading";
import { applyTextSize, setTextSize, useTextSize } from "./text-size-store";

/** "Aa" button in the hero top bar: three reading sizes, remembered across exhibits. */
export function TextSizeControl({ label, names }: { label: string; names: Record<TextSize, string> }) {
  const size = useTextSize();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => applyTextSize(size), [size]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        data-text-size-toggle
        className="card-glass flex h-11 w-11 items-center justify-center rounded-full text-white"
      >
        <span aria-hidden className="font-serif leading-none">
          <span className="text-[13px]">A</span>
          <span className="text-[18px]">a</span>
        </span>
      </button>
      <div
        id={panelId}
        role="group"
        aria-label={label}
        hidden={!open}
        className="card-size-panel absolute top-[calc(100%+8px)] right-0 z-30 w-max rounded-2xl p-1.5 text-white"
      >
        <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.14em] text-white/70 uppercase">{label}</p>
        <div className="flex gap-1">
          {TEXT_SIZES.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === size}
              aria-label={names[s]}
              title={names[s]}
              data-text-size={s}
              onClick={() => setTextSize(s)}
              className={`flex h-12 w-14 items-end justify-center rounded-xl pb-2.5 font-serif leading-none transition ${
                s === size ? "bg-white text-lapis-deep" : "text-white hover:bg-white/15"
              }`}
            >
              <span aria-hidden style={{ fontSize: `${15 + i * 5}px` }}>A</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
