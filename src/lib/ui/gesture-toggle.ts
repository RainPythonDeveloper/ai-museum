/**
 * Visitor-site gesture control, sharing ONE choice with the kiosk's Gestures ⇄ Touch toggle: same
 * localStorage key and values as Kiosk.tsx (`kiosk.input` = "gestures" | "touch"), so a choice made on the
 * site carries over to /kiosk and back. On the site, touch (camera fully stopped) is the default when
 * nothing is stored. Gestures asks for the camera; the tracker reports ready or a reason (denied, no
 * camera, …) shown next to the toggle. Pure: the component persists `storedValue(state)`.
 */

/** Same key as INPUT_KEY in src/components/kiosk/Kiosk.tsx. */
export const INPUT_MODE_KEY = "kiosk.input";

export type GestureError = "denied" | "no-camera" | "busy" | "insecure" | "model" | "unknown";
export type GestureToggleState =
  | { status: "off" }
  | { status: "starting" }
  | { status: "on" }
  | { status: "error"; error: GestureError };

export type GestureToggleAction =
  | { type: "hydrate"; stored: string | null; supported: boolean }
  | { type: "toggle"; supported: boolean }
  | { type: "ready" }
  | { type: "fail"; error: GestureError };

export const initialGestureToggle: GestureToggleState = { status: "off" };

/** Whether the camera and hand tracker should be mounted. */
export const wantsCamera = (s: GestureToggleState) => s.status === "starting" || s.status === "on";

/** The kiosk's input mode for this state (drives the shared InputToggle). */
export const inputModeOf = (s: GestureToggleState): "gestures" | "touch" => (wantsCamera(s) ? "gestures" : "touch");

export function gestureToggleReducer(state: GestureToggleState, action: GestureToggleAction): GestureToggleState {
  switch (action.type) {
    case "hydrate":
      if (action.stored !== "gestures") return state;
      return action.supported ? { status: "starting" } : { status: "error", error: "no-camera" };
    case "toggle":
      if (state.status !== "off") return { status: "off" };
      return action.supported ? { status: "starting" } : { status: "error", error: "no-camera" };
    case "ready":
      return state.status === "starting" ? { status: "on" } : state;
    case "fail":
      return wantsCamera(state) ? { status: "error", error: action.error } : state;
  }
}

/**
 * What to remember, in the kiosk's vocabulary. A failed start is remembered as "touch": a visitor who was
 * denied once should not get a permission prompt on every page; they switch gestures on again when they want.
 */
export function storedValue(state: GestureToggleState): "gestures" | "touch" {
  return inputModeOf(state);
}
