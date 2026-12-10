/**
 * White-label presentation for reports (plans with whiteLabelReports). Pure functions, no I/O.
 *
 * An organisation may choose any accent colour, so it is never used as-is for text: we derive a text colour that
 * reaches at least 4.5:1 on the report's paper (light) and graphite (dark) backgrounds, and pick black or white
 * for text placed on the accent fill, whichever contrasts more. Only a validated #rrggbb value ever reaches CSS.
 */
import type { OrgBranding } from '@/db/schema';
import { BRAND } from '@/lib/brand';
import { PLANS, type PlanId } from '@/lib/plans';
import type { ReportBrand, ReportCapabilities, ReportOrg } from './types';

type Rgb = [number, number, number];

/** "#abc" / "#aabbcc" (any case) -> "#aabbcc"; anything else -> null. */
export function normalizeHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return `#${h.toLowerCase()}`;
}

const toRgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const toHex = (c: Rgb): string => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const lin = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminance = (hex: string): number => { const [r, g, b] = toRgb(hex); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
export function contrast(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const mix = (a: string, b: string, t: number): string => { const x = toRgb(a), y = toRgb(b); return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as Rgb); };

/** Move `color` toward `toward` until it reaches `min` contrast against every background (or arrives). */
function ensureContrast(color: string, backgrounds: string[], toward: string, min: number): string {
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const c = mix(color, toward, t);
    if (backgrounds.every((bg) => contrast(c, bg) >= min)) return c;
  }
  return toward;
}

/* The report's own surfaces (globals.css). Paper: bg, surface, surface-2. Graphite: bg, surface, surface-2. */
const PAPER = ['#f2efe9', '#faf8f4', '#eae6de'];
const GRAPHITE = ['#0e0f11', '#141518', '#1b1c20'];

export interface AccentVars { accent: string; on: string; textLight: string; textDark: string; softLight: string; softDark: string }

export function accentVars(hex: string): AccentVars {
  const on = contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#0b0c0d' : '#ffffff';
  return {
    accent: hex,
    on,
    textLight: ensureContrast(hex, PAPER, '#000000', 4.6),
    textDark: ensureContrast(hex, GRAPHITE, '#ffffff', 4.6),
    softLight: mix('#faf8f4', hex, 0.14),
    softDark: mix('#141518', hex, 0.2),
  };
}

export function capabilitiesFor(org: ReportOrg | null): ReportCapabilities {
  const plan = org ? PLANS[org.plan as PlanId] : null;
  return { pdfExport: !!plan?.pdfExport, whiteLabel: !!plan?.whiteLabelReports };
}

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
};

/** Our brand for free and non-white-label reports; the organisation's name, accent and footer otherwise. */
export function resolveBrand(org: ReportOrg | null, branding: OrgBranding | null): ReportBrand {
  if (!org || !capabilitiesFor(org).whiteLabel) return { mode: 'product', name: BRAND.name, accent: null, footer: null };
  return {
    mode: 'white-label',
    name: clean(branding?.displayName, 80) ?? clean(org.name, 80) ?? 'Website report',
    accent: normalizeHex(branding?.accentColor),
    footer: clean(branding?.reportFooter, 400),
  };
}
