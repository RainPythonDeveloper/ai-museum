// Loads the MediaPipe Tasks Vision gesture recognizer in the browser.
// Video frames are processed locally in WebAssembly/WebGL; only the wasm runtime and the model file
// are downloaded. No frame ever leaves the device.
import type { GestureRecognizer, GestureRecognizerResult } from "@mediapipe/tasks-vision";
import type { CannedGesture, HandFrame } from "@/lib/gestures/interpreter";
import { CANNED_GESTURES } from "@/lib/gestures/interpreter";

/** Must match the installed `@mediapipe/tasks-vision` (pinned by package-lock.json): JS and wasm ship together. */
export const TASKS_VISION_VERSION = "1.2.3";
export const WASM_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
/** Official Google model (canned gestures: Closed_Fist, Open_Palm, Pointing_Up, Thumb_Up/Down, Victory, ILoveYou). */
export const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";

export type Delegate = "GPU" | "CPU";

/** Creates the recognizer on the GPU, falling back to the CPU when WebGL is unavailable. */
export async function createGestureRecognizer(): Promise<{ recognizer: GestureRecognizer; delegate: Delegate }> {
  const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  let lastError: unknown = null;
  for (const delegate of ["GPU", "CPU"] as const) {
    try {
      const recognizer = await GestureRecognizer.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO",
        numHands: 2, // we track the first hand; asking for two keeps a second visitor's hand from stealing it
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      return { recognizer, delegate };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError ?? new Error("GestureRecognizer could not be created");
}

const isCanned = (s: string): s is CannedGesture => (CANNED_GESTURES as readonly string[]).includes(s);

/** First hand of a result as a mirrored, screen-space frame for the interpreter (null when no hand). */
export function toHandFrame(result: GestureRecognizerResult, t: number): HandFrame | null {
  const hand = result.landmarks[0];
  if (!hand || hand.length < 21) return null;
  const top = result.gestures[0]?.[0];
  const name = top?.categoryName ?? "None";
  return {
    t,
    gesture: isCanned(name) ? name : "None",
    score: top?.score ?? 0,
    wrist: { x: 1 - hand[0].x, y: hand[0].y },
    indexTip: { x: 1 - hand[8].x, y: hand[8].y },
    thumbTip: { x: 1 - hand[4].x, y: hand[4].y },
    scale: Math.hypot(hand[9].x - hand[0].x, hand[9].y - hand[0].y),
  };
}
