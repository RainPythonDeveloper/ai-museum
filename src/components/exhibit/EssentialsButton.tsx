"use client";
import { OPEN_STORIES_EVENT } from "@/lib/ui/source-anchor";

/** Secondary hero action: opens the stories intro ("the essentials in 30 s") mounted elsewhere on the card. */
export function EssentialsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_STORIES_EVENT))}
      data-open-stories
      className="card-action card-action--glass"
    >
      <span className="card-action__icon" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="7" y="4" width="10" height="16" rx="2.2" />
          <path d="M4 7v10M20 7v10" />
        </svg>
      </span>
      <span className="card-action__label">{label}</span>
    </button>
  );
}
