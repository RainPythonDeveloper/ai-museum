import type { Glyph as GlyphName } from "@/lib/gestures/labels";

// Line icons on a 24×24 grid (hand shapes adapted from Lucide, ISC licence). Stroke uses currentColor.
const PALM_FINGERS = [
  "M18 11V6a2 2 0 0 0-4 0",
  "M14 10V4a2 2 0 0 0-4 0v2",
  "M10 10.5V6a2 2 0 0 0-4 0v8",
];
const PALM_BODY = "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15";
/** Open palm outline, also drawn stroke by stroke in the camera placeholder. */
export const PALM_PATHS = [...PALM_FINGERS, PALM_BODY];

const FOLDED_BODY = "M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15";

type Stroke = string | { d: string; t: string };

const PATHS: Record<GlyphName, Stroke[]> = {
  palm: PALM_PATHS,
  point: ["M18 11v-1a2 2 0 0 0-4 0", "M14 10V9a2 2 0 0 0-4 0v1", "M10 9.5V4a2 2 0 0 0-4 0v10", FOLDED_BODY],
  // Index and middle finger spread into a V.
  victory: [
    "M18 11v-1a2 2 0 0 0-4 0",
    { d: "M14 10.5V3.5a2 2 0 0 0-4 0v6", t: "rotate(12 12 11)" },
    { d: "M10 9.5V4a2 2 0 0 0-4 0v10", t: "rotate(-14 8 13)" },
    FOLDED_BODY,
  ],
  loveYou: [
    "M18 11v-1a2 2 0 0 0-4 0",
    "M14 10V9a2 2 0 0 0-4 0v1",
    "M10 9.5V4a2 2 0 0 0-4 0v10",
    "M18 11V6a2 2 0 1 1 4 0v8a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
  ],
  // Closed fist seen from the front: four knuckles, the thumb folded across.
  fist: [
    "M5 14.5V10a2 2 0 0 1 4 0a2 2 0 0 1 4 0a2 2 0 0 1 4 0a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7z",
    "M9 10v2.5M13 10v2.5M17 10v2.5",
    "M5 14.5h7.5a2 2 0 0 0 0-4",
  ],
  thumbUp: [
    "M7 10v12",
    "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z",
  ],
  thumbDown: [
    "M17 14V2",
    "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z",
  ],
  swipe: [],
  none: ["M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6"],
  next: ["M5 12h14", "m13 6 6 6-6 6"],
  prev: ["M19 12H5", "m11 6-6 6 6 6"],
  // Iwan portal: the arch of a Timurid pishtaq.
  open: ["M2 21h20", "M4 21V7l8-4 8 4v14", "M9 21v-6a3 3 0 0 1 6 0v6"],
  grid: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"],
};

export function Glyph({ name, className, strokeWidth = 1.75 }: { name: GlyphName; className?: string; strokeWidth?: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {name === "swipe" ? (
        <>
          <g transform="translate(3.6 7) scale(0.68)">
            {PALM_PATHS.map((d) => (
              <path key={d} d={d} strokeWidth={strokeWidth / 0.68} />
            ))}
          </g>
          <path d="M3 3.5h18M5.5 1.2 3 3.5l2.5 2.3M18.5 1.2 21 3.5l-2.5 2.3" />
        </>
      ) : (
        PATHS[name].map((p) => (typeof p === "string" ? <path key={p} d={p} /> : <path key={p.d} d={p.d} transform={p.t} />))
      )}
    </svg>
  );
}

/** Small UI icons that are not gestures. */
export function UiIcon({ name, className }: { name: "expand" | "lock" | "phone" | "cameraOff" | "chevronUp" | "chevronDown" | "close"; className?: string }) {
  const d: Record<typeof name, string[]> = {
    expand: ["M8 3H5a2 2 0 0 0-2 2v3", "M21 8V5a2 2 0 0 0-2-2h-3", "M3 16v3a2 2 0 0 0 2 2h3", "M16 21h3a2 2 0 0 0 2-2v-3"],
    lock: ["M5 11h14v10H5z", "M8 11V7a4 4 0 0 1 8 0v4"],
    phone: ["M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M11 18h2"],
    cameraOff: [
      "M2 2l20 20",
      "M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h13",
      "M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5",
      "M14.1 14.1a3 3 0 1 1-4.2-4.2",
    ],
    chevronUp: ["m6 15 6-6 6 6"],
    chevronDown: ["m6 9 6 6 6-6"],
    close: ["M18 6 6 18", "m6 6 12 12"],
  };
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" className={className}>
      {d[name].map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  );
}
