"use client";
import type { RefObject } from "react";
import type { Lang } from "@/lib/i18n/locales";
import type { InterpreterSnapshot } from "@/lib/gestures/interpreter";
import { CAMERA_ERROR, GESTURE_NAME, K, LEGEND } from "@/lib/gestures/labels";
import type { TrackingStatus } from "@/components/kiosk/useHandTracking";
import { Glyph, PALM_PATHS, UiIcon } from "@/components/kiosk/Glyph";

export type Hud = InterpreterSnapshot & { hand: boolean };

const KEYS: { keys: string[]; label: keyof typeof K }[] = [
  { keys: ["←", "→"], label: "keyExhibits" },
  { keys: ["Enter"], label: "keyStory" },
  { keys: ["Esc"], label: "keyAll" },
  { keys: ["L"], label: "keyLang" },
];

/** Camera preview with the live hand skeleton, current gesture, hold progress and the legend. */
export function CameraPanel({
  lang,
  status,
  hud,
  videoRef,
  canvasRef,
}: {
  lang: Lang;
  status: TrackingStatus;
  hud: Hud;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const name = GESTURE_NAME[hud.gesture];
  const error = status.state === "error" ? status.error : null;

  return (
    <aside className="kiosk-panel fixed right-[1.5vw] bottom-[1.5vw] z-40 w-[var(--panel)] overflow-hidden rounded-[1.75rem] text-white">
      <div className={`relative overflow-hidden ${error ? "" : "aspect-[4/3]"}`}>
        <video
          ref={videoRef}
          muted
          playsInline
          className={`absolute inset-0 h-full w-full -scale-x-100 object-cover ${status.state === "ready" ? "" : "invisible"}`}
        />
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full object-cover" />

        {status.state === "loading" && (
          <div className="kiosk-camera-idle absolute inset-0 flex flex-col items-center justify-center gap-[0.9em] p-4 text-center">
            <svg aria-hidden viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" className="h-[42%] w-[42%]">
              {PALM_PATHS.map((d, i) => (
                <path key={d} d={d} pathLength={1} className="kiosk-draw" style={{ animationDelay: `${i * 0.18}s` }} />
              ))}
            </svg>
            <div>
              <p className="text-[clamp(0.95rem,1vw,1.25rem)] font-semibold">{K.cameraStarting[lang]}</p>
              <p className="mt-1 text-[clamp(0.75rem,0.8vw,1rem)] leading-snug text-white/65">{K.cameraAllow[lang]}</p>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="kiosk-camera-idle relative flex gap-3 p-[clamp(0.9rem,1.1vw,1.4rem)]">
            <span className="grid h-[2.6em] w-[2.6em] shrink-0 place-items-center rounded-full bg-gold/20 text-gold-soft">
              <UiIcon name="cameraOff" className="h-[55%] w-[55%]" />
            </span>
            <div className="min-w-0">
              <p className="text-[clamp(0.95rem,1vw,1.25rem)] leading-snug font-semibold text-gold-soft">{CAMERA_ERROR[error][lang]}</p>
              {(error === "denied" || error === "busy") && (
                <p className="mt-1.5 text-[clamp(0.78rem,0.82vw,1.02rem)] leading-snug text-white/75">{K.cameraFix[lang]}</p>
              )}
            </div>
          </div>
        )}

        {status.state === "ready" && !hud.hand && (
          <p className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-3 pt-8 pb-2.5 text-center text-[clamp(0.8rem,0.85vw,1.05rem)] font-semibold">
            <Glyph name="palm" className="kiosk-breathe h-[1.4em] w-[1.4em] shrink-0" />
            {K.showHand[lang]}
          </p>
        )}
      </div>

      {error ? (
        <div className="px-[clamp(0.9rem,1.1vw,1.4rem)] pt-3 pb-2">
          <p className="text-[clamp(0.82rem,0.88vw,1.1rem)] font-semibold text-turquoise-soft">{K.meanwhile[lang]}</p>
          <ul className="mt-2.5 space-y-2 text-[clamp(0.85rem,0.92vw,1.15rem)]">
            {KEYS.map((k) => (
              <li key={k.label} className="flex items-center gap-3">
                <span className="flex min-w-[4.6em] gap-1.5">
                  {k.keys.map((key) => (
                    <kbd key={key} className="kiosk-key" aria-label={key === "←" ? "Left" : key === "→" ? "Right" : undefined}>
                      {key === "←" || key === "→" ? <Glyph name={key === "←" ? "prev" : "next"} className="h-[1.1em] w-[1.1em]" strokeWidth={2.2} /> : key}
                    </kbd>
                  ))}
                </span>
                <span className="text-white/85">{K[k.label][lang]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 px-[clamp(0.9rem,1.1vw,1.4rem)] pt-3">
            <span className={`grid h-[2.4em] w-[2.4em] shrink-0 place-items-center rounded-full ${hud.gesture === "None" ? "bg-white/10" : "bg-turquoise"}`}>
              <Glyph name={name.icon} className="h-[60%] w-[60%]" />
            </span>
            <span className="min-w-0 flex-1 text-[clamp(0.9rem,0.95vw,1.2rem)] leading-tight font-semibold">{name.text[lang]}</span>
            {status.state === "ready" && <span className="text-[10px] text-white/40 uppercase">{status.delegate}</span>}
          </div>
          <div className="mx-[clamp(0.9rem,1.1vw,1.4rem)] mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/12">
            <div className="h-full origin-left bg-gold transition-transform duration-100" style={{ transform: `scaleX(${hud.holdProgress})` }} />
          </div>
          <p className="px-[clamp(0.9rem,1.1vw,1.4rem)] pt-4 text-[clamp(0.72rem,0.75vw,0.95rem)] font-semibold tracking-[0.16em] text-turquoise-soft uppercase">
            {K.gestures[lang]}
          </p>
          <ul className="space-y-[0.3em] px-[clamp(0.9rem,1.1vw,1.4rem)] pt-2 pb-2 text-[clamp(0.8rem,0.88vw,1.1rem)] leading-snug">
            {LEGEND.map((item) => (
              <li key={item.icon} className="flex items-center gap-3">
                <Glyph name={item.icon} className="h-[2.1em] w-[2.1em] shrink-0 text-gold-soft" strokeWidth={1.5} />
                <span className="text-white/88">{item.text[lang]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-1 flex items-center gap-2 border-t border-white/10 px-[clamp(0.9rem,1.1vw,1.4rem)] py-2.5 text-[clamp(0.68rem,0.72vw,0.9rem)] text-white/55">
        <UiIcon name="lock" className="h-[1.15em] w-[1.15em] shrink-0" />
        {K.privacy[lang]}
      </p>
    </aside>
  );
}
