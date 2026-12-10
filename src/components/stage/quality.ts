/**
 * Quality tiers, the initial tier heuristic and the frame-time governor. Pure module (no DOM access in the
 * functions below except `readEnvironment`), so the decisions are easy to test and reason about.
 *
 * Tier budgets are shared by every layer: the aurora reads renderScale/octaves, particle layers read
 * `particles` (their TOTAL budget across all particle layers on screen), the glow pass reads `glow`.
 */

export type TierName = 'ultra' | 'high' | 'medium' | 'low' | 'static';

export interface TierSettings {
  name: TierName;
  /** 0 low .. 3 ultra (static = -1). Also exposed as the uQuality uniform. */
  level: number;
  /** Device-pixel-ratio cap for the canvas. */
  dprCap: number;
  /** Resolution scale for full-screen soft effects (aurora field) relative to the canvas. */
  renderScale: number;
  /** Total particle budget for all particle layers together. */
  particles: number;
  /** Glow (bloom) buffer scale relative to the canvas, or false for no glow. */
  glow: false | number;
  /** Noise octaves for procedural fields. */
  octaves: number;
  /** Frame-rate cap (0 = display rate). */
  fpsCap: number;
}

export const TIERS: Record<TierName, TierSettings> = {
  ultra: { name: 'ultra', level: 3, dprCap: 2, renderScale: 0.6, particles: 96_000, glow: 0.5, octaves: 5, fpsCap: 0 },
  high: { name: 'high', level: 2, dprCap: 1.75, renderScale: 0.5, particles: 56_000, glow: 0.5, octaves: 5, fpsCap: 0 },
  medium: { name: 'medium', level: 1, dprCap: 1.5, renderScale: 0.4, particles: 24_000, glow: 0.25, octaves: 4, fpsCap: 60 },
  low: { name: 'low', level: 0, dprCap: 1, renderScale: 0.3, particles: 8_000, glow: false, octaves: 3, fpsCap: 30 },
  static: { name: 'static', level: -1, dprCap: 1, renderScale: 0, particles: 0, glow: false, octaves: 0, fpsCap: 0 },
};
export const TIER_ORDER: TierName[] = ['static', 'low', 'medium', 'high', 'ultra'];

export function lowerTier(t: TierName): TierName {
  const i = TIER_ORDER.indexOf(t);
  return TIER_ORDER[Math.max(0, i - 1)];
}

export interface Environment {
  /** ?quality=ultra|high|medium|low|static */
  override: TierName | null;
  webgl2: boolean;
  /** UNMASKED_RENDERER_WEBGL if available. */
  gpu: string;
  /** navigator.deviceMemory (GB), undefined in Safari/Firefox. */
  memory?: number;
  cores?: number;
  /** CSS px */
  width: number;
  height: number;
  dpr: number;
  coarse: boolean;
  saveData: boolean;
}

/** URL override (?quality=...). Accepts the tier names only. */
export function readOverride(search: string): TierName | null {
  const q = new URLSearchParams(search).get('quality');
  return q && (TIER_ORDER as string[]).includes(q) ? (q as TierName) : null;
}

export function readEnvironment(gpu: string, webgl2: boolean): Environment {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    override: readOverride(location.search),
    webgl2,
    gpu,
    memory: nav.deviceMemory,
    cores: nav.hardwareConcurrency,
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    saveData: !!nav.connection?.saveData,
  };
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic|mesa offscreen/i;
const WEAK_GPU = /mali-4|mali-t[0-7]|adreno \(tm\) [2-5]\d\d|powervr sgx|intel\(r\) hd graphics( [2-5]\d{2,3})?$|gma/i;
const STRONG_GPU = /apple m\d|nvidia|geforce|rtx|radeon rx|radeon pro|arc a\d/i;

/** The starting tier and why. The governor can only lower it afterwards (never raises above this). */
export function chooseTier(env: Environment): { tier: TierName; reason: string } {
  if (env.override) return { tier: env.override, reason: 'url override' };
  if (!env.webgl2) return { tier: 'static', reason: 'no WebGL2' };
  if (env.saveData) return { tier: 'low', reason: 'data saver' };
  if (SOFTWARE_GPU.test(env.gpu)) return { tier: 'low', reason: `software renderer (${env.gpu})` };
  if (WEAK_GPU.test(env.gpu)) return { tier: 'low', reason: `weak GPU (${env.gpu})` };
  const mem = env.memory ?? 8;
  const cores = env.cores ?? 8;
  const mobile = env.coarse && Math.min(env.width, env.height) < 820;
  if (mobile) {
    if (mem <= 3 || cores <= 4) return { tier: 'low', reason: 'small device' };
    return { tier: 'medium', reason: 'phone or tablet' };
  }
  if (mem <= 4 || cores <= 4) return { tier: 'medium', reason: 'modest desktop' };
  // Very large drawing buffers cost more than anything else in a full-screen field.
  const pixels = env.width * env.height * Math.min(env.dpr, 2) ** 2;
  if (STRONG_GPU.test(env.gpu) && cores >= 10 && mem >= 8 && pixels <= 3840 * 2400) return { tier: 'ultra', reason: 'strong desktop' };
  return { tier: 'high', reason: 'desktop' };
}

/**
 * Frame-time governor. Feed it the interval between frames (ms). It ignores a warm-up window after each
 * (re)start, then downgrades one tier when the smoothed interval stays above the budget for long enough.
 * From `low`, a sustained very slow rate drops to `static` (poster only). It never upgrades: a tier that
 * proved too slow once is not retried in the same visit (avoids oscillation).
 */
export class FrameGovernor {
  private ema = 0;
  private frames = 0;
  private slowMs = 0;
  private verySlowMs = 0;
  constructor(private readonly opts = { warmupFrames: 40, budgetMs: 1000 / 40, verySlowMs: 1000 / 20, sustainMs: 1600, sustainStaticMs: 4000 }) {}
  reset() { this.ema = 0; this.frames = 0; this.slowMs = 0; this.verySlowMs = 0; }
  get average() { return this.ema; }
  /** Returns 'down' when the tier should drop, 'static' when even `low` cannot keep up, else null. */
  sample(intervalMs: number, tier: TierName, fpsCap: number): 'down' | 'static' | null {
    // A frame interval above 250 ms is a hitch (tab switch, GC, debugger), not a rate.
    if (intervalMs > 250) return null;
    this.frames++;
    this.ema = this.ema === 0 ? intervalMs : this.ema * 0.92 + intervalMs * 0.08;
    if (this.frames < this.opts.warmupFrames) return null;
    // A deliberate fps cap is not slowness: judge against the cap's own interval.
    const budget = Math.max(this.opts.budgetMs, fpsCap ? 1000 / fpsCap + 6 : 0);
    if (this.ema > budget) this.slowMs += intervalMs; else this.slowMs = Math.max(0, this.slowMs - intervalMs * 2);
    if (this.ema > Math.max(this.opts.verySlowMs, budget * 1.6)) this.verySlowMs += intervalMs; else this.verySlowMs = 0;
    if (tier === 'low' && this.verySlowMs > this.opts.sustainStaticMs) { this.reset(); return 'static'; }
    if (tier !== 'low' && this.slowMs > this.opts.sustainMs) { this.reset(); return 'down'; }
    return null;
  }
}
