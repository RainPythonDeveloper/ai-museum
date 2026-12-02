"use client";
// The visitor top bar's Gestures ⇄ Touch toggle: the kiosk's own InputToggle (KioskChrome.tsx, compact size),
// sharing its labels and its stored choice (`kiosk.input`), so the site and /kiosk behave as one product.
// Touch (camera fully stopped) is the default here; the hand layer and MediaPipe load only when switched to
// gestures. While starting, or when the camera is unavailable, a glass status pill next to it says why.
import { lazy, Suspense } from "react";
import type { GestureError } from "@/lib/ui/gesture-toggle";
import { inputModeOf, wantsCamera } from "@/lib/ui/gesture-toggle";
import { t, type Key } from "@/lib/i18n/dictionary";
import type { Lang } from "@/lib/i18n/locales";
import { InputToggle } from "@/components/kiosk/KioskChrome";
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

/** `host` = this toggle also mounts the camera layer; exactly one per page should (the top bar one). */
export function GestureToggle({ lang, host = true }: { lang: Lang; host?: boolean }) {
  const state = useGestures();
  const status =
    state.status === "starting" ? t("gesturesStarting", lang) : state.status === "error" ? t(ERROR_KEY[state.error], lang) : null;

  return (
    <span className="inline-flex items-center gap-2">
      <InputToggle lang={lang} input={inputModeOf(state)} dispatch={(a) => a.type === "input" && toggleGestures()} compact />
      <span role="status" aria-live="polite" className={status ? "kl-status" : "sr-only"} data-state={state.status}>
        {status ?? (state.status === "on" ? t("gesturesHint", lang) : "")}
      </span>
      {host && wantsCamera(state) && (
        <Suspense fallback={null}>
          <GestureLayer privacy={t("gesturesPrivacy", lang)} />
        </Suspense>
      )}
    </span>
  );
}
