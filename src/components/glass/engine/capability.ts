/**
 * Which glass tier this browser and device get. Browser only; every function is safe to call on the server
 * (returns the CSS tier).
 *
 *   css           Tier A: the CSS material recipe (blur, saturate, tint, sheen, rims, thickness, specular,
 *                 edge reflection, drop shadow). Every browser. Safari and Firefox always stay here.
 *   refract       Tier B: + SVG displacement refraction at the curved rim, slight magnification, chromatic
 *                 dispersion. Chromium, capable GPU.
 *   refract-full  Tier B+: + specular lighting of the rim from the key light / the pointer.
 *
 * Refraction needs `backdrop-filter: url(#filter)`. Safari and Firefox parse that value but do not render it
 * (and may drop the whole backdrop-filter), so `CSS.supports` alone cannot be trusted. We test features, not
 * user-agent strings: the value must parse, and the engine must not be one of the two that parse without
 * rendering. WebKit is recognised by its prefixed `-webkit-backdrop-filter` (Blink never shipped the prefix),
 * Gecko by `-moz-` prefixed properties. Anything unknown gets the CSS tier: failure is always "less glass",
 * never "no glass".
 *
 * QA override: `?glass=css|refract|full` (also `?glass=off` = css).
 */

export type GlassTier = 'css' | 'refract' | 'refract-full';

export interface GlassCapability {
  /** The browser can render SVG filters inside backdrop-filter. */
  svgBackdrop: boolean;
  /** The tier the device would get by itself (before the stage reports its quality). */
  tier: GlassTier;
  reason: string;
  override: GlassTier | null;
}

const css = (prop: string, value: string) => {
  try { return typeof CSS !== 'undefined' && CSS.supports(prop, value); } catch { return false; }
};
const media = (q: string) => typeof window !== 'undefined' && window.matchMedia(q).matches;

export function readGlassOverride(search: string): GlassTier | null {
  const v = new URLSearchParams(search).get('glass');
  if (v === 'css' || v === 'off') return 'css';
  if (v === 'refract') return 'refract';
  if (v === 'full' || v === 'refract-full') return 'refract-full';
  return null;
}

/** Can this engine render `backdrop-filter: url(#svg-filter)`? Feature tests only (see header). */
export function supportsSvgBackdrop(): boolean {
  if (typeof window === 'undefined') return false;
  if (!css('backdrop-filter', 'blur(1px) url(#lg)')) return false;
  if (css('-webkit-backdrop-filter', 'blur(1px)')) return false; // WebKit: parses, does not render
  if (css('-moz-appearance', 'none') || css('-moz-orient', 'inline')) return false; // Gecko: same
  return true;
}

/** Accessibility settings that switch glass to its opaque, unrefracted form. */
export function prefersSolidGlass(): boolean {
  return media('(prefers-reduced-transparency: reduce)') || media('(prefers-contrast: more)') || media('(forced-colors: active)');
}

export function detectGlass(): GlassCapability {
  if (typeof window === 'undefined') return { svgBackdrop: false, tier: 'css', reason: 'server', override: null };
  const override = readGlassOverride(location.search);
  const svgBackdrop = supportsSvgBackdrop();
  if (override) return { svgBackdrop, tier: svgBackdrop ? override : 'css', reason: svgBackdrop ? 'override' : 'override ignored: no SVG backdrop filters', override };
  if (!svgBackdrop) return { svgBackdrop, tier: 'css', reason: 'no SVG backdrop filters (Safari/Firefox/old engines)', override };
  if (prefersSolidGlass()) return { svgBackdrop, tier: 'css', reason: 'reduced transparency / more contrast / forced colours', override };
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return { svgBackdrop, tier: 'css', reason: 'data saver', override };
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return { svgBackdrop, tier: 'css', reason: 'low memory', override };
  // Phones and tablets: refraction without the lighting pass (the costliest primitive).
  if (media('(pointer: coarse)')) return { svgBackdrop, tier: 'refract', reason: 'touch device', override };
  return { svgBackdrop, tier: 'refract-full', reason: 'desktop Chromium', override };
}

/**
 * Combine the device tier with the stage's measured quality (the stage knows the GPU and runs the frame-time
 * governor). A weak or software GPU (stage `low`/`static`) gets the CSS tier; `medium` caps at `refract`.
 */
export function tierForStage(device: GlassTier, stageTier: string | null | undefined, override: GlassTier | null): GlassTier {
  if (override || !stageTier) return device;
  if (stageTier === 'low' || stageTier === 'static') return 'css';
  if (stageTier === 'medium' && device === 'refract-full') return 'refract';
  return device;
}
