"use client";
// Live captions for the kiosk audio guide, Apple TV style: one short line on soft dark glass that
// cross-fades (blur + rise) when the narrator moves on. The lead positions it.
import { useEffect, useMemo, useState, type JSX } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { transcriptCues } from "@/lib/exhibits/read-aloud";
import type { Lang } from "@/lib/i18n/locales";
import { readingTimeMs } from "@/lib/narration/player";
import { EASE_OUT, GLASS_DARK } from "@/components/kiosk/kiosk-ui";

/** Longest line shown at once; longer captions are shown sentence by sentence. */
const MAX_LINE = 160;

export function Subtitles(props: { caption: string | null; lang: Lang; className?: string }): JSX.Element {
  const { caption, lang, className = "" } = props;
  const reduce = useReducedMotion() ?? false;
  const line = useCurrentLine(caption);

  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(8px)" };
  const shown = reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" };
  const leave = reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(8px)" };

  return (
    <div aria-live="polite" aria-atomic="true" lang={lang} className={`pointer-events-none flex justify-center ${className}`}>
      <AnimatePresence initial={false}>
        {line && (
          <motion.div
            key="box"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE_OUT }}
            className={`${GLASS_DARK} max-w-[min(56rem,88vw)] rounded-[1.5rem] px-[clamp(1.1rem,1.6vw,2rem)] py-[clamp(0.6rem,0.9vw,1rem)]`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={line}
                initial={enter}
                animate={shown}
                exit={leave}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="line-clamp-3 text-balance text-center font-sans text-[clamp(1.05rem,1.5vw,1.6rem)] leading-[1.35] font-medium tracking-[-0.005em] text-white"
              >
                {line}
              </motion.p>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * The narrator already hands over one sentence at a time; a longer caption (several sentences or
 * one very long one) is shown part by part at reading speed so it never exceeds three lines.
 */
function useCurrentLine(caption: string | null): string | null {
  const parts = useMemo(() => {
    const text = caption?.trim() ?? "";
    if (!text) return [];
    return text.length <= MAX_LINE ? [text] : transcriptCues(text, MAX_LINE).map((c) => c.text);
  }, [caption]);
  // The index belongs to the caption it was counted for, so a new caption starts at its first part.
  const [pos, setPos] = useState<{ caption: string | null; index: number }>({ caption, index: 0 });
  const index = pos.caption === caption ? pos.index : 0;

  useEffect(() => {
    if (index >= parts.length - 1) return;
    const timer = setTimeout(() => setPos({ caption, index: index + 1 }), readingTimeMs(parts[index]));
    return () => clearTimeout(timer);
  }, [caption, index, parts]);

  return parts[index] ?? null;
}
