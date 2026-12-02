// Shared look, motion and contracts for the kiosk UI components (src/components/kiosk/*).
import type { CannedGesture, HoldGesture } from "@/lib/gestures/interpreter";
import type { KioskAction } from "@/lib/gestures/kiosk-state";

export type Dispatch = (action: KioskAction) => void;
/** +1 = moved to the next exhibit, -1 = to the previous one (drives slide direction). */
export type Direction = 1 | -1;

/** What the HUD shows about the visitor's hand. Updated a few times per second, not per frame. */
export type HudState = {
  hand: boolean;
  gesture: CannedGesture;
  hold: HoldGesture | null;
  holdProgress: number; // 0..1
  pinching: boolean;
  pointing: boolean;
};

// --- Motion (Apple-like: springs, no linear easing) -------------------------------------------
export const SPRING = { type: "spring", stiffness: 260, damping: 30, mass: 1 } as const;
export const SPRING_SOFT = { type: "spring", stiffness: 160, damping: 26, mass: 1 } as const;
export const SPRING_SNAPPY = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 } as const;
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

// --- Materials --------------------------------------------------------------------------------
/** Light glass on dark imagery (panels, dock, segmented controls). */
export const GLASS =
  "bg-white/10 backdrop-blur-2xl backdrop-saturate-150 border border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.35)]";
/** Darker glass for text-heavy surfaces. */
export const GLASS_DARK =
  "bg-black/45 backdrop-blur-2xl backdrop-saturate-150 border border-white/10 shadow-[0_12px_48px_rgba(0,0,0,0.45)]";

// --- Hand cursor contract ---------------------------------------------------------------------
/** Put this attribute on every element the hand cursor may hover and pinch-click (a real <button>). */
export const INTERACTIVE_ATTR = "data-dwell";
/** Set by the kiosk on the hovered interactive element. Styled globally in Kiosk.tsx. */
export const HOVER_ATTR = "data-hover";
/** Set by the kiosk on the hovered element while the visitor pinches. */
export const PRESS_ATTR = "data-pressed";

/** Shared-element id: the gallery card photo morphs into the exhibit hero photo. */
export const photoLayoutId = (exhibitId: string) => `kiosk-photo-${exhibitId}`;
