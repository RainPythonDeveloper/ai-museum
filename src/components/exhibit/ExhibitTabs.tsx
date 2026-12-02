"use client";
import { useEffect, useState } from "react";
import { HIGHLIGHT_SOURCE_EVENT } from "@/lib/ui/source-anchor";

export type ExhibitTab = { id: string; label: string; content: React.ReactNode };

/**
 * Underlined tab row at the top of the content sheet (pattern: Mindtrip, DailyArt).
 * A quote chip anywhere on the card brings the tab holding the original text (`sourceTab`) forward.
 */
export function ExhibitTabs({ tabs, sourceTab = tabs[0]?.id }: { tabs: ExhibitTab[]; sourceTab?: string }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    if (!sourceTab) return;
    const onHighlight = () => setActive(sourceTab);
    window.addEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
    return () => window.removeEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
  }, [sourceTab]);

  return (
    <div>
      <div role="tablist" className="flex gap-7 border-b border-sand-2 text-[15px] font-semibold">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === active}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActive(tab.id)}
            className={`-mb-px min-h-11 border-b-2 pt-1 pb-3 transition-colors ${
              tab.id === active ? "border-lapis text-ink" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active} className="pt-6">
          {tab.content}
        </div>
      ))}
    </div>
  );
}
