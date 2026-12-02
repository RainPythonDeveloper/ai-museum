"use client";

import { useEffect, type JSX } from "react";
import { AnimatePresence, motion, useSpring, useTransform, type MotionValue } from "motion/react";
import { SPRING, SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";

const FOLLOW = { stiffness: 900, damping: 60, mass: 0.5 } as const;
const DISC = 44;
const ARC_SIZE = 76;
const ARC_R = 33;
const ARC_LEN = 2 * Math.PI * ARC_R;

/** visionOS-like air cursor. Position and dwell come in as motion values, so no React render per frame. */
export function HandCursor({
  x,
  y,
  visible,
  pinching,
  hovering,
  dwell,
}: {
  x: MotionValue<number>;
  y: MotionValue<number>;
  visible: boolean;
  pinching: boolean;
  hovering: boolean;
  dwell: MotionValue<number>;
}): JSX.Element {
  // The camera delivers ~30 fps; the spring interpolates to the display refresh rate.
  const sx = useSpring(x, FOLLOW);
  const sy = useSpring(y, FOLLOW);

  // When the hand comes back, appear where it is instead of flying in from the last position.
  useEffect(() => {
    if (visible) {
      sx.jump(x.get());
      sy.jump(y.get());
    }
  }, [visible, sx, sy, x, y]);

  const arcOffset = useTransform(dwell, (v) => ARC_LEN * (1 - Math.min(1, Math.max(0, v))));
  const arcOpacity = useTransform(dwell, (v) => (v > 0.01 ? 1 : 0));

  const discScale = pinching ? 0.7 : hovering ? 1.22 : 1;

  return (
    <motion.div
      className="pointer-events-none fixed left-0 top-0 z-[80] will-change-transform"
      style={{ x: sx, y: sy }}
      aria-hidden
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            key="cursor"
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ width: ARC_SIZE, height: ARC_SIZE }}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.4 }}
            transition={SPRING}
          >
            {/* Pinch ripple: mounts on each pinch start, plays once. */}
            {pinching && (
              <motion.span
                className="absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px] rounded-full border-2 border-white/70"
                style={{ width: DISC, height: DISC }}
                initial={{ scale: 0.8, opacity: 0.8 }}
                animate={{ scale: 2.1, opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              />
            )}

            <motion.div
              className="absolute left-1/2 top-1/2 -ml-[22px] -mt-[22px]"
              style={{ width: DISC, height: DISC }}
              animate={{ scale: discScale }}
              transition={SPRING_SNAPPY}
            >
              {/* Body: frosted disc that fills when pinching. */}
              <motion.span
                className="absolute inset-0 rounded-full backdrop-blur-md shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
                animate={{ backgroundColor: pinching ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.22)" }}
                transition={SPRING_SNAPPY}
              />
              {/* White ring, cross-faded with the gold hover ring (CSS variables cannot be tweened as colors). */}
              <motion.span
                className="absolute inset-0 rounded-full border-[1.5px] border-white/90"
                animate={{ opacity: hovering ? 0 : 1 }}
                transition={{ duration: 0.2 }}
              />
              <motion.span
                className="absolute inset-0 rounded-full border-2 border-gold shadow-[0_0_22px_4px_rgba(184,135,42,0.55)]"
                animate={{ opacity: hovering ? 1 : 0 }}
                transition={{ duration: 0.2 }}
              />
            </motion.div>

            {/* Dwell-to-click progress. */}
            <motion.svg
              className="absolute inset-0 -rotate-90"
              width={ARC_SIZE}
              height={ARC_SIZE}
              viewBox={`0 0 ${ARC_SIZE} ${ARC_SIZE}`}
              style={{ opacity: arcOpacity }}
            >
              <circle
                cx={ARC_SIZE / 2}
                cy={ARC_SIZE / 2}
                r={ARC_R}
                fill="none"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth={3}
              />
              <motion.circle
                cx={ARC_SIZE / 2}
                cy={ARC_SIZE / 2}
                r={ARC_R}
                fill="none"
                stroke="var(--gold)"
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeDasharray={ARC_LEN}
                style={{ strokeDashoffset: arcOffset }}
              />
            </motion.svg>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
