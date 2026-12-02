"use client";
// Shared on/off state of the visitor-site gesture control, so the top-bar pill and the onboarding step
// drive the same camera. The rules live in src/lib/ui/gesture-toggle.ts; this file only wires them to
// localStorage and React (useSyncExternalStore), the same pattern as exhibit/text-size-store.ts.
import { useSyncExternalStore } from "react";
import {
  INPUT_MODE_KEY,
  gestureToggleReducer,
  initialGestureToggle,
  storedValue,
  type GestureToggleAction,
  type GestureToggleState,
} from "@/lib/ui/gesture-toggle";

let state: GestureToggleState = initialGestureToggle;
let hydrated = false;
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return localStorage.getItem(INPUT_MODE_KEY);
  } catch {
    return null;
  }
}

export function dispatchGestures(action: GestureToggleAction) {
  const next = gestureToggleReducer(state, action);
  if (next === state) return;
  state = next;
  try {
    localStorage.setItem(INPUT_MODE_KEY, storedValue(state));
  } catch {
    // private mode: the choice just isn't remembered
  }
  listeners.forEach((l) => l());
}

export function toggleGestures() {
  dispatchGestures({ type: "toggle", supported: true });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!hydrated) {
    hydrated = true;
    queueMicrotask(() => dispatchGestures({ type: "hydrate", stored: read(), supported: true }));
  }
  return () => listeners.delete(listener);
}

export function useGestures(): GestureToggleState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initialGestureToggle,
  );
}
