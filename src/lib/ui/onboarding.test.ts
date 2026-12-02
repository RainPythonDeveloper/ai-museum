import { describe, expect, it } from "vitest";
import { closedBy, hasSeen, initialOnboarding, isLastStep, onboardingReducer, ONBOARDING_STEPS, SEEN } from "@/lib/ui/onboarding";

describe("onboarding", () => {
  it("opens on the first visit and stays closed once seen", () => {
    expect(onboardingReducer(initialOnboarding, { type: "hydrate", stored: null })).toEqual({ open: true, step: 0 });
    expect(onboardingReducer(initialOnboarding, { type: "hydrate", stored: SEEN })).toEqual(initialOnboarding);
    expect(hasSeen("garbage")).toBe(false);
  });

  it("walks through every step and closes after the last one", () => {
    let s = onboardingReducer(initialOnboarding, { type: "hydrate", stored: null });
    for (let i = 1; i < ONBOARDING_STEPS.length; i++) {
      s = onboardingReducer(s, { type: "next" });
      expect(s.step).toBe(i);
    }
    expect(isLastStep(s)).toBe(true);
    const done = onboardingReducer(s, { type: "next" });
    expect(done.open).toBe(false);
    expect(closedBy(s, done)).toBe(true);
  });

  it("back never goes below the first step; skip closes from anywhere", () => {
    const s = { open: true, step: 0 };
    expect(onboardingReducer(s, { type: "back" }).step).toBe(0);
    expect(onboardingReducer({ open: true, step: 2 }, { type: "back" }).step).toBe(1);
    const skipped = onboardingReducer({ open: true, step: 1 }, { type: "skip" });
    expect(skipped.open).toBe(false);
    expect(closedBy({ open: true, step: 1 }, skipped)).toBe(true);
  });

  it("re-opens from the help button at step one, and next on a closed overlay does nothing", () => {
    expect(onboardingReducer(initialOnboarding, { type: "reopen" })).toEqual({ open: true, step: 0 });
    expect(onboardingReducer(initialOnboarding, { type: "next" })).toBe(initialOnboarding);
    expect(closedBy(initialOnboarding, initialOnboarding)).toBe(false);
  });
});
