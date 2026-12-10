import { parse as parseDomain } from 'tldts';
import { forbiddenHostnameReason, isFixtureAllowed } from '../safety/url';

const TRACKING_PARAM = /^(utm_[a-z0-9_]+|fbclid|gclid|gclsrc|dclid|msclkid|mc_cid|mc_eid|yclid|igshid|_ga|_gl|_hsenc|_hsmi|hsctatracking|ref_src|phpsessid|jsessionid|sid|sessionid|session_id)$/i;
export const NON_HTML_EXT = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|csv|txt|rtf|zip|rar|7z|gz|tar|tgz|dmg|exe|msi|apk|pkg|iso|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|heic|mp3|mp4|m4a|m4v|wav|ogg|ogv|webm|mov|avi|wmv|flv|css|js|mjs|json|xml|rss|atom|woff2?|ttf|otf|eot|ics|vcf|epub|swf|map)$/i;
export const DOCUMENT_EXT = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|csv|rtf|zip|ics|vcf)$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|bmp)$/i;

/** The URL we actually request: fragment and tracking/session params removed, query sorted. Null if not http(s). */
export function normalizeCrawlUrl(input: string, base?: string): string | null {
  let u: URL;
  try { u = base ? new URL(input, base) : new URL(input); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.hash = ''; u.username = ''; u.password = '';
  if (u.hostname.endsWith('.')) u.hostname = u.hostname.replace(/\.+$/, '');
  const kept: Array<[string, string]> = [];
  for (const [k, v] of u.searchParams) if (!TRACKING_PARAM.test(k)) kept.push([k, v]);
  kept.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1));
  u.search = kept.length ? `?${new URLSearchParams(kept).toString()}` : '';
  u.pathname = u.pathname.replace(/\/{2,}/g, '/');
  return u.href;
}

/** Identity used to dedupe pages: scheme-, www- and trailing-slash-insensitive. */
export function crawlKey(input: string): string | null {
  const n = normalizeCrawlUrl(input);
  if (!n) return null;
  const u = new URL(n);
  const host = u.hostname.replace(/^www\./, '');
  const defaultPort = u.port === '' || u.port === '80' || u.port === '443';
  let path = u.pathname.replace(/\/(index|default)\.(html?|php|aspx?)$/i, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return `${host}${defaultPort ? '' : `:${u.port}`}${path}${u.search}`;
}

/** Site identity: registrable-domain based; www and apex are the same site, other subdomains are not. */
export function siteKey(input: string): string | null {
  let u: URL;
  try { u = new URL(input); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.+$/, '');
  const info = parseDomain(host, { allowPrivateDomains: true });
  if (info.isIp || !info.domain) return `${host}:${u.port || (u.protocol === 'https:' ? '443' : '80')}`; // IPs / localhost: host+port
  return host.replace(/^www\./, '');
}

export function isSameSite(a: string, b: string): boolean {
  const ka = siteKey(a); const kb = siteKey(b);
  return ka !== null && ka === kb;
}

/** Registrable domain ("example.co.uk"), or the host for IPs. */
export function registrableDomain(input: string): string | null {
  try {
    const host = new URL(input).hostname.toLowerCase().replace(/\.+$/, '');
    const info = parseDomain(host, { allowPrivateDomains: true });
    return info.domain ?? host;
  } catch { return null; }
}

const STATE_CHANGING = /(?:^|[\/_\-.=?&])(log-?out|sign-?out|uitloggen|afmelden|deconnexion|abmelden|ausloggen|add[-_]?to[-_]?(?:cart|basket|bag|wishlist)|cart\/add|basket\/add|addtocart|remove(?:[-_]item)?|delete|verwijder(?:en)?|supprimer|loschen|entfernen|unsubscribe|uitschrijven|desinscription|abbestellen|checkout\/confirm|confirm[-_]?order|place[-_]?order|wp-admin|wp-login\.php|xmlrpc\.php|cdn-cgi|sharer|replytocom|empty[-_]?cart|clear[-_]?cart|switch[-_]?user|impersonate)(?:$|[\/_\-.=?&])/i;
const STATE_PARAMS = /^(add-to-cart|remove_item|removeitem|delete|action|do|logout|replytocom|add_to_wishlist|undo_item|apply_coupon|remove_coupon|nonce|_wpnonce|token|csrf)$/i;
const DATE_PARAMS = /^(date|day|month|year|week|start|end|from|to|start_date|end_date|datum|maand|jaar|tribe-bar-date|eventdate|cal|calendar|m|y)$/i;
const CALENDAR_SEG = /^(calendar|kalender|agenda|calendrier|events?|evenementen|veranstaltungen|archive|archief|archiv)$/i;

/**
 * Does a query value carry another address that we would never request ourselves ("/out?url=http://192.168.0.1/",
 * "/proxy?u=//169.254.169.254/", "?file=file:///etc/passwd")? Requesting such a URL can make the scanned
 * server redirect to, or fetch, an internal address on our behalf, so it is never requested at all.
 */
export function embedsForbiddenAddress(value: string): boolean {
  const v = value.trim();
  if (!/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(v) && !/^(?:file|gopher|dict|ftp|ldap|jar|netdoc):/i.test(v)) return false;
  let u: URL;
  try { u = new URL(v.startsWith('//') ? `http:${v}` : v); } catch { return false; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return true;
  if (isFixtureAllowed(u.hostname, u.port || (u.protocol === 'https:' ? 443 : 80))) return false;
  return forbiddenHostnameReason(u.hostname) !== null;
}

/**
 * Crawler-trap and passivity filter. Returns a short reason when the URL must not be crawled, else null.
 * State-changing looking URLs (logout, add-to-cart, delete ...) are never requested at all, not even by
 * the link checker: a GET to them could change state on a badly built site.
 */
export function trapReason(input: string): string | null {
  let u: URL;
  try { u = new URL(input); } catch { return 'invalid_url'; }
  if (u.href.length > 400) return 'url_too_long';
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* keep */ }
  const folded = path.normalize('NFD').replace(/[̀-ͯ]/g, '');
  if ([...u.searchParams.values()].some(embedsForbiddenAddress)) return 'embedded_private_address';
  if (STATE_CHANGING.test(folded) || STATE_CHANGING.test(u.search)) return 'state_changing_path';
  const params = [...u.searchParams.keys()];
  if (params.some((k) => STATE_PARAMS.test(k))) return 'state_changing_param';
  if (NON_HTML_EXT.test(path)) return 'non_html_extension';
  if (params.length > 3) return 'too_many_query_params';
  const segs = path.split('/').filter(Boolean);
  if (segs.length > 8) return 'path_too_deep';
  // Repeating segments: /a/a/a, /a/b/a/b, or any segment appearing 3+ times.
  const counts = new Map<string, number>();
  for (const s of segs) counts.set(s, (counts.get(s) ?? 0) + 1);
  if ([...counts.values()].some((c) => c >= 3)) return 'repeating_path_segments';
  for (let i = 0; i + 3 < segs.length; i++) if (segs[i] === segs[i + 2] && segs[i + 1] === segs[i + 3]) return 'repeating_path_segments';
  for (let i = 0; i + 1 < segs.length; i++) if (segs[i] === segs[i + 1] && segs[i].length > 1) return 'repeating_path_segments';
  // Calendar / date pagination: date-ish query params, or a path that ENDS in /YYYY/MM(/DD) (date archives).
  const dateParams = params.filter((k) => DATE_PARAMS.test(k));
  const dateValue = [...u.searchParams.values()].some((v) => /^\d{4}-\d{1,2}(-\d{1,2})?$/.test(v) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(v));
  if (dateValue || dateParams.length >= 2 || (dateParams.length === 1 && segs.some((s) => CALENDAR_SEG.test(s)))) return 'calendar_pattern';
  if (/\/(19|20)\d{2}\/(0?[1-9]|1[0-2])(\/(0?[1-9]|[12]\d|3[01]))?\/?$/.test(path)) return 'calendar_pattern';
  if (/\/(19|20)\d{2}-(0[1-9]|1[0-2])(-\d{2})?\/?$/.test(path) && segs.some((s) => CALENDAR_SEG.test(s))) return 'calendar_pattern';
  const page = u.searchParams.get('page') ?? u.searchParams.get('paged') ?? u.searchParams.get('p') ?? /\/page\/(\d+)\/?$/.exec(path)?.[1];
  if (page && /^\d+$/.test(page) && Number(page) > 20) return 'deep_pagination';
  return null;
}

export function linkTargetKind(url: string, internal: boolean): 'page' | 'image' | 'document' | 'external' {
  let path = '';
  try { path = new URL(url).pathname; } catch { /* keep */ }
  if (!internal) return 'external';
  if (IMAGE_EXT.test(path)) return 'image';
  if (NON_HTML_EXT.test(path)) return 'document';
  return 'page';
}

export function hostKey(url: string): string {
  try { return new URL(url).host.toLowerCase(); } catch { return ''; }
}

/** Short human path for progress messages: "/contact" (never the full URL with query noise). */
export function displayPath(url: string): string {
  try { const u = new URL(url); const p = decodeURIComponent(u.pathname) || '/'; return p.length > 48 ? `${p.slice(0, 45)}...` : p; } catch { return url.slice(0, 48); }
}
