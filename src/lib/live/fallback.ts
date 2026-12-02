// Which viewer the visitor gets: the WebGL depth portrait, or a CSS before/after slider.

export type RenderMode = { renderer: "webgl" | "slider"; parallax: boolean };

type CanvasLike = { getContext(id: string, options?: unknown): unknown };

/** True when a WebGL context can actually be created (not just when the API exists). */
export function detectWebGL(createCanvas: () => CanvasLike | null): boolean {
  try {
    const canvas = createCanvas();
    if (!canvas) return false;
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** True when the visitor asked the OS to reduce motion. Without matchMedia (SSR, old browsers): false. */
export function prefersReducedMotion(matchMedia?: (query: string) => { matches: boolean }): boolean {
  try {
    return Boolean(matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

/** Reduced motion keeps the reveal (it follows the visitor's own finger) but drops the parallax. */
export function chooseRenderMode(env: { webgl: boolean; reducedMotion: boolean }): RenderMode {
  if (!env.webgl) return { renderer: "slider", parallax: false };
  return { renderer: "webgl", parallax: !env.reducedMotion };
}

/** Slider position (0–100 %) from a pointer x on the slider, clamped. */
export function sliderPercent(clientX: number, left: number, width: number): number {
  if (width <= 0) return 50;
  return Math.max(0, Math.min(100, ((clientX - left) / width) * 100));
}
