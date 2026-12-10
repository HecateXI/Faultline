/**
 * Formatting helpers for reports. Pure and isomorphic. Scanned URLs and text are untrusted: these helpers only
 * produce plain strings (React escapes them) and `safeHref` refuses anything that is not http(s).
 */
import { CATEGORY_LABELS, type Category, type Difficulty, type Viewport } from '@/engine/types';

/** Only http(s) URLs may become links; everything else is shown as text. */
export function safeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch { return null; }
}

/** Path for URLs on the scanned host ("/contact"), host + path for anything else. */
export function shortUrl(raw: string | null | undefined, host: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    const path = `${decodeSafe(u.pathname)}${u.search}` || '/';
    if (u.host.toLowerCase() === host.toLowerCase()) return path;
    return `${u.host}${path === '/' ? '' : path}`;
  } catch { return raw; }
}
/** A page as people say it: "Home page" for the root of the scanned site, else its short path. */
export function pageLabel(raw: string | null | undefined, host: string): string {
  const short = shortUrl(raw, host);
  return short === '/' ? 'Home page' : short;
}
export const isHomeLabel = (label: string) => label === 'Home page';
const decodeSafe = (s: string) => { try { return decodeURI(s); } catch { return s; } };

export function truncateMiddle(s: string, max: number): string {
  if (s.length <= max) return s;
  const keep = max - 1;
  return `${s.slice(0, Math.ceil(keep * 0.6))}…${s.slice(s.length - Math.floor(keep * 0.4))}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
/** "10 Dec 2026" (UTC; deterministic on server and client). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "10 Dec 2026, 15:37 UTC" */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${formatDate(iso)}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "17 s", "1 min 32 s" */
export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
}

const nf = new Intl.NumberFormat('en-GB');
export const formatInt = (n: number) => nf.format(Math.round(n));

/** Metric value with unit: ms become seconds above 1 s ("4.57 s"); bytes become KB/MB. */
export function formatMetric(value: number, unit: string): string {
  if (!Number.isFinite(value)) return '';
  const u = unit.trim().toLowerCase();
  if (u === 'ms') return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${formatInt(value)} ms`;
  if (u === 'b' || u === 'bytes') return value >= 1e6 ? `${(value / 1e6).toFixed(1)} MB` : `${formatInt(value / 1000)} KB`;
  if (u === '%') return `${formatInt(value)} %`;
  return `${Number.isInteger(value) ? formatInt(value) : value.toFixed(2)}${unit ? ` ${unit}` : ''}`;
}

export const categoryLabel = (c: string): string => CATEGORY_LABELS[c as Category] ?? c;

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Easy fix', moderate: 'Moderate fix', hard: 'Needs a developer' };
export const DIFFICULTY_HINT: Record<Difficulty, string> = {
  easy: 'Usually a change in the site editor.',
  moderate: 'Takes some care; your web person may need an hour or two.',
  hard: 'Likely needs your web developer or agency.',
};

export const VIEWPORT_LABEL: Record<Viewport, string> = { desktop: 'Desktop', mobile: 'Phone' };
export function viewportWords(v: Viewport | 'both' | null): string {
  if (v === 'both') return 'Phone and desktop';
  if (v === 'desktop') return 'Desktop';
  if (v === 'mobile') return 'Phone';
  return '';
}

/** Plain meaning of an HTTP status for owners. */
export function statusMeaning(status: number | null, error?: string | null): string {
  if (status === null) return error ? 'No answer' : 'No answer';
  if (status >= 200 && status < 300) return 'OK';
  if (status >= 300 && status < 400) return 'Redirect';
  if (status === 401 || status === 403) return 'Refused';
  if (status === 404 || status === 410) return 'Not found';
  if (status === 429) return 'Too many requests';
  if (status >= 500) return 'Server error';
  if (status >= 400) return 'Error';
  return '';
}
export type StatusTone = 'ok' | 'warn' | 'bad' | 'none';
export function statusTone(status: number | null): StatusTone {
  if (status === null) return 'bad';
  if (status < 300) return 'ok';
  if (status < 400) return 'warn';
  return 'bad';
}
