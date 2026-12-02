"use client";
import { useState } from "react";

export type ExhibitTab = { id: string; label: string; content: React.ReactNode };

/** Underlined tab row at the top of the content sheet (pattern: Mindtrip, DailyArt). */
export function ExhibitTabs({ tabs }: { tabs: ExhibitTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  return (
    <div>
      <div role="tablist" className="flex gap-6 border-b border-sand-2 text-[15px] font-semibold">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={tab.id === active}
            aria-controls={`panel-${tab.id}`}
            onClick={() => setActive(tab.id)}
            className={`-mb-px border-b-2 pt-1 pb-3 transition ${
              tab.id === active ? "border-lapis text-ink" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active} className="pt-5">
          {tab.content}
        </div>
      ))}
    </div>
  );
}
