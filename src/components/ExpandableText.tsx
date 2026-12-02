"use client";
import { useState } from "react";

/** Long museum text: first paragraphs visible, the rest behind "Read more". */
export function ExpandableText({ text, more, less, previewChars = 650 }: { text: string; more: string; less: string; previewChars?: number }) {
  const [open, setOpen] = useState(false);
  const paragraphs = text.split(/\n{2,}/);
  let shown = paragraphs;
  if (!open) {
    shown = [];
    let total = 0;
    for (const p of paragraphs) {
      shown.push(p);
      total += p.length;
      if (total >= previewChars) break;
    }
  }
  const truncated = shown.length < paragraphs.length;
  return (
    <div>
      <div className="space-y-4 text-[17px] leading-relaxed text-ink">
        {shown.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {(truncated || open) && (
        <button onClick={() => setOpen(!open)} className="mt-4 text-sm font-semibold text-turquoise underline-offset-4 hover:underline">
          {open ? less : more}
        </button>
      )}
    </div>
  );
}
