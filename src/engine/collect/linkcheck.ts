import type { LinkCheck } from '../types';
import type { NetworkGuard } from '../safety/guard';
import { guardedRequest, type GuardedResponse } from '../safety/http';
import type { HostLimiter } from './limiter';
import { registrableDomain } from './urls';

export interface LinkTarget {
  url: string;
  kind: LinkCheck['kind'];
  internal: boolean;
  sources: LinkCheck['sources'];
}

/** Sites that answer automated requests with login walls, 999s or 403s whatever the URL: never judged. */
const BOT_PROTECTED_HOST = /(^|\.)(linkedin\.com|lnkd\.in|facebook\.com|fb\.com|fb\.me|instagram\.com|x\.com|twitter\.com|t\.co|tiktok\.com|threads\.net)$/i;

export function isBotProtectedHost(url: string): boolean {
  try { return BOT_PROTECTED_HOST.test(new URL(url).hostname.replace(/\.$/, '')); } catch { return false; }
}

/**
 * At most this many links to one external site (registrable domain, or the IP for IP hosts; subdomains and
 * ports count together) are checked per scan. A hostile page listing thousands of links to a third party must
 * not turn the scanner into a request generator aimed at it; the rest are reported as not checked.
 */
export const MAX_CHECKS_PER_EXTERNAL_SITE = 10;

export function capPerExternalSite<T extends { url: string }>(targets: T[], max = MAX_CHECKS_PER_EXTERNAL_SITE): { kept: T[]; dropped: T[] } {
  const counts = new Map<string, number>();
  const kept: T[] = []; const dropped: T[] = [];
  for (const t of targets) {
    const key = registrableDomain(t.url) ?? t.url;
    const n = counts.get(key) ?? 0;
    if (n >= max) { dropped.push(t); continue; }
    counts.set(key, n + 1);
    kept.push(t);
  }
  return { kept, dropped };
}

const INCONCLUSIVE_STATUS = new Set([401, 402, 403, 407, 408, 429, 451, 999]);
const DNS_ERR = /^(ENOTFOUND|EAI_NONAME|ENODATA|EAI_NODATA)$/;
const TLS_ERR = /^(CERT_|ERR_TLS|ERR_SSL|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT|ERR_CERT|HOSTNAME_MISMATCH|EPROTO)/;
const RETRY_WITH_GET_ERR = /^(ECONNRESET|EPIPE|HPE_|ERR_HTTP|ERR_INVALID|ECONNABORTED)/;

export interface LinkVerdict { ok: boolean; inconclusive: boolean; error: string | null }

/**
 * Pure classification of one HTTP check.
 *   ok           2xx/3xx final status
 *   broken       404/410/5xx and other error statuses, DNS failure (only when the resolver works), connection
 *                refused, TLS errors -> ok=false, inconclusive=false
 *   inconclusive 401/403/429/999..., timeouts, resets, too many redirects, guard-blocked, resolver down.
 * An inconclusive result must never be turned into a failure downstream.
 */
export function judgeLinkResponse(res: Pick<GuardedResponse, 'status' | 'errorCode' | 'errorMessage' | 'blockedByGuard'>, ctx: { dnsWorks: boolean }): LinkVerdict {
  if (res.blockedByGuard) return { ok: false, inconclusive: true, error: `blocked_by_guard: ${res.blockedByGuard}` };
  if (res.status !== null) {
    if (res.status >= 200 && res.status < 400) return { ok: true, inconclusive: false, error: null };
    if (INCONCLUSIVE_STATUS.has(res.status)) return { ok: false, inconclusive: true, error: null };
    return { ok: false, inconclusive: false, error: null };
  }
  const code = res.errorCode ?? 'ERR_NETWORK';
  const message = `${code}${res.errorMessage ? `: ${res.errorMessage}` : ''}`.slice(0, 200);
  if (DNS_ERR.test(code)) {
    if (!ctx.dnsWorks) return { ok: false, inconclusive: true, error: 'dns_unavailable: the scanner could not resolve any host names, so this link was not judged' };
    return { ok: false, inconclusive: false, error: message };
  }
  if (code === 'ECONNREFUSED' || TLS_ERR.test(code)) return { ok: false, inconclusive: false, error: message };
  return { ok: false, inconclusive: true, error: message };
}

function needsGetFallback(res: GuardedResponse): boolean {
  if (res.blockedByGuard) return false;
  if (res.status !== null) return !(res.status >= 200 && res.status < 400) && res.status !== 401 && res.status !== 429 && res.status !== 999;
  return RETRY_WITH_GET_ERR.test(res.errorCode ?? '');
}

export interface CheckLinksOptions {
  guard: NetworkGuard;
  limiter: HostLimiter;
  userAgent: string;
  /** Absolute time (ms) after which no new check starts. */
  deadline: number;
  signal?: AbortSignal;
  timeoutMs?: number;
  onChecked?: (done: number, total: number, check: LinkCheck) => void;
  /** Called for every response (headers), e.g. to learn document content types. */
  onResponse?: (url: string, res: GuardedResponse) => void;
}

/**
 * HEAD first, GET (headers only; the body is never read) when HEAD is refused, errors or looks wrong.
 * Each redirect hop is validated by the guard (guardedRequest), max 5 hops, 10 s timeout per request.
 * Returns one LinkCheck per target that was started before the deadline; the rest are returned in `notChecked`.
 */
export async function checkLinks(targets: LinkTarget[], opts: CheckLinksOptions): Promise<{ checks: LinkCheck[]; notChecked: LinkTarget[] }> {
  const checks: LinkCheck[] = [];
  const notChecked: LinkTarget[] = [];
  let done = 0;
  const headers = { 'user-agent': opts.userAgent, accept: 'text/html,application/xhtml+xml,image/*,*/*;q=0.8' };
  const timeoutMs = opts.timeoutMs ?? 10_000;

  await Promise.all(targets.map(async (t) => {
    if (opts.signal?.aborted) { notChecked.push(t); return; }
    let host = '';
    try { host = new URL(t.url).host.toLowerCase(); } catch { /* invalid: guard rejects it */ }
    if (isBotProtectedHost(t.url)) {
      const check: LinkCheck = { url: t.url, kind: t.kind, internal: t.internal, status: null, ok: false, error: 'bot_protected_host: this site blocks automated checks, so the link was not judged', finalUrl: null, method: 'HEAD', inconclusive: true, sources: t.sources };
      checks.push(check); opts.onChecked?.(++done, targets.length, check);
      return;
    }
    let release: (() => void) | null = null;
    try {
      release = await opts.limiter.acquire(host, opts.signal);
    } catch { notChecked.push(t); return; }
    try {
      if (Date.now() > opts.deadline || opts.signal?.aborted) { notChecked.push(t); return; }
      // A request never outlives the scan: its timeout shrinks as the deadline approaches (a timeout is inconclusive).
      const budget = () => Math.max(1000, Math.min(timeoutMs, opts.deadline + 1000 - Date.now()));
      let method: 'HEAD' | 'GET' = 'HEAD';
      let res = await guardedRequest(opts.guard, t.url, { method: 'HEAD', headers, timeoutMs: budget(), maxRedirects: 5, signal: opts.signal });
      if (needsGetFallback(res) && Date.now() < opts.deadline && !opts.signal?.aborted) {
        method = 'GET';
        res = await guardedRequest(opts.guard, t.url, { method: 'GET', headers, timeoutMs: budget(), maxRedirects: 5, maxBodyBytes: 0, signal: opts.signal });
      }
      // Cut short by an abort or the scan's hard stop: not judged at all (an interrupted request says nothing).
      if (opts.signal?.aborted) { notChecked.push(t); return; }
      opts.onResponse?.(t.url, res);
      const dnsWorks = res.errorCode && DNS_ERR.test(res.errorCode) ? await opts.guard.dnsResolverWorks() : true;
      const verdict = judgeLinkResponse(res, { dnsWorks });
      const check: LinkCheck = {
        url: t.url, kind: t.kind, internal: t.internal, status: res.status, ok: verdict.ok, error: verdict.error,
        finalUrl: res.status !== null ? res.finalUrl : null, method, inconclusive: verdict.inconclusive, sources: t.sources,
      };
      checks.push(check);
      opts.onChecked?.(++done, targets.length, check);
    } finally {
      release();
    }
  }));
  // Stable order: as requested (internal first).
  const order = new Map(targets.map((t, i) => [t.url, i]));
  checks.sort((a, b) => (order.get(a.url) ?? 0) - (order.get(b.url) ?? 0));
  return { checks, notChecked };
}
