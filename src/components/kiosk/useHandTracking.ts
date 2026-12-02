"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { GestureRecognizer, GestureRecognizerResult } from "@mediapipe/tasks-vision";
import { createGestureRecognizer, toHandFrame, type Delegate } from "@/lib/gestures/recognizer";
import { drawHands } from "@/lib/gestures/draw";
import type { HandFrame } from "@/lib/gestures/interpreter";
import type { CameraError } from "@/lib/gestures/labels";

export type TrackingStatus =
  | { state: "off" } // touch mode: the camera is not used at all
  | { state: "loading" }
  | { state: "ready"; delegate: Delegate }
  | { state: "error"; error: CameraError };

function cameraError(e: unknown): CameraError {
  const name = e instanceof DOMException || e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no-camera";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unknown";
}

/**
 * Opens the webcam, runs the MediaPipe gesture recognizer on every new video frame (locally),
 * draws the hand skeleton on `canvasRef` and passes the first hand to `onFrame` (null = no hand).
 * With `enabled` false the camera is never opened (and is released when it was running).
 */
export function useHandTracking(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  onFrame: (frame: HandFrame | null) => void,
  enabled = true,
): TrackingStatus {
  const [status, setStatus] = useState<TrackingStatus>({ state: "loading" });
  const onFrameRef = useRef(onFrame);
  useEffect(() => {
    onFrameRef.current = onFrame;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let recognizer: GestureRecognizer | null = null;
    let raf = 0;
    const fail = (error: CameraError, detail?: unknown) => {
      if (detail) console.warn(`[kiosk] ${error}:`, detail);
      if (!cancelled) setStatus({ state: "error", error });
    };

    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setStatus({ state: "loading" }); // switching back from touch mode starts from scratch
      if (!navigator.mediaDevices?.getUserMedia) return fail(window.isSecureContext ? "no-camera" : "insecure");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
          audio: false,
        });
      } catch (e) {
        return fail(cameraError(e), e);
      }
      const video = videoRef.current;
      if (cancelled || !video) return stream.getTracks().forEach((tr) => tr.stop());
      video.srcObject = stream;
      await video.play().catch(() => {}); // muted + playsInline: autoplay is allowed

      try {
        const created = await createGestureRecognizer();
        if (cancelled) return created.recognizer.close();
        recognizer = created.recognizer;
        setStatus({ state: "ready", delegate: created.delegate });
      } catch (e) {
        return fail("model", e);
      }

      let lastVideoTime = -1;
      let lastT = 0;
      let errors = 0;
      const loop = () => {
        raf = requestAnimationFrame(loop);
        if (!recognizer || video.readyState < 2 || video.currentTime === lastVideoTime) return;
        lastVideoTime = video.currentTime;
        const t = Math.max(performance.now(), lastT + 1); // timestamps must strictly increase
        lastT = t;
        let result: GestureRecognizerResult;
        try {
          result = recognizer.recognizeForVideo(video, t);
          errors = 0;
        } catch (e) {
          if (++errors > 30) {
            cancelAnimationFrame(raf);
            fail("model", e);
          }
          return;
        }
        const canvas = canvasRef.current;
        if (canvas) {
          if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth;
          if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx) drawHands(ctx, result.landmarks);
        }
        onFrameRef.current(toHandFrame(result, t));
      };
      loop();
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
      recognizer?.close();
    };
  }, [videoRef, canvasRef, enabled]);

  return enabled ? status : { state: "off" };
}
