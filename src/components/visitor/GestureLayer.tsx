"use client";
// Hand control for the visitor site, mounted only while gestures are on (lazy chunk; MediaPipe itself is a
// dynamic import inside recognizer.ts). Reuses the kiosk pieces: useHandTracking (webcam + model loop),
// HandPointer (visionOS-style pinch) and HandCursor. Pinch = click the element under the cursor;
// pinch-drag = drag the cover flow when it started on it, otherwise scroll the page.
import { useCallback, useEffect, useRef, useState } from "react";
import { useMotionValue } from "motion/react";
import { HandPointer, type PointerEvent as HandEvent } from "@/lib/gestures/hand-pointer";
import type { HandFrame } from "@/lib/gestures/interpreter";
import { useHandTracking } from "@/components/kiosk/useHandTracking";
import { HandCursor } from "@/components/kiosk/HandCursor";
import { HOVER_ATTR, PRESS_ATTR } from "@/components/kiosk/kiosk-ui";
import { activeDragger, DRAG_ATTR } from "@/components/visitor/gesture-bus";
import { dispatchGestures } from "@/components/visitor/gesture-store";

const CLICKABLE = "a[href],button:not([disabled]),[role=tab],[role=button],input,select,textarea,summary,label,[data-dwell]";
/** Pinch travel (screen share) after which a pinch is a drag, matching HandPointer's tap tolerance. */
const DRAG_START = 0.035;
const SCROLL_GAIN = 1.4;

type Drag = { mode: "gallery" | "scroll"; startY: number; dragging: boolean; pressed: HTMLElement | null };

function clickableAt(x: number, y: number): HTMLElement | null {
  const hit = document.elementFromPoint(x, y);
  return hit instanceof Element ? hit.closest<HTMLElement>(CLICKABLE) : null;
}

export default function GestureLayer({ privacy }: { privacy: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<HandPointer | null>(null);
  const hovered = useRef<HTMLElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const x = useMotionValue(-200);
  const y = useMotionValue(-200);
  const dwell = useMotionValue(0);
  const [cursor, setCursor] = useState({ visible: false, pinching: false, hovering: false });

  const setHovered = useCallback((el: HTMLElement | null) => {
    if (hovered.current === el) return;
    hovered.current?.removeAttribute(HOVER_ATTR);
    el?.setAttribute(HOVER_ATTR, "");
    hovered.current = el;
    setCursor((c) => (c.hovering === (el !== null) ? c : { ...c, hovering: el !== null }));
  }, []);

  const onEvent = useCallback(
    (e: HandEvent) => {
      const px = "x" in e ? e.x * window.innerWidth : 0;
      const py = "y" in e ? e.y * window.innerHeight : 0;
      switch (e.type) {
        case "hover":
          x.set(px);
          y.set(py);
          if (!drag.current) setHovered(clickableAt(px, py));
          setCursor((c) => (c.visible ? c : { ...c, visible: true }));
          return;
        case "hover-end":
          setHovered(null);
          setCursor({ visible: false, pinching: false, hovering: false });
          return;
        case "pinch-start": {
          const target = document.elementFromPoint(px, py);
          const onGallery = target instanceof Element && target.closest(`[${DRAG_ATTR}]`) && activeDragger();
          const pressed = hovered.current ?? clickableAt(px, py);
          pressed?.setAttribute(PRESS_ATTR, "");
          drag.current = { mode: onGallery ? "gallery" : "scroll", startY: window.scrollY, dragging: false, pressed };
          setCursor((c) => ({ ...c, pinching: true }));
          return;
        }
        case "pinch-move": {
          const d = drag.current;
          if (!d) return;
          if (!d.dragging && Math.hypot(e.dx, e.dy) > DRAG_START) {
            d.dragging = true;
            d.pressed?.removeAttribute(PRESS_ATTR);
            d.pressed = null;
          }
          if (!d.dragging) return;
          if (d.mode === "gallery") activeDragger()?.dragBy(e.dx);
          else window.scrollTo({ top: d.startY - e.dy * window.innerHeight * SCROLL_GAIN, behavior: "instant" });
          return;
        }
        case "pinch-end": {
          const d = drag.current;
          drag.current = null;
          setCursor((c) => ({ ...c, pinching: false }));
          if (!d) return;
          d.pressed?.removeAttribute(PRESS_ATTR);
          if (d.dragging && d.mode === "gallery") activeDragger()?.release(e.dx, e.vx);
          else if (!d.dragging && e.tap && d.pressed?.isConnected) {
            if (d.pressed.matches("input,select,textarea")) d.pressed.focus();
            else d.pressed.click();
          }
          return;
        }
      }
    },
    [x, y, setHovered],
  );

  const onFrame = useCallback(
    (frame: HandFrame | null) => {
      pointer.current ??= new HandPointer();
      for (const e of pointer.current.update(frame)) onEvent(e);
    },
    [onEvent],
  );

  const status = useHandTracking(videoRef, canvasRef, onFrame);

  useEffect(() => {
    if (status.state === "ready") dispatchGestures({ type: "ready" });
    if (status.state === "error") dispatchGestures({ type: "fail", error: status.error });
  }, [status]);

  // Leave no hover/press marks behind when switched off.
  useEffect(
    () => () => {
      hovered.current?.removeAttribute(HOVER_ATTR);
      drag.current?.pressed?.removeAttribute(PRESS_ATTR);
    },
    [],
  );

  return (
    <>
      <figure
        className="kl-cam pointer-events-none fixed bottom-[max(6.5rem,calc(env(safe-area-inset-bottom)+6rem))] left-3 z-[60] w-28 overflow-hidden rounded-2xl sm:left-5 sm:w-36"
        data-ready={status.state === "ready" || undefined}
      >
        <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full -scale-x-100 object-cover" />
        <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full -scale-x-100" />
        <figcaption className="sr-only">{privacy}</figcaption>
      </figure>
      <HandCursor x={x} y={y} visible={cursor.visible} pinching={cursor.pinching} hovering={cursor.hovering} dwell={dwell} />
    </>
  );
}
