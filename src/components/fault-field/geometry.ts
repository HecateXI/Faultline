/**
 * Fault Field: procedural geometry. Pure and deterministic (seeded), no DOM, no three.js, so the same
 * sculpture can be built as GPU particles (engine.ts) and as a server-rendered SVG still (static-field.tsx).
 *
 * The object is a geological block diagram: a slab of rock-like strata whose top is a gently folded surface,
 * cut diagonally by one dipping fault. The right plate (hanging wall) has dropped and slipped along the
 * fault, so the strata on the front face no longer line up (the logo mark, in three dimensions). Hairline
 * secondary cracks branch from the fault into both plates; at rest they are exactly closed (invisible).
 *
 * World units: x to the right, y up, z toward the viewer. The block is centred on the origin.
 */

export const BLOCK = { width: 3.3, depth: 2.05, thickness: 0.62 } as const;
/** Fault: vertical drop of the right plate, slip along the strike, and the dip (horizontal run per unit depth). */
export const FAULT = { throw: 0.15, slip: 0.03, dipCot: 0.4 } as const;
/**
 * Strata of the front and side faces (depth below the top surface): three bands, like the mark. Fine lines,
 * then a stippled band, then coarse lines. The fault's throw offsets the bands across the fault.
 */
export const STRATA = [
  { from: 0, to: 0.19, gap: 0.019, texture: 'lines' },
  { from: 0.19, to: 0.4, gap: 0.21, texture: 'stipple' },
  { from: 0.4, to: 0.62, gap: 0.044, texture: 'lines' },
] as const;
/** How much of the relief remains in the reconstructed (ordered) layout. */
export const FLAT = 0.16;

/** The canonical frame every rendering projects into (16:10). CSS scales and crops it per breakpoint. */
export const FRAME = { width: 1600, height: 1000 } as const;
export const FRAME_ASPECT = FRAME.width / FRAME.height;

/** Camera of the canonical frame (degrees and world units). Scroll and states move away from it. */
export const CAMERA = { fov: 24, yaw: 30, pitch: 30, distance: 7.0, target: [0.06, -0.52, 0.02] as const, near: 0.1, far: 40 } as const;

/* ------------------------------------------------------------------ random */

/** mulberry32: small, fast, good enough for layout. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Key light: upper left, in front. Shared by the stipple distribution and the shader. */
export const LIGHT = normalize3(-0.5, 0.78, 0.38);

/** Approximately normal (sum of three uniforms), mean 0, sd ~ 0.5. */
const gauss = (r: () => number) => r() + r() + r() - 1.5;

/* ------------------------------------------------------------------ surface and fault */

/** Height of the top surface at (x, z): a gentle fold, a swell and a fine ripple. */
export function surfaceHeight(x: number, z: number): number {
  const fold = 0.15 * Math.sin(x * 0.95 + z * 0.35 + 0.6) * Math.cos(z * 0.8 - 0.2);
  const swell = 0.06 * Math.sin(x * 2.05 - z * 1.3 + 1.1);
  const ripple = 0.014 * Math.sin(x * 5.3 + z * 3.1) * Math.sin(z * 4.2 - x * 1.7);
  return fold + swell + ripple;
}

/** Unit normal of the top surface (finite differences). */
export function surfaceNormal(x: number, z: number): [number, number, number] {
  const e = 0.004;
  const dx = (surfaceHeight(x + e, z) - surfaceHeight(x - e, z)) / (2 * e);
  const dz = (surfaceHeight(x, z + e) - surfaceHeight(x, z - e)) / (2 * e);
  const l = Math.hypot(dx, 1, dz);
  return [-dx / l, 1 / l, -dz / l];
}

/** x of the fault trace on the top surface at depth z (plan view). Runs from front-left to back-right. */
export const faultX = (z: number) => 0.08 - 0.42 * z + 0.07 * Math.sin(z * 2.4 + 0.3);
const faultSlope = (z: number) => -0.42 + 0.168 * Math.cos(z * 2.4 + 0.3);

/** x of the fault plane at depth z, `below` world units under the top surface (the plane dips to the right). */
export const faultPlaneX = (z: number, below: number) => faultX(z) + below * FAULT.dipCot;

/**
 * Signed horizontal distance to the fault plane (positive on the right plate), the plan-view normal pointing
 * to the right plate, and the position along the fault (0 at the front face, 1 at the back face).
 */
export function faultInfo(x: number, z: number, below: number) {
  const s = faultSlope(z);
  const l = Math.hypot(1, s);
  const nx = 1 / l, nz = -s / l;
  const d = (x - faultPlaneX(z, below)) / l;
  const t = (BLOCK.depth / 2 - z) / BLOCK.depth;
  return { d, nx, nz, t };
}

/** Displacement of the right plate: dropped by the throw, slipped toward the front along the strike. */
export const PLATE_SHIFT = (() => {
  const s = faultSlope(0);
  const l = Math.hypot(s, 1);
  return [FAULT.slip * (s / l), -FAULT.throw, FAULT.slip * (1 / l)] as const;
})();

/* ------------------------------------------------------------------ hairline cracks */

export interface CrackSegment { ax: number; az: number; bx: number; bz: number; strength: number }

/** Secondary cracks: jagged polylines branching from the fault into both plates (plan view, top surface). */
export function generateCracks(seed = 7): CrackSegment[] {
  const r = rng(seed);
  const segs: CrackSegment[] = [];
  const W = BLOCK.width / 2 - 0.04, D = BLOCK.depth / 2 - 0.04;
  const grow = (x: number, z: number, angle: number, length: number, strength: number, depth: number) => {
    const steps = 4 + Math.floor(r() * 3);
    const step = length / steps;
    for (let i = 0; i < steps; i++) {
      angle += (r() - 0.5) * 0.9;
      const nx = x + Math.cos(angle) * step, nz = z + Math.sin(angle) * step;
      if (Math.abs(nx) > W || Math.abs(nz) > D) break;
      const st = strength * (1 - (i / steps) * 0.65);
      segs.push({ ax: x, az: z, bx: nx, bz: nz, strength: st });
      if (depth < 1 && i === 1 && r() < 0.55) grow(nx, nz, angle + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.4), length * 0.45, st * 0.8, depth + 1);
      x = nx; z = nz;
    }
  };
  const count = 15;
  for (let k = 0; k < count; k++) {
    const t = 0.05 + (k / (count - 1)) * 0.9 + (r() - 0.5) * 0.04;
    const z = BLOCK.depth / 2 - t * BLOCK.depth;
    const side = k % 2 === 0 ? 1 : -1;
    const x = faultX(z) + side * 0.015;
    const s = faultSlope(z);
    // Leave the fault at 35-70 degrees from its strike, into the chosen plate.
    const strike = Math.atan2(-1, -s); // pointing to the back
    const off = (0.6 + r() * 0.6) * (r() < 0.5 ? 1 : -1);
    const angle = side > 0 ? strike - Math.PI / 2 + off * 0.5 : strike + Math.PI / 2 + off * 0.5;
    grow(x, z, angle, 0.3 + r() * 0.55, 0.65 + r() * 0.35, 0);
  }
  // Isolated hairlines inside both plates, away from the fault: invisible at rest, found only by inspection
  // (the lens, the beam, a pulse). A jittered 4 x 3 layout so the lens finds one wherever it goes.
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -W + 0.25 + ((i + 0.2 + r() * 0.6) / 4) * (2 * W - 0.5);
    const z = -D + 0.2 + ((j + 0.2 + r() * 0.6) / 3) * (2 * D - 0.4);
    if (Math.abs(x - faultX(z)) < 0.28) continue;
    grow(x, z, r() * Math.PI * 2, 0.3 + r() * 0.35, 0.6 + r() * 0.3, 0);
  }
  return segs;
}

/** Cracks farther than this from a particle are ignored (the shader only reacts within ~0.05). */
const CRACK_REACH = 0.12;

/** Uniform-grid index of crack segments, so the nearest-crack query stays cheap at 120k particles. */
export function indexCracks(segs: CrackSegment[]) {
  const cell = 0.25;
  const W = BLOCK.width / 2 + CRACK_REACH, D = BLOCK.depth / 2 + CRACK_REACH;
  const cols = Math.ceil((2 * W) / cell), rows = Math.ceil((2 * D) / cell);
  const buckets: number[][] = Array.from({ length: cols * rows }, () => []);
  const cx = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor((x + W) / cell)));
  const cz = (z: number) => Math.min(rows - 1, Math.max(0, Math.floor((z + D) / cell)));
  segs.forEach((s, i) => {
    const x0 = cx(Math.min(s.ax, s.bx) - CRACK_REACH), x1 = cx(Math.max(s.ax, s.bx) + CRACK_REACH);
    const z0 = cz(Math.min(s.az, s.bz) - CRACK_REACH), z1 = cz(Math.max(s.az, s.bz) + CRACK_REACH);
    for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) buckets[b * cols + a].push(i);
  });
  return { segs, near: (x: number, z: number) => buckets[cz(z) * cols + cx(x)] };
}

/** Distance from (x, z) to the nearest crack, with the unit normal pointing from the crack to the point. */
export function nearestCrack(x: number, z: number, index: ReturnType<typeof indexCracks>) {
  let best = 1e9, bnx = 0, bnz = 0, bs = 0;
  const segs = index.segs;
  const list = index.near(x, z);
  for (let k = 0; k < list.length; k++) {
    const s = segs[list[k]];
    const ex = s.bx - s.ax, ez = s.bz - s.az;
    const len2 = ex * ex + ez * ez || 1e-9;
    let u = ((x - s.ax) * ex + (z - s.az) * ez) / len2;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = s.ax + ex * u, pz = s.az + ez * u;
    const dx = x - px, dz = z - pz;
    const d = Math.hypot(dx, dz);
    if (d < best) {
      best = d;
      // Normal of the segment, oriented toward the point (so both sides separate).
      const l = Math.sqrt(len2);
      let nx = -ez / l, nz = ex / l;
      if (nx * dx + nz * dz < 0) { nx = -nx; nz = -nz; }
      bnx = nx; bnz = nz; bs = s.strength;
    }
  }
  return best > CRACK_REACH ? { d: 9, nx: 0, nz: 0, strength: 0 } : { d: best, nx: bnx, nz: bnz, strength: bs };
}

/* ------------------------------------------------------------------ fragments (Voronoi cells) */

export interface CellSeed { x: number; z: number; side: number; rand: number }

export function generateCells(seed = 11): CellSeed[] {
  const r = rng(seed);
  const cells: CellSeed[] = [];
  const cols = 5, rows = 3;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -BLOCK.width / 2 + ((i + 0.5 + (r() - 0.5) * 0.7) / cols) * BLOCK.width;
    const z = -BLOCK.depth / 2 + ((j + 0.5 + (r() - 0.5) * 0.7) / rows) * BLOCK.depth;
    cells.push({ x, z, side: x > faultX(z) ? 1 : -1, rand: r() });
  }
  return cells;
}

function nearestCell(x: number, z: number, side: number, cells: CellSeed[]): number {
  let best = 1e9, bi = 0;
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    const d = (x - c.x) ** 2 + (z - c.z) ** 2 + (c.side === side ? 0 : 50);
    if (d < best) { best = d; bi = i; }
  }
  return bi;
}

/* ------------------------------------------------------------------ particles */

/** Particle faces. */
export const FACE = { row: 0, stipple: 1, front: 2, side: 3, scarp: 4, edge: 5 } as const;

export interface ParticleBuffers {
  count: number;
  /** Rest position (plates displaced, relief applied). */
  position: Float32Array;
  /** Reconstructed position (plates aligned, relief flattened to FLAT). */
  target: Float32Array;
  normal: Float32Array;
  /** signed distance to fault, fault normal x, z, position along fault (0 front .. 1 back) */
  fault: Float32Array;
  /** distance to nearest hairline crack, crack normal x, z, crack strength (0 = none) */
  crack: Float32Array;
  /** fragment centre xyz, fragment random */
  cell: Float32Array;
  /** face, random seed, tangent axis (0 = x, 1 = z, 2 = y; on the faces 2 = a dot and 3 = a line along y), visibility (1 visible at rest, 0 only when reconstructed) */
  misc: Float32Array;
  /** Spacing to the next particle on the same line (world units; 0 = a dot). Dashes are drawn this long. */
  len: Float32Array;
}

export interface BuildSpec { count: number; rows: number; seed?: number }

/** Share of particles per face. */
const SHARE = { row: 0.47, stipple: 0.11, front: 0.24, side: 0.1, scarp: 0.05, edge: 0.03 };
/** Small tiers: less stipple (it turns to noise when sparse), more to the lines. */
const SHARE_LOW = { row: 0.58, stipple: 0, front: 0.25, side: 0.1, scarp: 0.04, edge: 0.03 };

/**
 * Build the particle sheet. Particles are written in a random order, so drawing only the first N of them
 * is a uniform subset: the engine lowers density at runtime with a draw range, without rebuilding.
 * `yieldEvery` lets the caller spread the work over several tasks (it is awaited every ~6k particles).
 */
export async function buildParticles(spec: BuildSpec, yieldEvery?: () => Promise<void>): Promise<ParticleBuffers> {
  const N = Math.max(1000, Math.floor(spec.count));
  const seed = spec.seed ?? 20261210;
  const r = rng(seed);
  const cracks = indexCracks(generateCracks(seed % 97));
  const cells = generateCells(seed % 89);
  const out: ParticleBuffers = {
    count: N,
    position: new Float32Array(N * 3), target: new Float32Array(N * 3), normal: new Float32Array(N * 3), len: new Float32Array(N),
    fault: new Float32Array(N * 4), crack: new Float32Array(N * 4), cell: new Float32Array(N * 4), misc: new Float32Array(N * 4),
  };
  const cellIndex = new Uint16Array(N);
  // Random permutation of slots.
  const perm = new Uint32Array(N);
  for (let i = 0; i < N; i++) perm[i] = i;
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }

  const { width: W, depth: D, thickness: T } = BLOCK;
  const [sx, sy, sz] = PLATE_SHIFT;
  let k = 0;
  let sinceYield = 0;

  /**
   * Write one particle. (x, y, z) is the pre-displacement position on the intact block; `below` is the depth
   * under the top surface (for the dipping fault plane); `face`, normal and tangent axis describe it.
   */
  const put = async (x: number, y: number, z: number, below: number, face: number, n: readonly [number, number, number], axis: number, flatY: number, len = 0) => {
    if (k >= N) return;
    const fi = faultInfo(x, z, below);
    const side = face === FACE.scarp ? -1 : fi.d >= 0 ? 1 : -1;
    let px = x, py = y, pz = z;
    if (side > 0) { px += sx; py += sy; pz += sz; }
    const visible = side > 0 && below > T - FAULT.throw + 0.004 ? 0 : 1;
    const i = perm[k++];
    out.position[i * 3] = px; out.position[i * 3 + 1] = py; out.position[i * 3 + 2] = pz;
    out.target[i * 3] = x; out.target[i * 3 + 1] = flatY; out.target[i * 3 + 2] = z;
    out.normal[i * 3] = n[0]; out.normal[i * 3 + 1] = n[1]; out.normal[i * 3 + 2] = n[2];
    out.fault[i * 4] = fi.d; out.fault[i * 4 + 1] = fi.nx; out.fault[i * 4 + 2] = fi.nz; out.fault[i * 4 + 3] = fi.t;
    if (face === FACE.row || face === FACE.stipple) {
      const c = nearestCrack(x, z, cracks);
      out.crack[i * 4] = c.d; out.crack[i * 4 + 1] = c.nx; out.crack[i * 4 + 2] = c.nz; out.crack[i * 4 + 3] = c.strength;
    } else {
      out.crack[i * 4] = 9; out.crack[i * 4 + 3] = 0;
    }
    cellIndex[i] = nearestCell(x, z, side, cells);
    out.misc[i * 4] = face; out.misc[i * 4 + 1] = r(); out.misc[i * 4 + 2] = axis; out.misc[i * 4 + 3] = visible;
    out.len[i] = len;
    if (yieldEvery && ++sinceYield >= 6000) { sinceYield = 0; await yieldEvery(); }
  };

  const strataDepths = strataLines();
  const low = N < 40_000;
  const share = low ? SHARE_LOW : SHARE;
  const nRow = Math.floor(N * share.row), nStip = Math.floor(N * share.stipple), nFront = Math.floor(N * share.front), nSide = Math.floor(N * share.side);
  const nEdge = Math.floor(N * share.edge);
  const nScarp = N - nRow - nStip - nFront - nSide - nEdge;

  // 1. Top surface rows (strata lines of the surface), along x.
  const rows = Math.max(8, spec.rows);
  const perRow = nRow / rows;
  for (let j = 0; j < rows; j++) {
    const z0 = -D / 2 + ((j + 0.5) / rows) * D;
    const count = Math.round(perRow * (j + 1)) - Math.round(perRow * j);
    for (let i = 0; i < count; i++) {
      // Stratified with a little jitter: rows read as engraved lines at every density, not as noise.
      const x = -W / 2 + ((i + 0.5 + (r() - 0.5) * 0.6) / count) * W;
      const z = z0 + gauss(r) * (D / rows) * 0.11;
      const y = surfaceHeight(x, z) + gauss(r) * 0.0012;
      await put(x, y, z, 0, FACE.row, surfaceNormal(x, z), 0, surfaceHeight(x, z) * FLAT, W / count);
    }
  }
  // 2. Stipple: tone between the rows, denser on slopes that face away from the light.
  let guard = 0;
  for (let i = 0; i < nStip && guard < nStip * 10; guard++) {
    const x = (r() - 0.5) * W, z = (r() - 0.5) * D;
    const n = surfaceNormal(x, z);
    const lambert = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
    if (r() > Math.pow(1 - lambert, 1.4) * 4.5) continue;
    await put(x, surfaceHeight(x, z), z, 0, FACE.stipple, n, 0, surfaceHeight(x, z) * FLAT);
    i++;
  }
  // 3 + 4. Front face (z = +D/2, along x) and right face (x = +W/2, along z): banded strata.
  const faceSpecs = [
    { n: nFront, face: FACE.front, normal: [0, 0, 1] as const, axis: 0, len: W, at: (u: number) => [-W / 2 + u * W, D / 2] as const },
    { n: nSide, face: FACE.side, normal: [1, 0, 0] as const, axis: 1, len: D, at: (u: number) => [W / 2, -D / 2 + u * D] as const },
  ];
  const lineWeight = strataDepths.reduce((a, l) => a + l.weight, 0);
  for (const f of faceSpecs) {
    const nStippleBand = Math.floor(f.n * (low ? 0.13 : 0.24));
    const nLines = f.n - nStippleBand;
    for (const line of strataDepths) {
      const count = Math.round((nLines * line.weight) / lineWeight);
      for (let i = 0; i < count; i++) {
        const [x, z] = f.at((i + 0.5 + (r() - 0.5) * 0.6) / count);
        const below = line.depth + gauss(r) * 0.0012;
        await put(x, strataY(x, z, below), z, below, f.face, f.normal, f.axis, strataY(x, z, below, FLAT), f.len / count);
      }
    }
    const band = STRATA[1];
    if (low) {
      // Sparse stipple turns into dirt: at low density the band is engraved as evenly dotted lines.
      const lines = 5, per = Math.floor(nStippleBand / lines);
      for (let l = 0; l < lines; l++) {
        const below = band.from + ((l + 0.5) / lines) * (band.to - band.from);
        for (let i = 0; i < per; i++) {
          const [x, z] = f.at((i + 0.5 + (r() - 0.5) * 0.3) / per);
          await put(x, strataY(x, z, below), z, below, f.face, f.normal, 2, strataY(x, z, below, FLAT));
        }
      }
    } else {
      for (let i = 0; i < nStippleBand; i++) {
        const [x, z] = f.at(r());
        const below = band.from + 0.012 + r() * (band.to - band.from - 0.024);
        await put(x, strataY(x, z, below), z, below, f.face, f.normal, 2, strataY(x, z, below, FLAT));
      }
    }
  }
  // 5. Scarp: the exposed face of the left plate along the fault; its top edge is drawn crisp. High tiers
  // stipple the face; low tiers engrave it with hachures (short strokes down the dip), as block diagrams do.
  const scarpLine = (z: number, below: number, axis: number, len: number) => {
    const x = faultPlaneX(z, below) - 0.004;
    const s = faultSlope(z);
    const l = Math.hypot(1, s, FAULT.dipCot);
    return put(x, surfaceHeight(faultX(z), z) - below, z, below, FACE.scarp, [1 / l, FAULT.dipCot / l, -s / l], axis, surfaceHeight(faultX(z), z) * FLAT, len);
  };
  if (low) {
    const nTop = Math.floor(nScarp * 0.34);
    for (let i = 0; i < nTop; i++) await scarpLine(D / 2 - ((i + 0.5 + (r() - 0.5) * 0.5) / nTop) * D, 0, 1, (D * 1.1) / nTop);
    const hachures = 56, per = Math.max(3, Math.floor((nScarp - nTop) / hachures));
    for (let h = 0; h < hachures; h++) {
      const z = D / 2 - ((h + 0.5) / hachures) * D;
      const reach = 0.55 + 0.45 * ((h * 7) % 3) / 2; // alternate long and short strokes
      for (let i = 0; i < per; i++) await scarpLine(z, ((i + 0.5) / per) * FAULT.throw * reach, 3, (FAULT.throw * reach) / per);
    }
  }
  for (let i = 0; !low && i < nScarp; i++) {
    const t = r();
    const z = D / 2 - t * D;
    const lr = r();
    const u = lr < 0.34 ? 0 : Math.min(1, Math.max(0, r() + gauss(r) * 0.02));
    const below = u * FAULT.throw;
    const x = faultPlaneX(z, below) - 0.004;
    const s = faultSlope(z);
    const l = Math.hypot(1, s, FAULT.dipCot);
    await put(x, surfaceHeight(faultX(z), z) - below, z, below, FACE.scarp, [1 / l, FAULT.dipCot / l, -s / l], u === 0 ? 1 : 2, surfaceHeight(faultX(z), z) * FLAT, u === 0 ? (D * 1.1) / (nScarp * 0.34) : 0);
  }
  // 6. Silhouette edges: back and left rims of the top surface, vertical corners.
  const edges: Array<{ w: number; at: (u: number) => [number, number, number, number]; axis: number; normal: readonly [number, number, number] }> = [
    { w: W, axis: 0, normal: [0, 1, 0], at: (u) => { const x = -W / 2 + u * W, z = -D / 2; return [x, surfaceHeight(x, z), z, 0]; } },
    { w: D, axis: 1, normal: [0, 1, 0], at: (u) => { const z = -D / 2 + u * D, x = -W / 2; return [x, surfaceHeight(x, z), z, 0]; } },
    { w: T, axis: 2, normal: [1, 0, 0], at: (u) => { const x = W / 2, z = D / 2, b = u * T; return [x, strataY(x, z, b), z, b]; } },
    { w: T, axis: 2, normal: [0, 0, 1], at: (u) => { const x = -W / 2, z = D / 2, b = u * T; return [x, strataY(x, z, b), z, b]; } },
    { w: T, axis: 2, normal: [1, 0, 0], at: (u) => { const x = W / 2, z = -D / 2, b = u * T; return [x, strataY(x, z, b), z, b]; } },
  ];
  const edgeLen = edges.reduce((a, e) => a + e.w, 0);
  for (const e of edges) {
    const count = Math.round((nEdge * e.w) / edgeLen);
    for (let i = 0; i < count && k < N; i++) {
      const [x, y, z, below] = e.at((i + 0.5 + (r() - 0.5) * 0.6) / count);
      await put(x, y, z, below, FACE.edge, e.normal, e.axis, e.axis === 2 ? strataY(x, z, below, FLAT) : surfaceHeight(x, z) * FLAT, e.w / count);
    }
  }
  // Any rounding remainder: extra stipple.
  while (k < N) {
    const x = (r() - 0.5) * W, z = (r() - 0.5) * D;
    await put(x, surfaceHeight(x, z), z, 0, FACE.stipple, surfaceNormal(x, z), 0, surfaceHeight(x, z) * FLAT);
  }

  // Fragment centres: mean rest position of each cell.
  const sum = new Float64Array(cells.length * 4);
  for (let i = 0; i < N; i++) {
    const c = cellIndex[i];
    sum[c * 4] += out.position[i * 3]; sum[c * 4 + 1] += out.position[i * 3 + 1]; sum[c * 4 + 2] += out.position[i * 3 + 2]; sum[c * 4 + 3] += 1;
  }
  for (let i = 0; i < N; i++) {
    const c = cellIndex[i];
    const n = sum[c * 4 + 3] || 1;
    out.cell[i * 4] = sum[c * 4] / n; out.cell[i * 4 + 1] = sum[c * 4 + 1] / n; out.cell[i * 4 + 2] = sum[c * 4 + 2] / n; out.cell[i * 4 + 3] = cells[c].rand;
  }
  return out;
}

/** y of a stratum line `below` under the top surface; the relief fades with depth. */
export function strataY(x: number, z: number, below: number, relief = 1) {
  return surfaceHeight(x, z) * relief * (1 - (below / BLOCK.thickness) * 0.72) - below;
}

/** All stratum line depths with their relative particle weight (band boundaries are drawn heavier). */
export function strataLines(): Array<{ depth: number; weight: number; boundary: boolean }> {
  const lines: Array<{ depth: number; weight: number; boundary: boolean }> = [];
  for (const layer of STRATA) {
    if (layer.texture === 'stipple') { lines.push({ depth: layer.from, weight: 2.2, boundary: true }); continue; }
    const n = Math.round((layer.to - layer.from) / layer.gap);
    for (let i = 0; i < n; i++) {
      const depth = layer.from + i * ((layer.to - layer.from) / n);
      const boundary = i === 0;
      lines.push({ depth, weight: boundary ? 2.2 : 1, boundary });
    }
  }
  lines.push({ depth: BLOCK.thickness, weight: 2.2, boundary: true });
  return lines;
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/* ------------------------------------------------------------------ camera (shared with the engine) */

/** Camera position for a yaw/pitch/distance around the target (degrees). */
export function cameraPosition(yaw: number = CAMERA.yaw, pitch: number = CAMERA.pitch, distance: number = CAMERA.distance): [number, number, number] {
  const a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180;
  const [tx, ty, tz] = CAMERA.target;
  return [tx + Math.sin(a) * Math.cos(b) * distance, ty + Math.sin(b) * distance, tz + Math.cos(a) * Math.cos(b) * distance];
}

/** Project a world point into the canonical frame (pixels), matching three's PerspectiveCamera + lookAt. */
export function makeProjector() {
  const eye = cameraPosition();
  const [tx, ty, tz] = CAMERA.target;
  // View basis (right-handed, camera looks down -z).
  let zx = eye[0] - tx, zy = eye[1] - ty, zz = eye[2] - tz;
  const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
  // x = up x z
  let xx = 1 * zz - 0 * zy, xy = 0 * zx - 0 * zz, xz = 0 * zy - 1 * zx;
  const xl = Math.hypot(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  const f = 1 / Math.tan(((CAMERA.fov / 2) * Math.PI) / 180);
  return (x: number, y: number, z: number) => {
    const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
    const vx = dx * xx + dy * xy + dz * xz;
    const vy = dx * yx + dy * yy + dz * yz;
    const vz = dx * zx + dy * zy + dz * zz; // negative in front of the camera
    const w = -vz;
    const ndcX = (f / FRAME_ASPECT) * vx / w, ndcY = (f * vy) / w;
    return { x: (ndcX * 0.5 + 0.5) * FRAME.width, y: (0.5 - ndcY * 0.5) * FRAME.height, depth: w };
  };
}

/* ------------------------------------------------------------------ static still (SVG) */

export interface StillPath { d: string; o: number; w: number; kind: 'row' | 'front' | 'side' | 'scarp' | 'edge' | 'dots' }

/**
 * The resting sculpture as SVG polylines in the canonical frame: surface rows broken at the fault, strata
 * on the front and right faces, the scarp. Coordinates are rounded to 0.1 px to keep the markup small.
 */
export function buildStill({ rows = 30, samples = 44 }: { rows?: number; samples?: number } = {}): StillPath[] {
  const project = makeProjector();
  const { width: W, depth: D, thickness: T } = BLOCK;
  const [sx, sy, sz] = PLATE_SHIFT;
  const paths: StillPath[] = [];
  const near = CAMERA.distance - 1.6, far = CAMERA.distance + 1.9;
  const fog = (depth: number) => 1 - Math.min(1, Math.max(0, (depth - near) / (far - near))) * 0.55;
  const fmt = (v: number) => (Math.round(v * 10) / 10).toString();
  const line = (pts: Array<[number, number, number]>, kind: StillPath['kind'], weight: number) => {
    if (pts.length < 2) return;
    let d = '';
    let depth = 0;
    pts.forEach(([x, y, z], i) => {
      const p = project(x, y, z);
      depth += p.depth;
      d += `${i === 0 ? 'M' : 'L'}${fmt(p.x)} ${fmt(p.y)}`;
    });
    paths.push({ d, o: Math.round(fog(depth / pts.length) * 100) / 100, w: weight, kind });
  };
  const shift = (x: number, y: number, z: number, right: boolean): [number, number, number] => (right ? [x + sx, y + sy, z + sz] : [x, y, z]);

  // Surface rows: split at the fault; the right part is displaced.
  for (let j = 0; j < rows; j++) {
    const z = -D / 2 + ((j + 0.5) / rows) * D;
    const fx = faultX(z);
    const left: Array<[number, number, number]> = [], right: Array<[number, number, number]> = [];
    for (let i = 0; i <= samples; i++) {
      const x = -W / 2 + (i / samples) * W;
      if (x < fx) left.push([x, surfaceHeight(x, z), z]);
      else right.push(shift(x, surfaceHeight(x, z), z, true));
    }
    left.push([fx, surfaceHeight(fx, z), z]);
    right.unshift(shift(fx, surfaceHeight(fx, z), z, true));
    line(left, 'row', 1);
    line(right, 'row', 1);
  }
  // Front and right faces: strata lines, and dotted lines through the stippled band.
  const dotted = (() => { const b = STRATA[1]; const out: number[] = []; for (let d = b.from + 0.035; d < b.to - 0.02; d += 0.042) out.push(d); return out; })();
  const faceLines = [...strataLines().map((l) => ({ depth: l.depth, w: l.boundary ? 1.45 : 1, kind: 'front' as const })), ...dotted.map((d) => ({ depth: d, w: 1.3, kind: 'dots' as const }))];
  for (const s of faceLines) {
    const zf = D / 2;
    const fx = faultPlaneX(zf, s.depth);
    const rightOk = s.depth <= T - FAULT.throw + 0.004;
    const left: Array<[number, number, number]> = [], right: Array<[number, number, number]> = [];
    for (let i = 0; i <= samples; i++) {
      const x = -W / 2 + (i / samples) * W;
      const y = strataY(x, zf, s.depth);
      if (x < fx) left.push([x, y, zf]);
      else if (rightOk) right.push(shift(x, y, zf, true));
    }
    left.push([fx, strataY(fx, zf, s.depth), zf]);
    if (rightOk) right.unshift(shift(fx, strataY(fx, zf, s.depth), zf, true));
    line(left, s.kind, s.w);
    line(right, s.kind, s.w);
    if (rightOk) {
      const side: Array<[number, number, number]> = [];
      for (let i = 0; i <= 24; i++) {
        const z = -D / 2 + (i / 24) * D;
        side.push(shift(W / 2, strataY(W / 2, z, s.depth), z, true));
      }
      line(side, s.kind === 'dots' ? 'dots' : 'side', s.w);
    }
  }
  // Scarp: the crisp upper edge, and hachures (short strokes down the dip) on the exposed fault face.
  const scarpPoint = (z: number, below: number): [number, number, number] => [faultPlaneX(z, below) - 0.004, surfaceHeight(faultX(z), z) - below, z];
  const edge: Array<[number, number, number]> = [];
  for (let i = 0; i <= 28; i++) edge.push(scarpPoint(D / 2 - (i / 28) * D, 0));
  line(edge, 'scarp', 1.6);
  const hachures = 56;
  for (let h = 0; h < hachures; h++) {
    const z = D / 2 - ((h + 0.5) / hachures) * D;
    const reach = 0.55 + 0.45 * ((h * 7) % 3) / 2;
    line([scarpPoint(z, 0.004), scarpPoint(z, FAULT.throw * reach)], 'scarp', 0.9);
  }
  // Silhouette: back and left rims of the top surface, vertical corners.
  const rim = (pts: Array<[number, number, number]>) => line(pts, 'edge', 1.35);
  const back: Array<[number, number, number]> = [], backR: Array<[number, number, number]> = [], leftRim: Array<[number, number, number]> = [];
  const fxBack = faultX(-D / 2);
  for (let i = 0; i <= samples; i++) {
    const x = -W / 2 + (i / samples) * W;
    if (x < fxBack) back.push([x, surfaceHeight(x, -D / 2), -D / 2]); else backR.push(shift(x, surfaceHeight(x, -D / 2), -D / 2, true));
  }
  for (let i = 0; i <= 24; i++) { const z = -D / 2 + (i / 24) * D; leftRim.push([-W / 2, surfaceHeight(-W / 2, z), z]); }
  rim(back); rim(backR); rim(leftRim);
  const vertical = (x: number, z: number, right: boolean) => {
    const pts: Array<[number, number, number]> = [];
    const max = right ? T - FAULT.throw : T;
    for (let i = 0; i <= 6; i++) { const b = (i / 6) * max; pts.push(shift(x, strataY(x, z, b), z, right)); }
    rim(pts);
  };
  vertical(-W / 2, D / 2, false); vertical(W / 2, D / 2, true); vertical(W / 2, -D / 2, true);
  return paths;
}
