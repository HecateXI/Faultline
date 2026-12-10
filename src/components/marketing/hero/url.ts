/**
 * Address checks and plain-language messages for the hero scanner. Pure (client and server).
 * The client check is deliberately loose: the server normalises the address and decides what may be
 * scanned (network guard, opt-outs, rate limits); its messages are shown as written.
 */
import { BRAND } from '@/lib/brand';

export type LooseUrl = { ok: true; url: string; display: string } | { ok: false; message: string };

export function looseUrl(raw: string): LooseUrl {
  const v = raw.trim();
  if (!v) return { ok: false, message: 'Enter your website address, for example yourbusiness.com.' };
  if (/\s/.test(v)) return { ok: false, message: 'A website address cannot contain spaces. It looks like yourbusiness.com.' };
  if (v.includes('@') && !v.includes('/')) return { ok: false, message: 'That looks like an email address. Enter the address of the website instead.' };
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^/]+:\d+(\/|$)/.test(v);
  const candidate = hasScheme ? v : `https://${v}`;
  let u: URL;
  try { u = new URL(candidate); } catch { return { ok: false, message: 'That does not look like a website address. Try something like yourbusiness.com.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, message: `${BRAND.name} can only scan addresses that start with http:// or https://.` };
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') return { ok: false, message: 'Add the full address including the ending, such as .com or .be.' };
  const display = `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}`;
  return { ok: true, url: candidate, display };
}

/** "You can try again in about 12 minutes." from a Retry-After value in seconds. */
export function waitText(seconds: number | null | undefined): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 90) return 'You can try again in about a minute.';
  if (seconds < 3600) return `You can try again in about ${Math.ceil(seconds / 60)} minutes.`;
  const h = Math.round(seconds / 3600);
  return `You can try again in about ${h} hour${h === 1 ? '' : 's'}.`;
}

/** Fallback wording when a response carries no message of its own. */
export const STATUS_FALLBACK: Record<number, string> = {
  400: 'We could not read that address. Check it and try again.',
  403: `${BRAND.name} cannot scan that address. It only visits public websites, and site owners can opt out.`,
  413: 'That address is too long. Enter just the address of the home page.',
  429: 'Too many scans have been started from here for now. Please try again later, or create a free account.',
};

export const NETWORK_MESSAGE = 'We could not reach the scanner. Check your connection and try again. Nothing was scanned.';
export const SERVER_MESSAGE = 'The scanner is not available right now. Nothing was scanned. Please try again in a few minutes.';
export const CROSS_ORIGIN_MESSAGE = 'Your browser blocked the request. Reload the page and try again.';

export type ScanErrorCode = 'client' | 'invalid_url' | 'invalid_request' | 'forbidden_target' | 'opted_out' | 'forbidden' | 'too_large' | 'rate_limited' | 'network' | 'server';

export interface ScanError { code: ScanErrorCode; message: string; retryAfterSec: number | null }

/** Whether an error is about the address itself (focus the field, mark it invalid). */
export const isFieldError = (code: ScanErrorCode) => code === 'client' || code === 'invalid_url' || code === 'invalid_request' || code === 'forbidden_target' || code === 'too_large';

const KNOWN: ScanErrorCode[] = ['invalid_url', 'invalid_request', 'forbidden_target', 'opted_out', 'forbidden', 'too_large', 'rate_limited'];

/** Map an API error response to what the visitor sees (the API's message is written for visitors). */
export function toScanError(status: number, body: unknown, retryAfter: string | null): ScanError {
  const err = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  const raw = typeof err?.code === 'string' ? err.code : '';
  const code: ScanErrorCode = (KNOWN as string[]).includes(raw) ? (raw as ScanErrorCode) : status >= 500 || status === 0 ? 'server' : status === 429 ? 'rate_limited' : status === 403 ? 'forbidden' : 'invalid_request';
  const apiMessage = typeof err?.message === 'string' && err.message.trim() ? err.message.trim().slice(0, 300) : null;
  let message = code === 'forbidden' ? CROSS_ORIGIN_MESSAGE : apiMessage ?? STATUS_FALLBACK[status] ?? SERVER_MESSAGE;
  if (code === 'server') message = SERVER_MESSAGE;
  const retry = Number(retryAfter);
  const retryAfterSec = Number.isFinite(retry) && retry > 0 ? retry : null;
  if (code === 'rate_limited' && !/try again in about/i.test(message)) {
    const wait = waitText(retryAfterSec);
    if (wait) message = `${message} ${wait}`;
  }
  return { code, message, retryAfterSec };
}
