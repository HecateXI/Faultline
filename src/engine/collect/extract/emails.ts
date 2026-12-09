import type { FactMention } from '../../types';
import { contextAround } from './util';

const EMAIL = /(?<![\w.+-])[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?![\w-])/gi;
const ASSET_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|bmp|css|js|mjs|json|map|woff2?|ttf|pdf|mp4|webm)$/i;

export function normalizeEmail(raw: string): string | null {
  let s = raw.trim().replace(/^mailto:/i, '').split('?')[0];
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  s = s.split(',')[0].trim().toLowerCase().replace(/[.,;:]+$/, '');
  if (!/^[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) return null;
  if (ASSET_TLD.test(s) || /@\d+x\./.test(s)) return null; // logo@2x.png, sprite@3x.webp
  if (/^[a-f0-9]{24,}@/.test(s)) return null; // sentry-style keys
  return s;
}

export interface EmailInput { text: string; mailtoLinks: Array<{ href: string; text: string; selector?: string }> }

export function extractEmails(input: EmailInput): FactMention[] {
  const out: FactMention[] = [];
  const seen = new Set<string>();
  for (const link of input.mailtoLinks) {
    const normalized = normalizeEmail(link.href);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push({ raw: link.href.replace(/^mailto:/i, '').split('?')[0], normalized, context: (link.text || normalized).slice(0, 120), selector: link.selector, source: 'link' });
  }
  for (const m of input.text.matchAll(EMAIL)) {
    const normalized = normalizeEmail(m[0]);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    const start = m.index ?? 0;
    out.push({ raw: m[0], normalized, context: contextAround(input.text, start, start + m[0].length), source: 'text' });
    if (out.length >= 40) break;
  }
  return out;
}
