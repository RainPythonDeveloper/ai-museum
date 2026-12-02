"use client";

// "Bring history to life": the painting fills the stage; dragging a soft brush over it uncovers an
// AI reconstruction that shares its layout, and the depth map lets the image turn slightly with the
// pointer or the phone's tilt. Reference: the Spline "Drag to reveal" statue demo (Joseph Azar).
// Without WebGL it falls back to a before/after slider; with reduced motion the parallax is off.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CroppedPainting } from "@/components/live/CroppedPainting";
import { RevealSlider } from "@/components/live/RevealSlider";
import { SpinningText } from "@/components/live/SpinningText";
import type { PortraitScene } from "@/components/live/portrait-scene";
import { radiusOnScreen } from "@/lib/live/brush";
import { chooseRenderMode, detectWebGL, prefersReducedMotion, type RenderMode } from "@/lib/live/fallback";
import { gyroTilt, pointerTilt } from "@/lib/live/parallax";
import { portraitAspect, type LivePortrait as Portrait } from "@/lib/live/portraits";

export type LivePortraitLabels = {
  dragToReveal: string;
  hint: string;
  healNote: string;
  show: string;
  hide: string;
  painting: string;
  reconstruction: string;
  slider: string;
  imageAlt: string;
};

let detected: RenderMode | null = null;
function detectMode(): RenderMode {
  detected ??= chooseRenderMode({
    webgl: detectWebGL(() => document.createElement("canvas")),
    reducedMotion: prefersReducedMotion(window.matchMedia?.bind(window)),
  });
  return detected;
}
const noSubscribe = () => () => {};

type IOSOrientationEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> };

export function LivePortrait({ portrait, labels, children }: { portrait: Portrait; labels: LivePortraitLabels; children?: ReactNode }) {
  const mode = useSyncExternalStore(noSubscribe, detectMode, () => null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [revealAll, setRevealAll] = useState(false);
  const [slider, setSlider] = useState(50);
  const [painted, setPainted] = useState(false);
  const [healNote, setHealNote] = useState(false);
  const [ring, setRing] = useState<{ x: number; y: number; r: number } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<PortraitScene | null>(null);
  const pointerDown = useRef(false);
  const lastStrokeEnded = useRef(true);
  const gyroAsked = useRef(false);

  const webgl = mode?.renderer === "webgl" && !failed;
  const parallax = Boolean(mode?.parallax);
  const aspect = portraitAspect(portrait);

  useEffect(() => {
    if (!webgl || !canvasRef.current) return;
    let cancelled = false;
    let scene: PortraitScene | null = null;
    import("@/components/live/portrait-scene")
      .then(({ createPortraitScene }) => {
        if (cancelled || !canvasRef.current) return;
        scene = createPortraitScene({
          canvas: canvasRef.current,
          portrait,
          parallax,
          onReady: () => setReady(true),
          onError: (error) => {
            console.error("live portrait: falling back to the slider", error);
            setFailed(true);
          },
        });
        sceneRef.current = scene;
      })
      .catch((error) => {
        console.error("live portrait: falling back to the slider", error);
        setFailed(true);
      });
    const canvas = canvasRef.current;
    const onLost = (e: Event) => {
      e.preventDefault();
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      cancelled = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [webgl, parallax, portrait]);

  useEffect(() => sceneRef.current?.setRevealAll(revealAll), [revealAll, ready]);

  // Parallax: the pointer anywhere on the stage, or the phone's tilt.
  useEffect(() => {
    if (!webgl || !parallax) return;
    const stage = stageRef.current;
    if (!stage) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      sceneRef.current?.setTiltTarget(pointerTilt({ x: e.clientX, y: e.clientY }, stage.getBoundingClientRect()));
    };
    const onLeave = () => sceneRef.current?.setTiltTarget({ x: 0, y: 0 });
    let restBeta: number | null = null;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null) return;
      restBeta ??= e.beta;
      sceneRef.current?.setTiltTarget(gyroTilt(e.beta, e.gamma, restBeta));
    };
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("deviceorientation", onOrient);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("deviceorientation", onOrient);
    };
  }, [webgl, parallax]);

  useEffect(() => {
    if (!healNote) return;
    const id = setTimeout(() => setHealNote(false), 3500);
    return () => clearTimeout(id);
  }, [healNote]);

  const paintFrom = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const scene = sceneRef.current;
      if (!scene) return;
      const r = e.currentTarget.getBoundingClientRect();
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      const hit = scene.paint(at, lastStrokeEnded.current);
      lastStrokeEnded.current = !hit;
      if (hit && !painted) {
        setPainted(true);
        setHealNote(true);
      }
    },
    [painted],
  );

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointerDown.current = true;
    lastStrokeEnded.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    // iOS asks for motion access only from a user gesture.
    const DOE = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : null) as IOSOrientationEvent | null;
    if (parallax && !gyroAsked.current && e.pointerType === "touch" && DOE?.requestPermission) {
      gyroAsked.current = true;
      DOE.requestPermission().catch(() => {});
    }
    paintFrom(e);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const scene = sceneRef.current;
    if (e.pointerType === "mouse" && scene) {
      const r = e.currentTarget.getBoundingClientRect();
      // The rendered portrait is FILL of the canvas height; the ring matches the brush on screen.
      setRing({ x: e.clientX - r.left, y: e.clientY - r.top, r: radiusOnScreen(scene.brush.radius, scene.brush.mask, r.width * 0.94) });
    }
    // A mouse reveals by hovering (the cursor is the brush); touch and pen paint while pressed.
    if (e.pointerType === "mouse" || pointerDown.current) paintFrom(e);
  };

  const endStroke = () => {
    pointerDown.current = false;
    lastStrokeEnded.current = true;
  };

  const revealed = webgl ? revealAll : slider >= 99;
  const toggle = () => {
    if (webgl) setRevealAll((v) => !v);
    else setSlider((v) => (v >= 99 ? 0 : 100));
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={stageRef} className="relative flex min-h-0 flex-1 items-center justify-center px-2 py-3 md:px-10" style={{ containerType: "size" }}>
        <div
          className="relative"
          style={{ width: `min(100cqw, calc(100cqh * ${aspect}))`, height: `min(100cqh, calc(100cqw / ${aspect}))` }}
        >
          {/* Poster until the 3D scene is ready (also what crawlers and no-JS visitors see). */}
          {(!mode || (webgl && !ready)) && (
            <div className="absolute inset-[3%] shadow-[0_30px_60px_-30px_rgba(20,44,82,0.45)]">
              <CroppedPainting portrait={portrait} alt={labels.imageAlt} />
            </div>
          )}
          {webgl && (
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={labels.imageAlt}
              className={`absolute inset-0 h-full w-full touch-none select-none transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"} ${ring ? "cursor-none" : ""}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              onPointerLeave={() => {
                endStroke();
                setRing(null);
              }}
            />
          )}
          {mode && !webgl && (
            <div className="absolute inset-[3%] shadow-[0_30px_60px_-30px_rgba(20,44,82,0.45)]">
              <RevealSlider
                portrait={portrait}
                value={slider}
                onChange={setSlider}
                label={labels.slider}
                paintingLabel={labels.painting}
                reconstructionLabel={labels.reconstruction}
              />
            </div>
          )}
          {ring && (
            <div
              aria-hidden
              className="pointer-events-none absolute rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(20,44,82,0.25)]"
              style={{ width: ring.r * 2, height: ring.r * 2, transform: `translate(${ring.x - ring.r}px, ${ring.y - ring.r}px)`, left: 0, top: 0 }}
            />
          )}

          {/* Circular "Drag to reveal" badge on the portrait's lower-left corner. */}
          <div className="pointer-events-none absolute bottom-[5%] left-[4%] origin-bottom-left scale-[0.8] text-lapis-deep md:left-0 md:-translate-x-1/2 md:scale-100">
            <div className="rounded-full bg-white/55 shadow-[0_10px_30px_-12px_rgba(20,44,82,0.35)] backdrop-blur-md">
              <SpinningText text={labels.dragToReveal} radius={38} duration={18}>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-lapis text-white">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                    <path d="M4 12h16M4 12l4-4M4 12l4 4M20 12l-4-4M20 12l-4 4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </SpinningText>
            </div>
          </div>

          {(webgl || !mode) && (!painted || healNote) && (
            <p
              aria-live="polite"
              className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-[92%] -translate-x-1/2 md:top-[6%] md:bottom-auto md:mb-0 md:max-w-[86%] rounded-full bg-white/65 px-4 py-2 text-center text-[11px] leading-snug text-ink shadow-sm backdrop-blur-md md:text-xs"
            >
              {painted ? labels.healNote : labels.hint}
            </p>
          )}
        </div>
      </div>

      <div className="px-3 pb-3 md:px-10 md:pb-6">
        <div className="mx-auto flex max-w-4xl items-center gap-3 rounded-2xl border border-white/70 bg-white/55 px-4 py-3 shadow-[0_20px_50px_-25px_rgba(20,44,82,0.4)] backdrop-blur-xl md:gap-6 md:px-6 md:py-4">
          <div className="min-w-0 flex-1">{children}</div>
          <button
            type="button"
            onClick={toggle}
            aria-pressed={revealed}
            className="shrink-0 rounded-full bg-lapis px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-white uppercase transition hover:bg-lapis-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-turquoise md:px-5"
          >
            {revealed ? labels.hide : labels.show}
          </button>
        </div>
      </div>
    </div>
  );
}
