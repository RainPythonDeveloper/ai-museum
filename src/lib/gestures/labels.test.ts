import { describe, expect, it } from "vitest";
import { LANGS } from "@/lib/i18n/locales";
import { CANNED_GESTURES } from "@/lib/gestures/interpreter";
import { CAMERA_ERROR, GESTURE_NAME, K, LEGEND, TOAST } from "@/lib/gestures/labels";

describe("kiosk labels", () => {
  it("every string exists in kk, ru and en", () => {
    const all = [
      ...Object.values(K),
      ...Object.values(CAMERA_ERROR),
      ...Object.values(TOAST).map((x) => x.text),
      ...Object.values(GESTURE_NAME).map((x) => x.text),
      ...LEGEND.map((x) => x.text),
    ];
    for (const entry of all) for (const lang of LANGS) expect(entry[lang]?.trim()).toBeTruthy();
  });

  it("names every gesture the model can return", () => {
    for (const g of CANNED_GESTURES) expect(GESTURE_NAME[g]).toBeDefined();
  });
});
