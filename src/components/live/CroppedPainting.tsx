import { cropToCss, type LivePortrait } from "@/lib/live/portraits";

/** The painting without the scan's frame, filling its parent (used as poster and in the fallback). */
export function CroppedPainting({ portrait, alt = "" }: { portrait: LivePortrait; alt?: string }) {
  const { src, width, height, crop } = portrait.painting;
  return (
    <div className="absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element -- static public asset positioned by its crop */}
      <img src={src} alt={alt} draggable={false} className="absolute max-w-none select-none" style={cropToCss(crop, width, height)} />
    </div>
  );
}
