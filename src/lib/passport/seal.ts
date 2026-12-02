/**
 * Deterministic passport seals: every exhibit id yields its own Kazakh/Timurid seal (8- or 12-point
 * star, koshkar-muiz ram-horn curls, rosettes, bead or scallop borders) in lapis, turquoise or gold ink.
 * Pure: returns geometry and SVG markup made only from numbers, so it is safe to inline and to draw
 * on a canvas. Deliberately no shanyrak: it is sacred and does not belong on a stamp.
 */

export const SEAL_VIEWBOX = 120;
const C = SEAL_VIEWBOX / 2;

export const SEAL_INKS = ["lapis", "turquoise", "gold"] as const;
export type SealInk = (typeof SEAL_INKS)[number];

/** Darker than the UI palette so a seal reads on sand paper (>= 3:1, WCAG non-text contrast). */
/** Lapis and turquoise carry the tilework; gold is the rarer accent. */
const INK_WHEEL: readonly SealInk[] = ["lapis", "turquoise", "lapis", "turquoise", "gold"];

export const INK_HEX: Record<SealInk, string> = { lapis: "#1d3f72", turquoise: "#0d6b74", gold: "#94681c" };

export interface SealPath {
  d: string;
  fill: boolean;
  width: number;
  opacity: number;
}

export interface SealDesign {
  ink: SealInk;
  /** Hand-pressed tilt in degrees. */
  rotation: number;
  /** Seed for the rough ink edge (feTurbulence). */
  noiseSeed: number;
  points: 8 | 12;
  /** Full seal. */
  paths: SealPath[];
  /** Rings and star only: the faint embossed outline of an empty slot. */
  outline: SealPath[];
}

/** FNV-1a, 32-bit. */
export function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for ornament choices. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (v: number) => Math.round(v * 100) / 100;
const polar = (r: number, deg: number): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [n(C + r * Math.cos(a)), n(C + r * Math.sin(a))];
};
const circle = (r: number, cx = C, cy = C) =>
  `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

function starPath(points: number, outer: number, inner: number, turn = 0): string {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const [x, y] = polar(i % 2 === 0 ? outer : inner, turn + (i * 180) / points);
    d += `${i === 0 ? "M" : "L"}${x} ${y}`;
  }
  return `${d}Z`;
}

/** Transforms a motif drawn pointing up from the origin to a spot on the seal. */
function place(local: [number, number][], baseR: number, deg: number, scale: number): [number, number][] {
  const a = (deg * Math.PI) / 180;
  const [bx, by] = polar(baseR, deg);
  return local.map(([x, y]) => [n(bx + scale * (x * Math.cos(a) - y * Math.sin(a))), n(by + scale * (x * Math.sin(a) + y * Math.cos(a)))]);
}

/**
 * Koshkar-muiz (ram's horn): a short stem that splits into two curls rolling outward.
 * Local units: base at (0,0), tip at y = -10, curls about ±6 wide.
 */
function hornPath(baseR: number, deg: number, scale: number): string {
  const p = place(
    [
      [0, 0], [0, -6],
      [0, -10], [-6, -11], [-6.5, -7], // left curl
      [-6.8, -4], [-3, -4], [-3.2, -7],
      [0, -10], [6, -11], [6.5, -7], // right curl
      [6.8, -4], [3, -4], [3.2, -7],
    ],
    baseR,
    deg,
    scale,
  );
  const pt = (i: number) => `${p[i][0]} ${p[i][1]}`;
  return `M${pt(0)}L${pt(1)}M${pt(1)}C${pt(2)} ${pt(3)} ${pt(4)}C${pt(5)} ${pt(6)} ${pt(7)}M${pt(1)}C${pt(8)} ${pt(9)} ${pt(10)}C${pt(11)} ${pt(12)} ${pt(13)}`;
}

/** Lens-shaped petal from radius r0 to r1 at angle deg. */
function petalPath(r0: number, r1: number, deg: number, width: number): string {
  const mid = (r0 + r1) / 2;
  const half = (Math.atan2(width, mid) * 180) / Math.PI;
  const [x0, y0] = polar(r0, deg);
  const [x1, y1] = polar(r1, deg);
  const [lx, ly] = polar(mid, deg - half);
  const [rx, ry] = polar(mid, deg + half);
  return `M${x0} ${y0}Q${lx} ${ly} ${x1} ${y1}Q${rx} ${ry} ${x0} ${y0}Z`;
}

const stroke = (d: string, width: number, opacity = 1): SealPath => ({ d, fill: false, width, opacity });
const fill = (d: string, opacity = 1): SealPath => ({ d, fill: true, width: 0, opacity });

export function sealDesign(id: string): SealDesign {
  const seed = hashId(id);
  const rand = rng(seed);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(rand() * items.length)];

  const ink = INK_WHEEL[(seed >>> 10) % INK_WHEEL.length];
  const points: 8 | 12 = rand() < 0.65 ? 8 : 12;
  const rotation = n(rand() * 14 - 7);
  const noiseSeed = 1 + (seed % 97);

  const outer = 40;
  // Khatam (two interlaced squares) is the classic Timurid 8-point star; its valleys sit at R·cos45°/cos22.5°.
  const starStyle = points === 8 && rand() < 0.5 ? "squares" : "polygon";
  const inner =
    starStyle === "squares" ? outer * 0.7654 : outer * (points === 8 ? 0.56 + rand() * 0.12 : 0.7 + rand() * 0.08);
  const starTurn = starStyle === "squares" ? 0 : points === 8 ? 22.5 : 15;
  const star = starPath(points, outer, inner, starTurn);

  const paths: SealPath[] = [stroke(circle(56), 3.2), stroke(circle(48.5), 1.2)];

  const border = pick(["beads", "scallops", "teeth"] as const);
  const count = pick([24, 28, 32] as const);
  if (border === "beads") {
    for (let i = 0; i < count; i++) {
      const [x, y] = polar(52.2, (i * 360) / count);
      paths.push(fill(circle(1.5, x, y)));
    }
  } else if (border === "scallops") {
    let d = "";
    for (let i = 0; i < count; i++) {
      const [x0, y0] = polar(49.5, (i * 360) / count);
      const [cx, cy] = polar(55, ((i + 0.5) * 360) / count);
      const [x1, y1] = polar(49.5, ((i + 1) * 360) / count);
      d += `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`;
    }
    paths.push(stroke(d, 1.3));
  } else {
    paths.push(stroke(starPath(count, 54.2, 50, 0), 1.2));
  }

  // The star itself: a tinted body, a strong outline and an inner echo line (girih double line).
  paths.push(fill(star, 0.14));
  if (starStyle === "squares") {
    paths.push(stroke(starPath(4, outer, outer * Math.SQRT1_2, 0), 2.4));
    paths.push(stroke(starPath(4, outer, outer * Math.SQRT1_2, 45), 2.4));
  } else {
    paths.push(stroke(star, 2.4));
  }
  paths.push(stroke(starPath(points, outer * 0.8, inner * 0.8, starTurn), 0.9));

  // Motifs in the valleys between star arms, rising toward the ring.
  const motif = pick(["horns", "horns", "petals", "dots"] as const);
  for (let i = 0; i < points; i++) {
    const deg = starTurn + ((i + 0.5) * 360) / points;
    if (motif === "horns") paths.push(stroke(hornPath(inner + 3, deg, points === 8 ? 1.15 : 0.82), 1.6));
    else if (motif === "petals") paths.push(fill(petalPath(inner + 4, 46.5, deg, points === 8 ? 3.4 : 2.4)));
    else {
      const [x, y] = polar(44, deg);
      paths.push(fill(circle(2.3, x, y)));
    }
  }

  // Centre: a rosette, a horn cross, or a ring with a dot.
  const centre = pick(["rosette", "rosette", "horn-cross", "ring"] as const);
  const core = inner * 0.78;
  if (centre === "rosette") {
    const petals = pick([6, 8] as const);
    for (let i = 0; i < petals; i++) paths.push(fill(petalPath(2.5, core, (i * 360) / petals, core * 0.22)));
    paths.push(fill(circle(2.6)));
  } else if (centre === "horn-cross") {
    for (let i = 0; i < 4; i++) paths.push(stroke(hornPath(2, i * 90 + 45, core / 12), 1.5));
    paths.push(fill(circle(2.2)));
  } else {
    paths.push(stroke(circle(core * 0.62), 1.6));
    paths.push(fill(circle(core * 0.3)));
  }

  const outline = [stroke(circle(56), 1.4), stroke(circle(48.5), 0.8), stroke(star, 1.1)];
  return { ink, rotation, noiseSeed, points, paths, outline };
}

const pathTag = (p: SealPath, color: string) =>
  p.fill
    ? `<path d="${p.d}" fill="${color}"${p.opacity < 1 ? ` fill-opacity="${p.opacity}"` : ""}/>`
    : `<path d="${p.d}" fill="none" stroke="${color}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"${p.opacity < 1 ? ` stroke-opacity="${p.opacity}"` : ""}/>`;

/** Ids are inserted into markup: keep them to [A-Za-z0-9-]. */
export const safeDomId = (raw: string) => raw.replace(/[^A-Za-z0-9-]/g, "");

/**
 * Inner SVG markup of an inked seal (filter + paths) for a 0 0 120 120 viewBox. The filter roughens
 * the edge (displacement) and mottles the ink (alpha from low-frequency noise) like a hand-pressed stamp.
 */
export function inkedSealMarkup(design: SealDesign, filterId: string): string {
  const fid = safeDomId(filterId);
  const color = INK_HEX[design.ink];
  const s = design.noiseSeed;
  return (
    `<defs><filter id="${fid}" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="${s}" result="grain"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="grain" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="rough"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="${s + 7}" result="cloud"/>` +
    `<feColorMatrix in="cloud" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.6 0 0 0 0.15" result="density"/>` +
    `<feComposite in="rough" in2="density" operator="in" result="mottled"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="1" seed="${s + 13}" result="speck"/>` +
    `<feColorMatrix in="speck" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -7 0 0 0 5.2" result="holes"/>` +
    `<feComposite in="mottled" in2="holes" operator="in"/>` +
    `</filter></defs>` +
    `<g filter="url(#${fid})" transform="rotate(${design.rotation} ${C} ${C})">${design.paths.map((p) => pathTag(p, color)).join("")}</g>`
  );
}

/** Standalone SVG document of an inked seal, e.g. to draw on a canvas through an Image. */
export function sealSvgDocument(design: SealDesign, size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${SEAL_VIEWBOX} ${SEAL_VIEWBOX}">${inkedSealMarkup(design, "ink")}</svg>`;
}
