/**
 * Liquid Glass refraction maps (browser only, no React, no three).
 *
 * A glass shape is a rounded rectangle (a capsule when the radius is half the short side) whose rim is a
 * convex bezel: flat in the middle, curving down to the edge over `bezel` px. For every pixel we know:
 *   - the distance to the edge (analytic signed distance of a rounded box),
 *   - the bezel height h(u) = (1 - (1-u)^p)^(1/p), u = 0 at the edge .. 1 where the flat top starts,
 *   - the outward normal (gradient of the distance field),
 *   - the refraction offset: a vertical view ray hitting a surface of slope h'(u) bends by Snell's law
 *     (n = ior); the lateral offset tan(theta - theta_r) * bezel says where the ray lands on the backdrop.
 * The offset points inward (a convex lens samples from nearer its centre), plus a gentle magnification of the
 * whole body. The result is encoded for `feDisplacementMap` (R = x, G = y, 128 = zero) together with the scale
 * that decodes it.
 *
 * Chromatic dispersion: red, green and blue get their own maps whose rim offsets differ by +/- `dispersion`
 * (the bezel bends short wavelengths more). All three sample INWARD, so no channel ever reads outside the
 * shape (which would leave a coloured outline).
 *
 * The height map (alpha = h) feeds `feSpecularLighting`, which lights the curved rim from the key light: the
 * crescent glint on the light-facing edge that makes the material read as a solid, curved object.
 *
 * Maps are smooth, so they are generated at reduced resolution for large shapes (longest side <= MAX_RES) and
 * stretched by feImage. Results are cached by shape (an LRU of CACHE_SIZE entries).
 */

export interface GlassShape {
  /** CSS px */
  width: number;
  height: number;
  /** Corner radius in CSS px (clamped to half the short side; use 9999 for capsules). */
  radius: number;
}

export interface RefractionOptions {
  /** Width of the curved rim in px (clamped to half the short side). */
  bezel: number;
  /** Profile exponent: 2 = circular rim (broad lens), 4 = squircle (lensing concentrated at the edge). */
  profile: number;
  /** Index of refraction (1.33 water .. 1.5 glass). */
  ior: number;
  /** Rim offset multiplier (1 = physical for a bezel as deep as it is wide). */
  strength: number;
  /** Uniform magnification of the body (0.03 = 3 %). */
  magnify: number;
  /** Relative rim offset difference between the colour channels (0 = no dispersion). */
  dispersion: number;
  /** Also produce the height map for the specular pass. */
  height: boolean;
}

export interface RefractionMaps {
  key: string;
  width: number;
  height: number;
  /** Data URLs and decode scales (px) per channel. When dispersion is 0, r and b equal g. */
  r: { href: string; scale: number };
  g: { href: string; scale: number };
  b: { href: string; scale: number };
  /** Height map (alpha) for feSpecularLighting, or null. */
  heightHref: string | null;
  /** Effective bezel width (px) after clamping. */
  bezel: number;
  /** Milliseconds spent generating (for the perf log). */
  ms: number;
}

export const DEFAULT_REFRACTION: RefractionOptions = {
  bezel: 22, profile: 2.6, ior: 1.5, strength: 1, magnify: 0.03, dispersion: 0.09, height: true,
};

const MAX_RES = 512;
const CACHE_SIZE = 24;
const cache = new Map<string, RefractionMaps>();

/** Quantise sizes so tiny layout jitter (sub-pixel, scrollbars) does not regenerate maps. */
const q = (v: number, step = 2) => Math.max(step, Math.round(v / step) * step);

export function mapKey(shape: GlassShape, o: RefractionOptions): string {
  const w = q(shape.width), h = q(shape.height);
  const r = Math.min(shape.radius, w / 2, h / 2);
  return [w, h, Math.round(r), o.bezel, o.profile, o.ior, o.strength, o.magnify, o.dispersion, o.height ? 1 : 0].join(':');
}

/** Get (cached) or generate the maps for a shape. Returns null outside the browser or for degenerate shapes. */
export function getRefractionMaps(shape: GlassShape, options: Partial<RefractionOptions> = {}): RefractionMaps | null {
  if (typeof document === 'undefined') return null;
  const o: RefractionOptions = { ...DEFAULT_REFRACTION, ...options };
  if (shape.width < 8 || shape.height < 8) return null;
  const key = mapKey(shape, o);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const maps = generate(shape, o, key);
  cache.set(key, maps);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  return maps;
}

export function clearRefractionCache() { cache.clear(); }

function generate(shape: GlassShape, o: RefractionOptions, key: string): RefractionMaps {
  const t0 = performance.now();
  const W = q(shape.width), H = q(shape.height);
  const hw = W / 2, hh = H / 2;
  const r = Math.max(0, Math.min(shape.radius, hw, hh));
  const bezel = Math.max(2, Math.min(o.bezel, hw, hh));
  const s = Math.min(1, MAX_RES / Math.max(W, H));
  const cw = Math.max(2, Math.round(W * s)), ch = Math.max(2, Math.round(H * s));
  const n = cw * ch;
  // Per pixel: rim offset (inward, px) and magnification offset, kept separate for the dispersion maps.
  const rimX = new Float32Array(n), rimY = new Float32Array(n), magX = new Float32Array(n), magY = new Float32Array(n);
  const heightA = o.height ? new Uint8ClampedArray(n) : null;
  const P = o.profile, invP = 1 / P;
  const bx = hw - r, by = hh - r; // inner box half-size (the flat sides)

  for (let j = 0; j < ch; j++) {
    const py = (j + 0.5) / s - hh;
    const ay = Math.abs(py);
    for (let i = 0; i < cw; i++) {
      const k = j * cw + i;
      const px = (i + 0.5) / s - hw;
      const ax = Math.abs(px);
      // Signed distance to a rounded box and its gradient (outward normal), analytically.
      const qx = ax - bx, qy = ay - by;
      let dist: number, nx: number, ny: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        dist = l - r; nx = qx / l; ny = qy / l;
      } else if (qx > qy) { dist = qx - r; nx = 1; ny = 0; }
      else { dist = qy - r; nx = 0; ny = 1; }
      if (px < 0) nx = -nx;
      if (py < 0) ny = -ny;
      const t = -dist; // distance inside the shape
      magX[k] = -px * o.magnify; magY[k] = -py * o.magnify;
      if (t < 0) { // outside the rounded corner: clipped by border-radius anyway
        magX[k] = 0; magY[k] = 0;
        if (heightA) heightA[k] = 0;
        continue;
      }
      if (t >= bezel) { if (heightA) heightA[k] = 255; continue; }
      const u = t / bezel;
      const sInv = 1 - u;
      const base = Math.max(1e-5, 1 - Math.pow(sInv, P));
      const h = Math.pow(base, invP);
      // dh/du of the profile; clamped near the edge where it tends to infinity.
      const slope = Math.min(12, Math.pow(base, invP - 1) * Math.pow(sInv, P - 1));
      const theta = Math.atan(slope);
      const thetaR = Math.asin(Math.sin(theta) / o.ior);
      const m = Math.tan(theta - thetaR) * bezel * o.strength;
      // Fade the last half pixel so the very edge is anti-aliased rather than a hard seam.
      const edgeFade = Math.min(1, t * s * 2 + 0.25);
      rimX[k] = -nx * m * edgeFade; rimY[k] = -ny * m * edgeFade;
      if (heightA) heightA[k] = Math.round(255 * h);
    }
  }

  const encode = (rimMul: number): { href: string; scale: number } => {
    let max = 1e-4;
    for (let k = 0; k < n; k++) {
      const x = rimX[k] * rimMul + magX[k], y = rimY[k] * rimMul + magY[k];
      if (Math.abs(x) > max) max = Math.abs(x);
      if (Math.abs(y) > max) max = Math.abs(y);
    }
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(cw, ch);
    const d = img.data;
    for (let k = 0; k < n; k++) {
      const o4 = k * 4;
      d[o4] = Math.round(128 + 127 * (rimX[k] * rimMul + magX[k]) / max);
      d[o4 + 1] = Math.round(128 + 127 * (rimY[k] * rimMul + magY[k]) / max);
      d[o4 + 2] = 128;
      d[o4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // feDisplacementMap: offset = scale * (C/255 - 0.5); C = 128 + 127 k  =>  scale = max * 255 / 127
    return { href: canvas.toDataURL('image/png'), scale: (max * 255) / 127 };
  };

  const g = encode(1);
  const disp = Math.max(0, o.dispersion);
  const rr = disp > 0 ? encode(1 + disp) : g;
  const bb = disp > 0 ? encode(1 - disp) : g;

  let heightHref: string | null = null;
  if (heightA) {
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(cw, ch);
    for (let k = 0; k < n; k++) { img.data[k * 4 + 3] = heightA[k]; }
    ctx.putImageData(img, 0, 0);
    heightHref = canvas.toDataURL('image/png');
  }

  return { key, width: W, height: H, r: rr, g, b: bb, heightHref, bezel, ms: performance.now() - t0 };
}
