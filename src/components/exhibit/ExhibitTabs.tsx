"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { HIGHLIGHT_SOURCE_EVENT } from "@/lib/ui/source-anchor";
import { SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";

export type ExhibitTab = { id: string; label: string; content: React.ReactNode };

/** Any card feature can bring a tab forward: dispatch on window with `{ detail: { id } }`. */
export const SHOW_TAB_EVENT = "museum:show-tab";

/**
 * Glass segmented control (kiosk look: visionOS segmented picker, the sliding thumb springs between
 * segments). A quote chip anywhere on the card brings the tab holding the original text (`sourceTab`) forward.
 */
export function ExhibitTabs({ tabs, sourceTab = tabs[0]?.id }: { tabs: ExhibitTab[]; sourceTab?: string }) {
  const [active, setActive] = useState(tabs[0]?.id);

  useEffect(() => {
    const onHighlight = () => sourceTab && setActive(sourceTab);
    const onShow = (e: Event) => {
      const id = (e as CustomEvent<{ id?: string }>).detail?.id;
      if (id && tabs.some((tab) => tab.id === id)) setActive(id);
    };
    window.addEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
    window.addEventListener(SHOW_TAB_EVENT, onShow);
    return () => {
      window.removeEventListener(HIGHLIGHT_SOURCE_EVENT, onHighlight);
      window.removeEventListener(SHOW_TAB_EVENT, onShow);
    };
  }, [sourceTab, tabs]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((tab) => tab.id === active);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length]!;
    setActive(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <div>
      <div role="tablist" onKeyDown={onKeyDown} className="kl-segmented">
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              className="kl-segmented__item"
            >
              {selected && <motion.span layoutId="kl-seg-thumb" className="kl-segmented__thumb" transition={SPRING_SNAPPY} aria-hidden />}
              <span className="relative">{tab.label}</span>
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`} hidden={tab.id !== active} className="pt-6">
          {tab.content}
        </div>
      ))}
    </div>
  );
}
