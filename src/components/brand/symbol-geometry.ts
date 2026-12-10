/**
 * The Nullora symbol, as numbers. Pure module (no DOM, no React, no three.js): the SVG mark, the favicon
 * generator, the static poster and the particle engine all read the same geometry from here.
 *
 * Idea: a ring of glass (the null, the lens, the instrument) crossed by one aurora ribbon (the light that
 * reveals). The ribbon passes in front of the ring; the ring is cut where it passes, so at 16 px the mark
 * reads as a calm "null" glyph, and at 400 px as a lit glass ring with a curtain of light through it.
 *
 * Space: a 32 x 32 design grid, origin top-left, y down (SVG). `sampleSymbol` converts to a centred,
 * y-up space where the ring radius is 1, which is what WebGL layers want.
 */

export type Vec2 = readonly [number, number];

export interface SymbolCut {
  /** Ring centre and radius (design units). */
  ring: { cx: number; cy: number; r: number; stroke: number };
  /** Ribbon centreline: one cubic Bezier from lower-left to upper-right. */
  ribbon: { p0: Vec2; p1: Vec2; p2: Vec2; p3: Vec2; widthMax: number; widthMin: number };
  /** Clearance between ribbon and ring where they cross (design units, each side). */
  gap: number;
}

const CENTRELINE = { p0: [2.6, 26.2], p1: [13.6, 28.4], p2: [18.4, 3.6], p3: [29.4, 5.8] } as const satisfies Record<string, Vec2>;

/**
 * Two optical sizes. `regular` for 25 px and up (elegant, thinner ring). `small` for 24 px and below
 * (heavier ring and ribbon, wider cuts) so the favicon and nav mark stay crisp.
 */
export const SYMBOL = {
  regular: { ring: { cx: 16, cy: 16, r: 10.4, stroke: 2.4 }, ribbon: { ...CENTRELINE, widthMax: 5.0, widthMin: 0.5 }, gap: 1.45 },
  small: { ring: { cx: 16, cy: 16, r: 10.2, stroke: 3.1 }, ribbon: { ...CENTRELINE, widthMax: 6.0, widthMin: 1.1 }, gap: 1.6 },
} as const satisfies Record<string, SymbolCut>;
export type SymbolCutName = keyof typeof SYMBOL;

/* ------------------------------------------------------------------ curve maths */

export function bezierPoint(c: SymbolCut['ribbon'], t: number): [number, number] {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
  return [a * c.p0[0] + b * c.p1[0] + d * c.p2[0] + e * c.p3[0], a * c.p0[1] + b * c.p1[1] + d * c.p2[1] + e * c.p3[1]];
}

export function bezierTangent(c: SymbolCut['ribbon'], t: number): [number, number] {
  const u = 1 - t;
  return [
    3 * u * u * (c.p1[0] - c.p0[0]) + 6 * u * t * (c.p2[0] - c.p1[0]) + 3 * t * t * (c.p3[0] - c.p2[0]),
    3 * u * u * (c.p1[1] - c.p0[1]) + 6 * u * t * (c.p2[1] - c.p1[1]) + 3 * t * t * (c.p3[1] - c.p2[1]),
  ];
}

/** Ribbon width at t: a curtain that swells in the middle and tapers to fine tails. */
export function ribbonWidth(c: SymbolCut['ribbon'], t: number): number {
  const s = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  return c.widthMin + (c.widthMax - c.widthMin) * Math.pow(s, 0.85);
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);

/** Closed outline of the ribbon as SVG path data (Catmull-Rom through the offset points, as cubics). */
export function ribbonPath(cut: SymbolCut, segments = 32): string {
  const c = cut.ribbon;
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const [x, y] = bezierPoint(c, t);
    const [dx, dy] = bezierTangent(c, t);
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const w = ribbonWidth(c, t) / 2;
    left.push([x + nx * w, y + ny * w]);
    right.push([x - nx * w, y - ny * w]);
  }
  const pts = [...left, ...right.reverse()];
  const n = pts.length;
  let d = `M${fmt(pts[0][0])} ${fmt(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`;
  }
  return `${d}Z`;
}

/** Precise distance from a point to the ribbon centreline (coarse scan + local refinement). */
function ribbonDistanceFine(c: SymbolCut['ribbon'], x: number, y: number): { dist: number; t: number } {
  let best = Infinity, bestT = 0;
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    const [px, py] = bezierPoint(c, t);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < best) { best = d; bestT = t; }
  }
  let step = 1 / 64;
  for (let k = 0; k < 12; k++) {
    step /= 2;
    for (const t of [bestT - step, bestT + step]) {
      if (t < 0 || t > 1) continue;
      const [px, py] = bezierPoint(c, t);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < best) { best = d; bestT = t; }
    }
  }
  return { dist: Math.sqrt(best), t: bestT };
}

/**
 * The ring as filled segments with the cuts already removed (no SVG masks, so the mark needs no ids and
 * renders identically everywhere, including favicons). Each cut edge is a straight segment between the
 * points where the inner and outer edges of the ring meet the ribbon outline grown by `gap`. The ring is
 * thin, so this matches the true offset curve to well under 0.05 design units.
 */
export function ringPath(cut: SymbolCut): string {
  const { cx, cy, r, stroke } = cut.ring;
  const rin = r - stroke / 2, rout = r + stroke / 2;
  const inside = (theta: number, rad: number) => {
    const x = cx + Math.sin(theta) * rad, y = cy - Math.cos(theta) * rad;
    const { dist, t } = ribbonDistanceFine(cut.ribbon, x, y);
    return dist - (ribbonWidth(cut.ribbon, t) / 2 + cut.gap);
  };
  // Find the angular intervals (per radius) that are cut away. Angles clockwise from 12 o'clock.
  const crossings = (rad: number) => {
    const out: Array<{ a: number; b: number }> = [];
    const STEPS = 720;
    let prev = inside(0, rad) < 0;
    let start = prev ? 0 : -1;
    const refine = (lo: number, hi: number) => {
      const sLo = inside(lo, rad) < 0;
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if ((inside(mid, rad) < 0) === sLo) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    };
    for (let i = 1; i <= STEPS; i++) {
      const th = (i / STEPS) * Math.PI * 2;
      const cur = inside(th, rad) < 0;
      if (cur !== prev) {
        const edge = refine(((i - 1) / STEPS) * Math.PI * 2, th);
        if (cur) start = edge; else { out.push({ a: start, b: edge }); start = -1; }
        prev = cur;
      }
    }
    return out;
  };
  const cutsIn = crossings(rin).sort((p, q) => p.a - q.a);
  const cutsOut = crossings(rout).sort((p, q) => p.a - q.a);
  if (cutsIn.length !== cutsOut.length || cutsIn.length === 0) {
    // Degenerate geometry: fall back to a full ring.
    return `M${fmt(cx)} ${fmt(cy - rout)}A${rout} ${rout} 0 1 1 ${fmt(cx - 0.001)} ${fmt(cy - rout)}ZM${fmt(cx)} ${fmt(cy - rin)}A${rin} ${rin} 0 1 0 ${fmt(cx + 0.001)} ${fmt(cy - rin)}Z`;
  }
  const P = (theta: number, rad: number) => `${fmt(cx + Math.sin(theta) * rad)} ${fmt(cy - Math.cos(theta) * rad)}`;
  const TAU = Math.PI * 2;
  let d = '';
  for (let i = 0; i < cutsOut.length; i++) {
    const from = cutsOut[i].b, to = cutsOut[(i + 1) % cutsOut.length].a + (i + 1 === cutsOut.length ? TAU : 0);
    const fromIn = cutsIn[i].b, toIn = cutsIn[(i + 1) % cutsIn.length].a + (i + 1 === cutsIn.length ? TAU : 0);
    const largeOut = to - from > Math.PI ? 1 : 0;
    const largeIn = toIn - fromIn > Math.PI ? 1 : 0;
    d += `M${P(from, rout)}A${fmt(rout)} ${fmt(rout)} 0 ${largeOut} 1 ${P(to, rout)}L${P(toIn, rin)}A${fmt(rin)} ${fmt(rin)} 0 ${largeIn} 0 ${P(fromIn, rin)}Z`;
  }
  return d;
}

/** Precomputed path data for both optical sizes (deterministic: identical on server and client). */
export const SYMBOL_PATHS = {
  regular: { ribbon: ribbonPath(SYMBOL.regular), ring: ringPath(SYMBOL.regular) },
  small: { ribbon: ribbonPath(SYMBOL.small), ring: ringPath(SYMBOL.small) },
} as const;

/** The ribbon centreline as SVG path data (for light travelling along the ribbon: stroke-dashoffset). */
export const RIBBON_CENTRELINE = `M${CENTRELINE.p0.join(' ')}C${CENTRELINE.p1.join(' ')} ${CENTRELINE.p2.join(' ')} ${CENTRELINE.p3.join(' ')}`;

/* ------------------------------------------------------------------ point sampling (particle formations) */

/** Small deterministic PRNG (mulberry32) so a formation is identical on every load. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distance (design units) from a point to the ribbon centreline, and the ribbon half-width there. */
function ribbonDistance(c: SymbolCut['ribbon'], x: number, y: number): { dist: number; half: number } {
  let best = Infinity, bestT = 0;
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const [px, py] = bezierPoint(c, t);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < best) { best = d; bestT = t; }
  }
  return { dist: Math.sqrt(best), half: ribbonWidth(c, bestT) / 2 };
}

export interface SymbolSample {
  /** xyz per point. Centred on the ring, y up, ring radius = 1. z is a gentle curtain bulge (|z| <= 0.18). */
  positions: Float32Array;
  /** 0 = ring, 1 = ribbon. */
  part: Uint8Array;
  /** Ring: angle 0..1 (clockwise from 12 o'clock). Ribbon: position 0..1 from the lower-left tail. */
  along: Float32Array;
  /** Signed position across the stroke, -1..1 (ring: inner..outer; ribbon: one edge..the other). */
  across: Float32Array;
  count: number;
}

/**
 * Sample the symbol as points for particle formations ("particle streams reconnect into the Nullora
 * symbol"). Density is uniform per unit of area, so the ribbon (wider) gets proportionally more points.
 * Points inside the ring cuts are rejected, so the formation keeps the cuts that make the mark legible.
 *
 * `ringShare` overrides the area-based split (0..1). `edgeBias` > 0 pushes points toward stroke edges
 * (crisper silhouettes at low counts).
 */
export function sampleSymbol(count: number, opts: { seed?: number; cut?: SymbolCutName; ringShare?: number; edgeBias?: number } = {}): SymbolSample {
  const cut = SYMBOL[opts.cut ?? 'regular'];
  const rand = mulberry32(opts.seed ?? 20261210);
  const { cx, cy, r, stroke } = cut.ring;
  const ringArea = 2 * Math.PI * r * stroke;
  let ribbonArea = 0;
  for (let i = 0; i < 64; i++) {
    const t = (i + 0.5) / 64;
    const [dx, dy] = bezierTangent(cut.ribbon, t);
    ribbonArea += Math.hypot(dx, dy) / 64 * ribbonWidth(cut.ribbon, t);
  }
  const ringShare = opts.ringShare ?? ringArea / (ringArea + ribbonArea);
  const edgeBias = opts.edgeBias ?? 0.25;
  const positions = new Float32Array(count * 3);
  const part = new Uint8Array(count);
  const along = new Float32Array(count);
  const across = new Float32Array(count);
  // Cumulative arc length table for uniform sampling along the ribbon
  const N = 256;
  const cum = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) {
    const t = (i - 0.5) / N;
    const [dx, dy] = bezierTangent(cut.ribbon, t);
    cum[i] = cum[i - 1] + Math.hypot(dx, dy) * ribbonWidth(cut.ribbon, t) / N;
  }
  const total = cum[N];
  const pickT = (u: number) => {
    const target = u * total;
    let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid; else hi = mid; }
    return (lo + (target - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo])) / N;
  };
  const shape = (v: number) => {
    // v in -1..1; edge bias pushes toward +-1 while keeping the interior filled
    const s = Math.sign(v) * Math.pow(Math.abs(v), 1 - edgeBias * 0.6);
    return s;
  };
  let i = 0, guard = 0;
  while (i < count && guard < count * 20) {
    guard++;
    let x: number, y: number, a: number, k: number, isRibbon: boolean;
    if (rand() < ringShare) {
      a = rand();
      const theta = a * Math.PI * 2;
      k = shape(rand() * 2 - 1);
      const rr = r + k * stroke * 0.5;
      x = cx + Math.sin(theta) * rr;
      y = cy - Math.cos(theta) * rr;
      const { dist, half } = ribbonDistance(cut.ribbon, x, y);
      if (dist < half + cut.gap) continue; // keep the cut
      isRibbon = false;
    } else {
      a = pickT(rand());
      const [px, py] = bezierPoint(cut.ribbon, a);
      const [dx, dy] = bezierTangent(cut.ribbon, a);
      const len = Math.hypot(dx, dy) || 1;
      k = shape(rand() * 2 - 1);
      const w = ribbonWidth(cut.ribbon, a) * 0.5 * k;
      x = px + (-dy / len) * w;
      y = py + (dx / len) * w;
      isRibbon = true;
    }
    positions[i * 3] = (x - cx) / r;
    positions[i * 3 + 1] = -(y - cy) / r;
    positions[i * 3 + 2] = isRibbon ? Math.sin(Math.PI * a) * 0.18 * (0.6 + 0.4 * k) : 0;
    part[i] = isRibbon ? 1 : 0;
    along[i] = a;
    across[i] = k;
    i++;
  }
  return { positions, part, along, across, count: i };
}
