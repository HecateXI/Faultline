/**
 * Quality tiers. Chosen once at start from the device (cores, memory, viewport, pointer, renderer) and then
 * lowered at runtime by the frame-time probe in engine.ts (it draws a subset at once, then rebuilds the
 * particles for the lower tier in the background and swaps them in, so lines stay continuous).
 * Static = no WebGL: the server-rendered SVG still stays.
 */

export type TierName = 'xl' | 'l' | 'm' | 's';
export type TierChoice = TierName | 'static';

export interface Tier {
  /** Particles generated (and drawn at most). */
  count: number;
  /** Surface rows (strata lines on the top surface). */
  rows: number;
  /** devicePixelRatio cap. */
  dpr: number;
  /** Dash size multiplier (fewer, slightly larger points on small tiers). */
  size: number;
}

export const TIERS: Record<TierName, Tier> = {
  xl: { count: 120_000, rows: 46, dpr: 1.75, size: 1 },
  l: { count: 64_000, rows: 42, dpr: 1.75, size: 1.05 },
  m: { count: 28_000, rows: 34, dpr: 1.5, size: 1.2 },
  s: { count: 12_000, rows: 26, dpr: 1.5, size: 1.35 },
};

export const TIER_ORDER: TierName[] = ['xl', 'l', 'm', 's'];
export const lowerTier = (t: TierName): TierName | null => TIER_ORDER[TIER_ORDER.indexOf(t) + 1] ?? null;

export interface DeviceHints {
  cores: number;
  memory: number;
  width: number;
  coarse: boolean;
  saveData: boolean;
  software: boolean;
}

export function readDeviceHints(): DeviceHints {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    cores: nav.hardwareConcurrency || 4,
    memory: nav.deviceMemory || 4,
    width: window.innerWidth,
    coarse: window.matchMedia('(pointer: coarse)').matches,
    saveData: !!nav.connection?.saveData,
    software: false,
  };
}

/** Starting tier for this device. Save-Data keeps the still. */
export function chooseTier(h: DeviceHints): TierChoice {
  if (h.saveData) return 'static';
  if (h.software) return 's';
  if (h.width < 768 || (h.coarse && h.width < 1024)) return 's';
  if (h.memory <= 2 || h.cores <= 2) return 's';
  if (h.width < 1100 || h.cores < 4 || h.memory < 4) return 'm';
  if (h.cores >= 8 && h.memory >= 8 && h.width >= 1280) return 'xl';
  return 'l';
}

/** Renderer strings of software rasterisers: start low and never climb. */
export const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i;
