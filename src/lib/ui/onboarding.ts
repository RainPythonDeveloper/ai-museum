/**
 * First-visit onboarding on the visitor home: a short sequence of steps shown once, re-openable
 * from the "?" button, plus a one-time hint on the exhibit card. Pure: the component passes the
 * stored value in and writes the flag when `closedBy` says the overlay was dismissed.
 */

export const ONBOARDING_KEY = "aim.onboarding.v1";
export const CARD_HINT_KEY = "aim.card-hint.v1";
export const SEEN = "done";
export const ONBOARDING_STEPS = ["what", "card", "gestures"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export type OnboardingState = { open: boolean; step: number };
export type OnboardingAction =
  | { type: "hydrate"; stored: string | null }
  | { type: "next" }
  | { type: "back" }
  | { type: "skip" }
  | { type: "reopen" };

export const initialOnboarding: OnboardingState = { open: false, step: 0 };

/** Seen = the visitor finished or skipped it once. Any other stored value (missing, garbage) shows it. */
export function hasSeen(stored: string | null): boolean {
  return stored === SEEN;
}

export function onboardingReducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  const last = ONBOARDING_STEPS.length - 1;
  switch (action.type) {
    case "hydrate":
      return hasSeen(action.stored) ? state : { open: true, step: 0 };
    case "reopen":
      return { open: true, step: 0 };
    case "next":
      if (!state.open) return state;
      return state.step >= last ? { open: false, step: 0 } : { open: true, step: state.step + 1 };
    case "back":
      return state.open ? { open: true, step: Math.max(0, state.step - 1) } : state;
    case "skip":
      return { open: false, step: 0 };
  }
}

/** True when the transition closed the overlay, i.e. the "seen" flag must be written. */
export function closedBy(prev: OnboardingState, next: OnboardingState): boolean {
  return prev.open && !next.open;
}

export const isLastStep = (state: OnboardingState) => state.step === ONBOARDING_STEPS.length - 1;
