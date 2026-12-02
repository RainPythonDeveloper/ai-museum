"use client";
// "Ask the guide" and "Quiz" on the card hero, next to the Listen chip, plus the one-time hint that points
// at them. Ask opens the guide's own sheet by pressing its question bar (GuideBar, rendered in the dock's
// slot:guide; src/components/guide is another owner's area and stays untouched), so there is no second chat.
// Quiz brings the story tab forward and scrolls to the quiz block.
import { useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ListChecks, MessageCircleQuestion } from "lucide-react";
import { SHOW_TAB_EVENT } from "@/components/exhibit/ExhibitTabs";
import { CARD_HINT_KEY, SEEN } from "@/lib/ui/onboarding";
import { SPRING } from "@/components/kiosk/kiosk-ui";

const noopSubscribe = () => () => {};

export const OPEN_GUIDE_EVENT = "museum:open-guide";

function openGuide(): boolean {
  window.dispatchEvent(new CustomEvent(OPEN_GUIDE_EVENT));
  const slot = document.querySelector<HTMLElement>("[data-dock-guide]");
  const target = slot?.querySelector<HTMLElement>("textarea,input:not([type=hidden]),button,[tabindex]");
  if (!target) return false;
  target.focus();
  if (target.tagName === "BUTTON") target.click();
  return true;
}

export function AskQuizActions({ ask, quiz, soon }: { ask: string; quiz: string; soon: string }) {
  const [note, setNote] = useState(false);
  return (
    <>
      <button
        type="button"
        data-ask
        className="card-action card-action--glass"
        onClick={() => {
          if (!openGuide()) {
            setNote(true);
            setTimeout(() => setNote(false), 3200);
          }
        }}
      >
        <span className="card-action__icon" aria-hidden>
          <MessageCircleQuestion className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <span className="card-action__label">{ask}</span>
      </button>
      <button
        type="button"
        className="card-action card-action--glass"
        onClick={() => {
          window.dispatchEvent(new CustomEvent(SHOW_TAB_EVENT, { detail: { id: "story" } }));
          requestAnimationFrame(() => document.getElementById("quiz")?.scrollIntoView({ behavior: "smooth", block: "start" }));
        }}
      >
        <span className="card-action__icon" aria-hidden>
          <ListChecks className="h-[18px] w-[18px]" strokeWidth={1.8} />
        </span>
        <span className="card-action__label">{quiz}</span>
      </button>
      <p role="status" className="col-span-full min-h-0 text-sm text-white/80 empty:hidden">
        {note ? soon : ""}
      </p>
    </>
  );
}

/** One-time hint above the hero actions on the first card a visitor opens. */
export function CardHint({ text, ok }: { text: string; ok: string }) {
  const [dismissed, setDismissed] = useState(false);
  // Read once on the client; the server snapshot hides the hint so it never flashes for returning visitors.
  const seen = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return localStorage.getItem(CARD_HINT_KEY) === SEEN;
      } catch {
        return true;
      }
    },
    () => true,
  );
  const show = !seen && !dismissed;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(CARD_HINT_KEY, SEEN);
    } catch {}
  };
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="note"
          className="kl-hint"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={SPRING}
        >
          <span>{text}</span>
          <button type="button" onClick={dismiss} className="kl-hint__ok">
            {ok}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
