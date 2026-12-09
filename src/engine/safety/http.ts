import http from 'node:http';
import https from 'node:https';
import type { LookupFunction } from 'node:net';
import type { NetworkGuard } from './guard';

export interface GuardedResponse {
  /** Final HTTP status, or null on network failure / guard block. */
  status: number | null;
  headers: Record<string, string>;
  finalUrl: string;
  /** Every URL requested, in order (first = input). */
  hops: string[];
  body: Buffer | null;
  bodyTruncated: boolean;
  /** Node error code (ENOTFOUND, ECONNREFUSED, CERT_HAS_EXPIRED, ETIMEDOUT, ...) or 'TOO_MANY_REDIRECTS'. */
  errorCode: string | null;
  errorMessage: string | null;
  /** Set when the network guard refused a hop. */
  blockedByGuard: string | null;
}

export interface GuardedRequestOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** 0 = do not read the body (connection is destroyed after the headers). */
  maxBodyBytes?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
}

export const MAX_NODE_BODY_BYTES = 2 * 1024 * 1024;

/** dns.lookup replacement that only ever answers with addresses the guard already validated. */
export function pinnedLookup(addresses: string[]): LookupFunction {
  const list = addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  return ((_hostname: string, options: unknown, callback: unknown) => {
    const cb = (typeof options === 'function' ? options : callback) as (err: Error | null, address: unknown, family?: number) => void;
    const opts = (typeof options === 'object' && options !== null ? options : {}) as { all?: boolean };
    if (opts.all) cb(null, list);
    else cb(null, list[0].address, list[0].family);
  }) as unknown as LookupFunction;
}

interface HopResult { status: number; headers: http.IncomingHttpHeaders; body: Buffer | null; truncated: boolean }

function requestOnce(url: URL, addresses: string[], method: string, headers: Record<string, string>, timeoutMs: number, maxBodyBytes: number, signal?: AbortSignal): Promise<HopResult> {
  return new Promise<HopResult>((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http;
    let settled = false;
    const done = (fn: () => void) => { if (!settled) { settled = true; clearTimeout(timer); signal?.removeEventListener('abort', onAbort); fn(); } };
    const req = mod.request(url, { method, headers, lookup: pinnedLookup(addresses), agent: false, signal: undefined }, (res) => {
      const status = res.statusCode ?? 0;
      if (method === 'HEAD' || maxBodyBytes <= 0 || (status >= 300 && status < 400)) {
        res.destroy();
        return done(() => resolve({ status, headers: res.headers, body: null, truncated: false }));
      }
      const chunks: Buffer[] = []; let size = 0;
      res.on('data', (c: Buffer) => {
        size += c.length;
        if (size > maxBodyBytes) {
          chunks.push(c.subarray(0, c.length - (size - maxBodyBytes)));
          res.destroy();
          done(() => resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated: true }));
        } else chunks.push(c);
      });
      res.on('end', () => done(() => resolve({ status, headers: res.headers, body: Buffer.concat(chunks), truncated: false })));
      res.on('error', (e) => done(() => reject(e)));
    });
    const timer = setTimeout(() => { const e = new Error('request timed out') as NodeJS.ErrnoException; e.code = 'ETIMEDOUT'; req.destroy(e); done(() => reject(e)); }, timeoutMs);
    const onAbort = () => { const e = new Error('aborted') as NodeJS.ErrnoException; e.code = 'ABORT_ERR'; req.destroy(e); done(() => reject(e)); };
    if (signal) { if (signal.aborted) return onAbort(); signal.addEventListener('abort', onAbort, { once: true }); }
    req.on('error', (e) => done(() => reject(e)));
    req.end();
  });
}

function flattenHeaders(h: http.IncomingHttpHeaders): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) if (v !== undefined) out[k] = Array.isArray(v) ? v.join(', ') : v;
  return out;
}

/**
 * The only way Node-side code in the engine talks to the network. Redirects are followed manually
 * (never by the HTTP client) so that EVERY hop is validated by the guard, and each connection is pinned
 * to the validated addresses.
 */
export async function guardedRequest(guard: NetworkGuard, rawUrl: string, opts: GuardedRequestOptions = {}): Promise<GuardedResponse> {
  const method = opts.method ?? 'GET';
  const maxRedirects = opts.maxRedirects ?? 5;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxBodyBytes = Math.min(opts.maxBodyBytes ?? 0, MAX_NODE_BODY_BYTES);
  const hops: string[] = [];
  let current = rawUrl;
  const fail = (partial: Partial<GuardedResponse>): GuardedResponse => ({ status: null, headers: {}, finalUrl: current, hops, body: null, bodyTruncated: false, errorCode: null, errorMessage: null, blockedByGuard: null, ...partial });

  for (let i = 0; i <= maxRedirects; i++) {
    hops.push(current);
    let url: URL;
    try { url = new URL(current); } catch { return fail({ errorCode: 'ERR_INVALID_URL', errorMessage: 'invalid url' }); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') { guard.noteBlocked(current, 'scheme'); return fail({ blockedByGuard: `scheme ${url.protocol} not allowed` }); }
    const verdict = await guard.checkUrl(current);
    if (!verdict.ok) {
      if (verdict.dnsFailure) return fail({ errorCode: verdict.reason.split(':')[1] ?? 'ENOTFOUND', errorMessage: 'DNS lookup failed' });
      guard.noteBlocked(current, verdict.reason);
      return fail({ blockedByGuard: verdict.reason });
    }
    url.username = ''; url.password = '';
    let hop: HopResult;
    try {
      hop = await requestOnce(url, verdict.addresses, method, opts.headers ?? {}, timeoutMs, maxBodyBytes, opts.signal);
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      return fail({ errorCode: err.code ?? 'ERR_NETWORK', errorMessage: String(err.message ?? err).slice(0, 200) });
    }
    const location = hop.headers.location;
    if (hop.status >= 300 && hop.status < 400 && location && hop.status !== 304) {
      let next: string;
      try { next = new URL(location, url).href; } catch { return fail({ status: hop.status, headers: flattenHeaders(hop.headers) }); }
      current = next;
      continue;
    }
    return fail({ status: hop.status, headers: flattenHeaders(hop.headers), body: hop.body, bodyTruncated: hop.truncated });
  }
  return fail({ errorCode: 'TOO_MANY_REDIRECTS', errorMessage: `more than ${maxRedirects} redirects` });
}
