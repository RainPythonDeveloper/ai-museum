// Circular rotating text badge ("Drag to reveal").
// Adapted from "Spinning Text" by Dillion Verma / Magic UI, found on 21st.dev:
//   https://21st.dev/@dillionverma/components/spinning-text
//   source: https://github.com/magicuidesign/magicui (registry/magicui/spinning-text.tsx)
//   licence: MIT, Copyright (c) Magic UI
// Changes: the `motion` dependency is replaced by Tailwind's `animate-spin` slowed down inline,
// which stops under prefers-reduced-motion, the radius is set in px so the ring fits our badge,
// and the letters use our tokens (--font-inter, lapis ink).
import type { ReactNode } from "react";

type Props = {
  text: string;
  /** Radius of the text ring in px. */
  radius: number;
  /** Seconds per turn. */
  duration?: number;
  className?: string;
  /** Rendered in the middle of the ring (not rotating). */
  children?: ReactNode;
};

export function SpinningText({ text, radius, duration = 16, className = "", children }: Props) {
  const letters = [...`${text.toUpperCase()} • `];
  const size = radius * 2 + 28;
  return (
    <div className={`relative grid place-items-center ${className}`} style={{ width: size, height: size }}>
      <div
        aria-hidden
        className="absolute inset-0 animate-spin motion-reduce:animate-none"
        style={{ animationDuration: `${duration}s` }}
      >
        {letters.map((letter, index) => (
          <span
            key={`${index}-${letter}`}
            className="absolute top-1/2 left-1/2 inline-block font-sans text-[10px] font-medium leading-none"
            style={{
              transform: `translate(-50%, -50%) rotate(${(360 / letters.length) * index}deg) translateY(${-radius}px)`,
              transformOrigin: "center",
            }}
          >
            {letter}
          </span>
        ))}
      </div>
      <span className="sr-only">{text}</span>
      {children}
    </div>
  );
}
