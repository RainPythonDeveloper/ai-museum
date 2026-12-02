import { describe, expect, it } from "vitest";
import { gestureToggleReducer, initialGestureToggle, INPUT_MODE_KEY, inputModeOf, storedValue, wantsCamera } from "@/lib/ui/gesture-toggle";

describe("gesture toggle (shared with the kiosk's Gestures ⇄ Touch)", () => {
  it("uses the kiosk's storage key and vocabulary", () => {
    expect(INPUT_MODE_KEY).toBe("kiosk.input");
    expect(storedValue({ status: "on" })).toBe("gestures");
    expect(storedValue({ status: "off" })).toBe("touch");
  });

  it("is touch by default with the camera stopped", () => {
    expect(initialGestureToggle).toEqual({ status: "off" });
    expect(wantsCamera(initialGestureToggle)).toBe(false);
    expect(inputModeOf(initialGestureToggle)).toBe("touch");
  });

  it("turning on asks for the camera, then becomes on when the tracker is ready", () => {
    const starting = gestureToggleReducer(initialGestureToggle, { type: "toggle", supported: true });
    expect(starting).toEqual({ status: "starting" });
    expect(wantsCamera(starting)).toBe(true);
    expect(storedValue(starting)).toBe("gestures");
    expect(gestureToggleReducer(starting, { type: "ready" })).toEqual({ status: "on" });
  });

  it("without camera support it shows the reason instead of starting", () => {
    expect(gestureToggleReducer(initialGestureToggle, { type: "toggle", supported: false })).toEqual({ status: "error", error: "no-camera" });
  });

  it("a denied permission is shown, stops the camera and is not retried on the next page", () => {
    const failed = gestureToggleReducer({ status: "starting" }, { type: "fail", error: "denied" });
    expect(failed).toEqual({ status: "error", error: "denied" });
    expect(wantsCamera(failed)).toBe(false);
    expect(storedValue(failed)).toBe("touch");
    expect(gestureToggleReducer(failed, { type: "toggle", supported: true })).toEqual({ status: "off" });
  });

  it("late tracker events after switching off are ignored", () => {
    expect(gestureToggleReducer(initialGestureToggle, { type: "ready" })).toBe(initialGestureToggle);
    expect(gestureToggleReducer(initialGestureToggle, { type: "fail", error: "busy" })).toBe(initialGestureToggle);
  });

  it("restores a choice made here or on the kiosk; only 'gestures' turns it on", () => {
    expect(gestureToggleReducer(initialGestureToggle, { type: "hydrate", stored: "gestures", supported: true })).toEqual({ status: "starting" });
    expect(gestureToggleReducer(initialGestureToggle, { type: "hydrate", stored: "gestures", supported: false })).toEqual({ status: "error", error: "no-camera" });
    expect(gestureToggleReducer(initialGestureToggle, { type: "hydrate", stored: "touch", supported: true })).toBe(initialGestureToggle);
    expect(gestureToggleReducer(initialGestureToggle, { type: "hydrate", stored: null, supported: true })).toBe(initialGestureToggle);
  });
});
