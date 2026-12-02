"use client";
import { createElement, useEffect, useState } from "react";

/**
 * Rotatable 3D model with AR (WebXR / Android Scene Viewer / iOS Quick Look via `ios-src`).
 * `<model-viewer>` is a browser-only web component, so it is imported after mount and the
 * element is created with createElement (no JSX typing for custom elements needed).
 */
export function ModelViewer({
  src,
  iosSrc,
  alt,
  arLabel,
}: {
  src: string;
  iosSrc: string | null;
  alt: string;
  arLabel: string;
}) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    import("@google/model-viewer")
      .then(() => alive && setReady(true))
      .catch((error) => console.error("model-viewer failed to load", error));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white/[0.06] ring-1 ring-white/10">
      {ready ? (
        createElement(
          "model-viewer",
          {
            src,
            "ios-src": iosSrc ?? undefined,
            alt,
            "camera-controls": "",
            "auto-rotate": "",
            "touch-action": "pan-y",
            "shadow-intensity": "1",
            exposure: "1.05",
            loading: "lazy",
            ar: "",
            "ar-modes": "webxr scene-viewer quick-look",
            style: { width: "100%", height: "100%", background: "transparent" },
          },
          createElement(
            "button",
            {
              slot: "ar-button",
              type: "button",
              className:
                "absolute right-3 bottom-3 min-h-11 rounded-full bg-[#e9c77a] px-4 text-sm font-semibold text-[#1f1707] shadow-md",
            },
            arLabel,
          ),
        )
      ) : (
        <div
          className="flex h-full items-center justify-center text-sm text-ink-soft"
          role="status"
        >
          <span className="animate-pulse">3D…</span>
        </div>
      )}
    </div>
  );
}
