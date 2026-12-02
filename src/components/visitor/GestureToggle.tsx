"use client";
// "Gestures: on/off" glass pill for the visitor top bar (look: the kiosk's HudPill/CameraBadge in
// KioskChrome.tsx). Off by default with the camera fully stopped; the hand layer and MediaPipe are only
// loaded once it's switched on. Without a camera or permission the pill says why and the site keeps working.
import { lazy, Suspense } from "react";
import { Hand } from "lucide-react";
import type { GestureError } from "@/lib/ui/gesture-toggle";
import { wantsCamera } from "@/lib/ui/gesture-toggle";
import { t, type Key } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { toggleGestures, useGestures } from "@/components/visitor/gesture-store";

const GestureLayer = lazy(() => import("@/components/visitor/GestureLayer"));

const ERROR_KEY: Record<GestureError, Key> = {
  denied: "gesturesDenied",
  "no-camera": "gesturesNoCamera",
  busy: "gesturesBusy",
  insecure: "gesturesInsecure",
  model: "gesturesModel",
  unknown: "gesturesFailed",
};

/** `host` = this pill also mounts the camera layer; exactly one pill per page should (the top bar one). */
export function GestureToggle({ lang, compact = false, host = true }: { lang: Lang; compact?: boolean; host?: boolean }) {
  const state = useGestures();
  const on = state.status === "on" || state.status === "starting";
  const value =
    state.status === "on"
      ? t("gesturesOn", lang)
      : state.status === "starting"
        ? t("gesturesStarting", lang)
        : state.status === "error"
          ? t(ERROR_KEY[state.error], lang)
          : t("gesturesOff", lang);

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={toggleGestures}
        title={state.status === "on" ? t("gesturesHint", lang) : undefined}
        data-state={state.status}
        className="kl-pill kl-gesture-pill"
      >
        <span className="kl-gesture-pill__icon" aria-hidden>
          <Hand className="h-4 w-4" strokeWidth={2} />
        </span>
        <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{t("gestures", lang)}</span>
        <span className="kl-gesture-pill__value" aria-live="polite">
          {value}
        </span>
      </button>
      {host && wantsCamera(state) && (
        <Suspense fallback={null}>
          <GestureLayer privacy={t("gesturesPrivacy", lang)} />
        </Suspense>
      )}
    </>
  );
}
