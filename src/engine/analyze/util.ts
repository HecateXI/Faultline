/**
 * Shared, pure helpers for detectors. No network, no clock, no randomness.
 */
import type {
  CheckResult, CheckStatus, ControlPurpose, Evidence, FindingDraft, InteractiveRef, LinkCheck, PageSnapshot, PageType, Rect,
  Severity, SiteSnapshot, ViewSnapshot, Viewport,
} from '../types';
import { CHECK_CATALOG, type CheckKey } from './catalog';

/* ------------------------------------------------------------------ sha256 (pure JS) + fingerprint */

const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function utf8Bytes(input: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let c = input.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < input.length) {
      const d = input.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

/** SHA-256 hex digest of a UTF-8 string. Pure JS so the module stays importable anywhere. */
export function sha256Hex(input: string): string {
  const bytes = utf8Bytes(input);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255, (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array<number>(64).fill(0);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = ((bytes[off + i * 4]! << 24) | (bytes[off + i * 4 + 1]! << 16) | (bytes[off + i * 4 + 2]! << 8) | bytes[off + i * 4 + 3]!) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0; h[1] = (h[1]! + b) >>> 0; h[2] = (h[2]! + c) >>> 0; h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0; h[5] = (h[5]! + f) >>> 0; h[6] = (h[6]! + g) >>> 0; h[7] = (h[7]! + hh) >>> 0;
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/** Stable identity for a finding: sha256 (first 24 hex chars) of the normalized parts. */
export function fingerprint(parts: string[]): string {
  const norm = parts.map((p) => String(p ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim());
  return sha256Hex(norm.join('\u001f')).slice(0, 24);
}

/* ------------------------------------------------------------------ text */

/** Collapse whitespace and drop control characters. Scanned text is untrusted: it is only ever quoted as text. */
export function clean(text: string | null | undefined): string {
  return String(text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}
export function clip(text: string | null | undefined, max = 80): string {
  const t = clean(text);
  return t.length > max ? `${t.slice(0, Math.max(1, max - 1)).trimEnd()}…` : t;
}
/** Quote a piece of site text for use inside a sentence. */
export function q(text: string | null | undefined, max = 48): string {
  return `'${clip(text, max).replace(/'/g, '’')}'`;
}
export function plural(n: number, one: string, many?: string): string {
  return `${n} ${n === 1 ? one : many ?? `${one}s`}`;
}
export function uniq<T>(items: T[]): T[] { return Array.from(new Set(items)); }
export function upperFirst(s: string): string { return s.charAt(0).toUpperCase() + s.slice(1); }
/** "All 4 pages" / "The only page" (pair with `verb` for agreement). */
export function every(n: number, one: string, many?: string): string {
  return n === 1 ? `The only ${one}` : `All ${n} ${many ?? `${one}s`}`;
}
/** Verb agreement: verb(1, 'is', 'are') -> 'is'. */
export function verb(n: number, singular: string, pluralForm: string): string { return n === 1 ? singular : pluralForm; }
export function cmpStr(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

/* ------------------------------------------------------------------ urls */

export function parseUrl(u: string | null | undefined, base?: string): URL | null {
  if (!u) return null;
  try { return base ? new URL(u, base) : new URL(u); } catch { return null; }
}
/** Comparable form of a URL: lowercased origin, no fragment, no trailing slash. */
export function normUrl(u: string, base?: string): string {
  const p = parseUrl(u, base);
  if (!p) return clean(u).toLowerCase();
  let path = p.pathname.replace(/\/+$/, '');
  if (path === '') path = '/';
  return `${p.protocol}//${p.host.toLowerCase()}${path}${p.search}`;
}
/** Path identity used in fingerprints (no scheme/host, so http->https moves do not create new findings). */
export function pathOf(u: string): string {
  const p = parseUrl(u);
  if (!p) return clean(u).toLowerCase();
  let path = p.pathname.replace(/\/+$/, '');
  if (path === '') path = '/';
  return `${path}${p.search}`.toLowerCase();
}
export function hostOf(u: string): string { return parseUrl(u)?.hostname.toLowerCase() ?? ''; }
/** Identity for a link destination: path for internal, host+path for external. */
export function destIdentity(u: string, internal: boolean): string {
  return internal ? pathOf(u) : `${hostOf(u)}${pathOf(u)}`;
}
/** Short form for prose: the path for pages of the scanned site. */
export function shortUrl(u: string, max = 70): string {
  const p = parseUrl(u);
  if (!p) return clip(u, max);
  return clip(`${p.host}${p.pathname === '/' ? '' : p.pathname}${p.search}`, max);
}
export function isLocalHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h.endsWith('.localhost') || h === '[::1]' || h === '::1' || /^127\.\d+\.\d+\.\d+$/.test(h);
}

const THIRD_PARTY_NOISE = [
  'google-analytics.com', 'googletagmanager.com', 'googlesyndication.com', 'googleadservices.com', 'doubleclick.net', 'g.doubleclick.net',
  'facebook.net', 'connect.facebook.com', 'hotjar.com', 'clarity.ms', 'segment.io', 'segment.com', 'mixpanel.com', 'amplitude.com',
  'adservice.google.com', 'adnxs.com', 'criteo.com', 'taboola.com', 'outbrain.com', 'bing.com', 'tiktok.com', 'snapchat.com',
  'linkedin.com', 'twitter.com', 'ads-twitter.com', 'pinterest.com', 'quantserve.com', 'scorecardresearch.com', 'newrelic.com', 'nr-data.net',
  'sentry.io', 'matomo.cloud', 'plausible.io', 'cloudflareinsights.com', 'yandex.ru', 'mc.yandex.ru', 'hs-analytics.net', 'hubspot.com',
];
/** Analytics / ads / tracking hosts whose failures say nothing about the site itself. */
export function isNoiseHost(url: string | undefined | null): boolean {
  const h = hostOf(url ?? '');
  if (!h) return false;
  return THIRD_PARTY_NOISE.some((d) => h === d || h.endsWith(`.${d}`));
}

/* ------------------------------------------------------------------ pages */

export const KEY_PAGE_TYPES: PageType[] = ['home', 'contact', 'booking', 'checkout'];
export function isKeyPage(p: PageSnapshot | undefined | null): boolean { return !!p && KEY_PAGE_TYPES.includes(p.pageType); }
export function isLoaded(p: PageSnapshot): boolean { return p.status !== null && p.status >= 200 && p.status < 400 && !p.navError; }
export const PAGE_TYPE_LABEL: Record<PageType, string> = {
  home: 'home page', contact: 'contact page', booking: 'booking page', checkout: 'checkout page', pricing: 'pricing page',
  about: 'about page', services: 'services page', legal: 'legal page', other: 'page',
};
export function pageLabel(p: PageSnapshot): string {
  return p.pageType === 'other' ? `page ${shortUrl(p.url)}` : PAGE_TYPE_LABEL[p.pageType];
}
/** "your home page" / "your contact page" / "the page clean-bakery.test/about" for prose. */
export function placeOf(p: PageSnapshot): string {
  return p.pageType === 'other' ? `the page ${shortUrl(p.url)}` : `your ${PAGE_TYPE_LABEL[p.pageType]}`;
}
/** Readable list of pages: typed pages by name, others by address. */
export function listPlaces(pages: PageSnapshot[], max = 3): string {
  const u = uniq(pages);
  const shown = u.slice(0, max).map(placeOf);
  const rest = u.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}` : shown.join('');
}
export function listUrls(urls: string[], max = 3): string {
  const u = uniq(urls);
  const shown = u.slice(0, max).map((x) => shortUrl(x));
  const rest = u.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more` : shown.join(', ');
}

/**
 * An error-page title: the title, or its first segment before the site name ("404 - Page not found | Shop",
 * "Page not found – Bakery", "Oops! That page can’t be found."), IS the error message. A title that merely
 * mentions 404 ("What a 404 page should say") is an ordinary page.
 */
const SOFT_404_TITLE = /^(?:(?:error|fout|erreur|fehler)\s*[:\-–—]?\s*)?(?:404|410)\b(?:\s*[:\-–—|]?\s*(?:error|not found|page not found|file not found|niet gevonden|introuvable|nicht gefunden|page introuvable|seite nicht gefunden)?[.!]?)?$|^(?:oops[!.,]?\s*)?(?:(?:the\s+)?(?:page|file|site|pagina|seite)\s+)?(?:not found|niet gevonden|introuvable|nicht gefunden|can['’]?t be found|could not be found|cannot be found|was not found)[.!]?$|^(?:oops[!.,]?\s*)?(?:that|this) page can['’]?t be found[.!]?$|^page (?:doesn['’]?t|does not) exist[.!]?$|^nothing (?:was )?found(?: here)?[.!]?$|^(?:page|pagina|seite) (?:introuvable|niet gevonden)[.!]?$/i;
function titleSegment(title: string): string {
  return clean(title).split(/\s+[|–—-]\s+|\s+[·•]\s+/)[0]!.trim();
}
const SOFT_404_TEXT = /page (you (are|were|['’]re) looking for )?(was not|wasn['’]?t|could ?n['o]t be|cannot be|can['’]?t be|not) found|\b404\b[^.]{0,40}\bnot found\b|\bnot found\b[^.]{0,40}\b404\b|page (doesn['’]?t|does not|no longer) exists?|this page (is no longer|isn['’]?t) available|oops[^.]{0,60}(can['’]?t|cannot|couldn['’]?t) find (that|this|the) page/i;
/** A page that answers 200 but only says "page not found". Heuristic => suspected. */
export function isSoft404(p: PageSnapshot): boolean {
  if (!isLoaded(p) || p.depth === 0 && p.pageType === 'home' && clean(p.text).length > 1500) return false;
  if (SOFT_404_TITLE.test(titleSegment(p.title)) || SOFT_404_TITLE.test(clean(p.title))) return true;
  const text = clean(p.text);
  return text.length < 1200 && SOFT_404_TEXT.test(text);
}

/** Browser network errors in words a site owner understands (the raw code stays in the evidence). */
export function navErrorWords(error: string | null): string {
  const e = String(error ?? '');
  if (/TOO_MANY_REDIRECTS/i.test(e)) return 'it keeps redirecting in a loop, so the browser gives up';
  if (/^timeout|TIMED_OUT/i.test(e)) return 'it did not finish loading in time';
  if (/NAME_NOT_RESOLVED|ENOTFOUND|dns/i.test(e)) return 'the domain name could not be found';
  if (/CONNECTION_REFUSED|ECONNREFUSED/i.test(e)) return 'the server refused the connection';
  if (/CONNECTION_(RESET|CLOSED)|EMPTY_RESPONSE|ECONNRESET|socket hang up/i.test(e)) return 'the server closed the connection without sending the page';
  if (/CERT|SSL|TLS/i.test(e)) return 'the secure connection failed (a certificate problem)';
  if (/^download/i.test(e)) return 'it starts a file download instead of showing a page';
  return `it could not be opened (${clip(e || 'connection failed', 90)})`;
}

/* ------------------------------------------------------------------ link resolution */

export type DestState = 'ok' | 'broken' | 'inconclusive' | 'unknown';
export interface DestResult { state: DestState; status: number | null; error: string | null; method: string; via: 'page' | 'linkcheck' | 'none' }

/**
 * "Bad gateway", "temporarily unavailable", "gateway timeout": real when they happen, but temporary by definition
 * (maintenance mode, an overloaded or restarting server, a firewall answering automated visitors). A single
 * observation of one of these is reported as suspected, never as a confirmed fault.
 */
export function isTemporaryStatus(status: number | null | undefined): boolean {
  return status === 502 || status === 503 || status === 504;
}

/** Social networks that answer automated requests with login walls, 404s, 999s or 403s whatever the address. */
const BOT_WALLED_HOST = /(^|\.)(linkedin\.com|lnkd\.in|facebook\.com|fb\.com|fb\.me|instagram\.com|x\.com|twitter\.com|t\.co|tiktok\.com|threads\.net)$/i;
export function isBotWalledHost(u: string): boolean { return BOT_WALLED_HOST.test(hostOf(u)); }

/** Statuses that tell us nothing reliable about whether a human visitor could open the URL. */
const INCONCLUSIVE_STATUS = new Set([401, 402, 403, 405, 406, 407, 408, 409, 418, 421, 423, 425, 426, 429, 451, 501, 999]);
const TIMEOUT_ERR = /time[d ]?\s?out|timeout|aborted|abort|econnreset|socket hang up|reset|too many|rate|blocked|guard|robots|temporar|eai_again|net::err_(http2|quic|network_changed|internet_disconnected|blocked)/i;
const DEAD_HOST_ERR = /enotfound|name_not_resolved|getaddrinfo|dns|econnrefused|connection_refused|connection refused/i;

export function classifyStatus(status: number | null, error: string | null, internal: boolean): DestState {
  if (status !== null) {
    if (status >= 200 && status < 400) return 'ok';
    if (INCONCLUSIVE_STATUS.has(status) || status >= 520) return 'inconclusive';
    if (internal) return 'broken';
    // External: only a definite "not found / gone" is treated as broken; other errors may be transient or bot protection.
    return status === 404 || status === 410 ? 'broken' : 'inconclusive';
  }
  if (error) {
    if (TIMEOUT_ERR.test(error)) return 'inconclusive';
    if (DEAD_HOST_ERR.test(error)) return 'broken';
    return internal ? 'broken' : 'inconclusive';
  }
  return 'inconclusive';
}
export function classifyLinkCheck(lc: LinkCheck): DestState {
  if (lc.inconclusive) return 'inconclusive';
  if (lc.ok) return 'ok';
  // Firewalls and gateways often answer automated HEAD/GET requests with 502/503/504; only a browser visit makes
  // them meaningful (and even then they are temporary by definition).
  if (isTemporaryStatus(lc.status) && lc.method !== 'BROWSER') return 'inconclusive';
  // Social networks answer automated checks with walls and "not found" pages for profiles that exist.
  if (!lc.internal && lc.method !== 'BROWSER' && isBotWalledHost(lc.url)) return 'inconclusive';
  return classifyStatus(lc.status, lc.error, lc.internal);
}

/**
 * A crawled page that answered 404/410 and was reached through a link is reported once, as a broken link
 * (links.internal_broken), as the catalogue describes: the link is what is broken. This includes key pages
 * (contact, booking, checkout); the customer-journey checks report the consequence for those separately.
 * Every other failed page (server errors, failed navigations, a missing start page) is reported under availability.
 */
export function reportedAsBrokenLink(p: PageSnapshot): boolean {
  return (p.status === 404 || p.status === 410) && !!p.discoveredFrom;
}

/* ------------------------------------------------------------------ analysis context */

export interface Ctx {
  snapshot: SiteSnapshot;
  pages: PageSnapshot[];
  /** Pages that answered 2xx/3xx without a navigation error. */
  loaded: PageSnapshot[];
  start: PageSnapshot | null;
  home: PageSnapshot | null;
  scanYear: number | null;
  pageByUrl: Map<string, PageSnapshot>;
  checkByUrl: Map<string, LinkCheck>;
  isInternal(url: string): boolean;
  /** What do we know about this destination? Browser visits win over HTTP link checks. */
  resolve(url: string, internal?: boolean): DestResult;
  pageType(url: string | undefined): PageType | null;
}

/**
 * Build the lookup context for a snapshot. Deliberately not cached: detectors must stay pure even when a
 * caller mutates and re-analyses the same snapshot object, and building it is linear in the snapshot size.
 */
export function getCtx(snapshot: SiteSnapshot): Ctx {
  const pages = snapshot.pages ?? [];
  const loaded = pages.filter(isLoaded);
  const targetNorm = normUrl(snapshot.target.url);
  const start = pages.find((p) => p.depth === 0) ?? pages.find((p) => normUrl(p.url) === targetNorm) ?? pages[0] ?? null;
  const home = (start && isLoaded(start) ? start : null) ?? loaded.find((p) => p.pageType === 'home') ?? null;
  const pageByUrl = new Map<string, PageSnapshot>();
  for (const p of pages) {
    for (const u of [p.url, p.finalUrl]) {
      if (!u) continue;
      const n = normUrl(u);
      const existing = pageByUrl.get(n);
      if (!existing || (!isLoaded(existing) && isLoaded(p))) pageByUrl.set(n, p);
    }
  }
  const checkByUrl = new Map<string, LinkCheck>();
  for (const lc of snapshot.linkChecks ?? []) {
    const n = normUrl(lc.url);
    if (!checkByUrl.has(n)) checkByUrl.set(n, lc);
  }
  const originHost = parseUrl(snapshot.origin)?.host.toLowerCase() ?? parseUrl(snapshot.target.url)?.host.toLowerCase() ?? '';
  const stripWww = (h: string) => h.replace(/^www\./, '');
  const isInternal = (url: string) => { const h = parseUrl(url)?.host.toLowerCase(); return !!h && stripWww(h) === stripWww(originHost); };
  const year = new Date(snapshot.startedAt).getUTCFullYear();
  const ctx: Ctx = {
    snapshot, pages, loaded, start, home,
    scanYear: Number.isFinite(year) ? year : null,
    pageByUrl, checkByUrl, isInternal,
    resolve(url, internal) {
      const n = normUrl(url);
      const page = pageByUrl.get(n);
      if (page) {
        if (isLoaded(page)) return { state: 'ok', status: page.status, error: null, method: 'BROWSER', via: 'page' };
        return { state: classifyStatus(page.status, page.navError, true), status: page.status, error: page.navError, method: 'BROWSER', via: 'page' };
      }
      const lc = checkByUrl.get(n);
      if (lc) return { state: classifyLinkCheck(internal === undefined ? lc : { ...lc, internal }), status: lc.status, error: lc.error, method: lc.method, via: 'linkcheck' };
      return { state: 'unknown', status: null, error: null, method: 'GET', via: 'none' };
    },
    pageType(url) { return url ? pageByUrl.get(normUrl(url))?.pageType ?? null : null; },
  };
  return ctx;
}

/* ------------------------------------------------------------------ checks, severity, evidence */

export function mkCheck(key: CheckKey, status: CheckStatus, summary: string, details?: Record<string, unknown>): CheckResult {
  const c = CHECK_CATALOG[key];
  return { key, category: c.category, title: c.title, status, summary, weight: c.weight, ...(details ? { details } : {}) };
}
export function categoryOf(key: CheckKey) { return CHECK_CATALOG[key].category; }

export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export function maxSeverity(a: Severity, b: Severity): Severity { return SEVERITY_ORDER[a] <= SEVERITY_ORDER[b] ? a : b; }
export function worst(list: Severity[], fallback: Severity = 'low'): Severity { return list.reduce((acc, s) => maxSeverity(acc, s), list[0] ?? fallback); }

/** Status of a check from the findings it produced: confirmed evidence => failed, heuristics only => suspected. */
export function statusFromFindings(findings: FindingDraft[], otherwise: CheckStatus = 'passed'): CheckStatus {
  if (findings.some((f) => f.confidence === 'confirmed')) return 'failed';
  if (findings.length > 0) return 'suspected';
  return otherwise;
}

export const VIEWPORT_PHRASE: Record<Viewport, string> = { mobile: 'a phone (390 px wide screen)', desktop: 'a desktop computer (1366 px wide window)' };
export const VIEWPORT_SHORT: Record<Viewport, string> = { mobile: 'on phones', desktop: 'on desktop' };

export function viewsOf(p: PageSnapshot): Array<[Viewport, ViewSnapshot]> {
  const out: Array<[Viewport, ViewSnapshot]> = [];
  if (p.views.desktop) out.push(['desktop', p.views.desktop]);
  if (p.views.mobile) out.push(['mobile', p.views.mobile]);
  return out;
}

export function pageShot(p: PageSnapshot, viewport: Viewport | undefined, caption: string, highlight?: Rect): Evidence | null {
  const order: Viewport[] = viewport ? [viewport] : ['desktop', 'mobile'];
  for (const vp of order) {
    const shot = p.views[vp]?.screenshot;
    if (shot) {
      return {
        kind: 'screenshot', artifactId: shot.id, caption, viewport: vp, pageUrl: p.url,
        ...(highlight && highlight.width > 0 && highlight.height > 0 ? { highlight } : {}),
        ...(shot.width !== undefined ? { width: shot.width } : {}), ...(shot.height !== undefined ? { height: shot.height } : {}),
      };
    }
  }
  return null;
}

/** Screenshot evidence for a control: its own element screenshot when captured, else the page screenshot with the control highlighted. */
export function controlShot(p: PageSnapshot, viewport: Viewport, c: InteractiveRef, caption: string): Evidence | null {
  if (c.elementScreenshot) {
    const s = c.elementScreenshot;
    return {
      kind: 'screenshot', artifactId: s.id, caption, viewport, pageUrl: p.url,
      ...(s.width !== undefined ? { width: s.width } : {}), ...(s.height !== undefined ? { height: s.height } : {}),
    };
  }
  return pageShot(p, viewport, caption, c.rect);
}

/** Find the rendered control for a selector (desktop first) so link findings can show where the link is. */
export function findControl(p: PageSnapshot, selector: string): { viewport: Viewport; control: InteractiveRef } | null {
  for (const [vp, view] of viewsOf(p)) {
    const control = view.interactive.find((c) => c.selector === selector);
    if (control) return { viewport: vp, control };
  }
  return null;
}

export function compact<T>(items: Array<T | null | undefined | false>): T[] { return items.filter(Boolean) as T[]; }

/** Purposes of the controls customers press when they are ready to act. */
export const CTA_PURPOSES: ControlPurpose[] = ['booking', 'quote', 'checkout', 'contact'];
export interface CtaCandidate { page: PageSnapshot; viewport: Viewport; control: InteractiveRef }

/**
 * The call-to-action controls judged by journeys.primary_cta_works: visible, enabled booking / quote /
 * checkout / contact controls marked as prominent; when none is marked prominent, any such control that
 * has a destination. links.dead_controls skips these so the same control is not reported twice.
 */
export function ctaCandidates(ctx: Ctx): CtaCandidate[] {
  const all: CtaCandidate[] = [];
  for (const p of ctx.loaded) {
    for (const [vp, view] of viewsOf(p)) {
      for (const c of view.interactive) {
        if (c.visible && !c.disabled && CTA_PURPOSES.includes(c.purpose)) all.push({ page: p, viewport: vp, control: c });
      }
    }
  }
  const primary = all.filter((x) => x.control.isPrimaryCta);
  return primary.length > 0 ? primary : all.filter((x) => !!clean(x.control.href));
}

/**
 * Keep reports readable: when a check produces many similar findings, keep the most important `keep`
 * and fold the rest into one summarising finding.
 */
export function capFindings(findings: FindingDraft[], summarize: (rest: FindingDraft[]) => FindingDraft, max = 8, keep = 6): FindingDraft[] {
  if (findings.length <= max) return findings;
  const sorted = findings.map((f, i) => ({ f, i })).sort((a, b) =>
    SEVERITY_ORDER[a.f.severity] - SEVERITY_ORDER[b.f.severity] || b.f.affectedCount - a.f.affectedCount || a.i - b.i).map((x) => x.f);
  return [...sorted.slice(0, keep), summarize(sorted.slice(keep))];
}

export function levenshtein(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length]!;
}

export const WHO = {
  editor: 'Whoever edits your website content can do this in the site editor',
  developer: 'This usually needs your web developer or agency',
  host: 'Your hosting provider or web developer can help with this',
} as const;
