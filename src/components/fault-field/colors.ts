/**
 * Read the Fault Field palette from CSS custom properties (globals.css), so the canvas matches the theme of
 * the element it sits in (a `data-theme` scope or the page). Values are resolved through a 1x1 2D canvas,
 * which understands every CSS colour syntax (hex, rgb(), color-mix(), oklab()).
 */

export type RGB = [number, number, number];
export type RGBA = [number, number, number, number];

export interface FieldColors {
  /** Particle ink (rgb 0-1, alpha 0-1). */
  ink: RGBA;
  steel: RGB;
  beam: RGB;
  fracture: RGB;
  hot: RGB;
  spectral: [RGB, RGB, RGB, RGB, RGB];
  /** critical, high, medium, low */
  severity: [RGB, RGB, RGB, RGB];
  bg: RGB;
  dark: boolean;
}

let probe: CanvasRenderingContext2D | null = null;

function parse(value: string, fallback: RGBA): RGBA {
  const v = value.trim();
  if (!v) return fallback;
  if (!probe) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    probe = c.getContext('2d', { willReadFrequently: true });
  }
  if (!probe) return fallback;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000000';
  probe.fillStyle = v;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255];
}

const rgb = (c: RGBA): RGB => [c[0], c[1], c[2]];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const luminance = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Resolve the palette for `el` (its own or inherited `data-theme`). */
export function readFieldColors(el: Element): FieldColors {
  const cs = getComputedStyle(el);
  const get = (name: string, fallback: RGBA) => parse(cs.getPropertyValue(name), fallback);
  const bg = rgb(get('--bg', [0.95, 0.94, 0.91, 1]));
  const dark = luminance(bg) < 0.35;
  const ink = get('--field-ink', dark ? [0.93, 0.92, 0.89, 0.7] : [0.07, 0.08, 0.09, 0.72]);
  const beamFill = rgb(get('--beam', [0.1, 0.86, 0.92, 1]));
  const beamInk = rgb(get('--accent-text', [0, 0.41, 0.48, 1]));
  // On paper a bright cyan dot disappears (1.5:1); deepen it toward the beam ink so the beam reads.
  const beam = dark ? beamFill : mix(beamFill, beamInk, 0.62);
  const spectral = [1, 2, 3, 4, 5].map((i) => {
    const s = rgb(get(`--spectral-${i}`, [1, 1, 1, 1]));
    // Dispersion stays a tint: limited saturation, and deepened on paper for contrast.
    return dark ? mix(s, ink.slice(0, 3) as RGB, 0.18) : mix(s, [0.12, 0.12, 0.14], 0.32);
  }) as FieldColors['spectral'];
  const sev = (['--critical', '--high', '--medium', '--low'] as const).map((n) => rgb(get(n, [0.77, 0.16, 0.11, 1]))) as FieldColors['severity'];
  return {
    ink: [ink[0], ink[1], ink[2], ink[3] || 0.7],
    steel: rgb(get('--steel', [0.54, 0.57, 0.61, 1])),
    beam,
    fracture: rgb(get('--fracture', dark ? [0.93, 0.92, 0.89, 1] : [0.07, 0.08, 0.09, 1])),
    hot: rgb(get('--fracture-hot', [0.77, 0.16, 0.11, 1])),
    spectral,
    severity: sev,
    bg,
    dark,
  };
}
