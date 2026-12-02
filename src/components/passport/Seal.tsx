"use client";
import { useId, useMemo } from "react";
import { INK_HEX, SEAL_VIEWBOX, inkedSealMarkup, safeDomId, sealDesign } from "@/lib/passport/seal";

/**
 * An exhibit's passport seal. The faint embossed outline is always drawn; the inked seal sits on top
 * and fades in when `inked` turns true, so hydrating the real progress never shifts layout.
 */
export function Seal({ id, inked, className = "" }: { id: string; inked: boolean; className?: string }) {
  const design = useMemo(() => sealDesign(id), [id]);
  const filterId = `seal-${safeDomId(useId())}`;
  const ink = useMemo(() => ({ __html: inkedSealMarkup(design, filterId) }), [design, filterId]);
  return (
    <svg
      viewBox={`0 0 ${SEAL_VIEWBOX} ${SEAL_VIEWBOX}`}
      className={`pp-seal ${className}`}
      data-inked={inked ? "true" : "false"}
      style={{ "--pp-ink": INK_HEX[design.ink] } as React.CSSProperties}
      aria-hidden
      focusable="false"
    >
      <g className="pp-seal__emboss">
        {design.outline.map((p, i) => (
          <g key={i}>
            <path d={p.d} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={p.width} transform="translate(0.7 0.9)" />
            <path d={p.d} fill="none" stroke="#5b544a" strokeOpacity={0.2} strokeWidth={p.width} />
          </g>
        ))}
      </g>
      <g className="pp-seal__ink" dangerouslySetInnerHTML={ink} />
    </svg>
  );
}
