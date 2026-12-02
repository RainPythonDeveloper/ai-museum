/**
 * Visitor-site gesture control on/off. Off is the default and means the camera is fully stopped.
 * On asks for the camera; the tracker reports ready or a reason (denied, no camera, …) and the pill
 * shows it. Pure: the component persists `storedValue(state)` to localStorage.
 */

export const GESTURES_KEY = "aim.gestures.v1";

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

export function gestureToggleReducer(state: GestureToggleState, action: GestureToggleAction): GestureToggleState {
  switch (action.type) {
    case "hydrate":
      if (action.stored !== "on") return state;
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
 * What to remember. A failed start is remembered as "off": a visitor who was denied once should not
 * get a permission prompt on every page; they turn it on again when they want to.
 */
export function storedValue(state: GestureToggleState): "on" | "off" {
  return state.status === "starting" || state.status === "on" ? "on" : "off";
}
