"use client";
// First-visit onboarding (3 steps) on the visitor home, re-openable from the "?" button. Glass sheet over
// a dimmed page, kiosk springs (kiosk-ui.ts). References: visionOS onboarding sheets, Apple Maps
// "What's new" cards. State rules: src/lib/ui/onboarding.ts.
import { useEffect, useReducer, useRef } from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { Box, CircleHelp, Hand, Headphones, ListChecks, MessageCircleQuestion, QrCode, X } from "lucide-react";
import {
  closedBy,
  initialOnboarding,
  isLastStep,
  ONBOARDING_KEY,
  ONBOARDING_STEPS,
  onboardingReducer,
  SEEN,
  type OnboardingAction,
  type OnboardingState,
} from "@/lib/ui/onboarding";
import { t } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { SPRING, SPRING_SNAPPY } from "@/components/kiosk/kiosk-ui";
import { GestureToggle } from "@/components/visitor/GestureToggle";

function reducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  const next = onboardingReducer(state, action);
  if (closedBy(state, next)) {
    try {
      localStorage.setItem(ONBOARDING_KEY, SEEN);
    } catch {
      // private mode: shown again next time, harmless
    }
  }
  return next;
}

export function Onboarding({ lang }: { lang: Lang }) {
  const [state, dispatch] = useReducer(reducer, initialOnboarding);
  const primary = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(ONBOARDING_KEY);
    } catch {}
    dispatch({ type: "hydrate", stored });
  }, []);

  useEffect(() => {
    if (!state.open) return;
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dispatch({ type: "skip" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.open, state.step]);

  const step = ONBOARDING_STEPS[state.step]!;
  const last = isLastStep(state);

  return (
    <MotionConfig reducedMotion="user">
      <button
        ref={opener}
        type="button"
        onClick={() => dispatch({ type: "reopen" })}
        aria-label={t("helpOpen", lang)}
        title={t("helpOpen", lang)}
        className="kl-icon-btn"
      >
        <CircleHelp className="h-5 w-5" strokeWidth={1.8} aria-hidden />
      </button>

      <AnimatePresence onExitComplete={() => opener.current?.focus({ preventScroll: true })}>
        {state.open && (
          <motion.div
            key="onb"
            className="fixed inset-0 z-[70] grid place-items-end bg-black/55 p-3 backdrop-blur-sm sm:place-items-center sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={(e) => e.target === e.currentTarget && dispatch({ type: "skip" })}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="onb-title"
              className="kl-sheet relative w-full max-w-[30rem] p-6 pb-5 sm:p-8 sm:pb-6"
              initial={{ y: 40, scale: 0.97, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 24, scale: 0.98, opacity: 0 }}
              transition={SPRING}
            >
              <div className="flex items-center justify-between gap-4">
                <ol className="flex gap-1.5" aria-label={`${t("onbStep", lang)} ${state.step + 1} / ${ONBOARDING_STEPS.length}`}>
                  {ONBOARDING_STEPS.map((s, i) => (
                    <li key={s} aria-hidden>
                      <motion.span
                        className="block h-1.5 rounded-full"
                        animate={{ width: i === state.step ? 28 : 8, backgroundColor: i <= state.step ? "#e9c77a" : "rgba(255,255,255,0.28)" }}
                        transition={SPRING_SNAPPY}
                      />
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => dispatch({ type: "skip" })} className="kl-text-btn -mr-2">
                  {t("onbSkip", lang)}
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={step}
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={SPRING_SNAPPY}
                  className="mt-7 min-h-[17rem]"
                >
                  {step === "what" && (
                    <>
                      <StepIcon>
                        <QrCode className="h-7 w-7" strokeWidth={1.6} />
                      </StepIcon>
                      <h2 id="onb-title" className="kl-sheet__title">
                        {t("onb1Title", lang)}
                      </h2>
                      <p className="kl-sheet__body">{t("onb1Body", lang)}</p>
                    </>
                  )}
                  {step === "card" && (
                    <>
                      <h2 id="onb-title" className="kl-sheet__title">
                        {t("onb2Title", lang)}
                      </h2>
                      <ul className="mt-5 space-y-3.5">
                        <Feature icon={<Headphones className="h-[18px] w-[18px]" />} text={t("onb2Listen", lang)} />
                        <Feature icon={<MessageCircleQuestion className="h-[18px] w-[18px]" />} text={t("onb2Ask", lang)} />
                        <Feature icon={<ListChecks className="h-[18px] w-[18px]" />} text={t("onb2Quiz", lang)} />
                        <Feature icon={<Box className="h-[18px] w-[18px]" />} text={t("onb2Media", lang)} />
                      </ul>
                    </>
                  )}
                  {step === "gestures" && (
                    <>
                      <StepIcon>
                        <Hand className="h-7 w-7" strokeWidth={1.6} />
                      </StepIcon>
                      <h2 id="onb-title" className="kl-sheet__title">
                        {t("onb3Title", lang)}
                      </h2>
                      <p className="kl-sheet__body">{t("onb3Body", lang)}</p>
                      <div className="mt-5">
                        <GestureToggle lang={lang} host={false} />
                      </div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>

              <div className="mt-6 flex items-center justify-between gap-3">
                {state.step > 0 ? (
                  <button type="button" onClick={() => dispatch({ type: "back" })} className="kl-btn kl-btn--glass">
                    {t("onbBack", lang)}
                  </button>
                ) : (
                  <span />
                )}
                <button ref={primary} type="button" onClick={() => dispatch({ type: "next" })} className="kl-btn kl-btn--accent min-w-32">
                  {last ? t("onbStart", lang) : t("onbNext", lang)}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

function StepIcon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-white/10 text-[#e9c77a] ring-1 ring-white/15">
      {children}
    </span>
  );
}

function Feature({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className="flex items-start gap-3.5">
      <span aria-hidden className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-[#e9c77a] ring-1 ring-white/12">
        {icon}
      </span>
      <span className="pt-1.5 text-[15px] leading-snug text-white/88">{text}</span>
    </li>
  );
}
