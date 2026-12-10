import { lookup } from 'node:dns/promises';
import { classifyIp, isIpLiteral } from './ip';

export { classifyIp, isIpLiteral } from './ip';

export const ALLOWED_PORTS = new Set([80, 443, 8080, 8443]);
const FORBIDDEN_SUFFIXES = ['.local', '.localhost', '.internal', '.onion', '.lan', '.home', '.corp', '.intranet', '.home.arpa', '.test', '.invalid', '.localdomain'];
const FORBIDDEN_HOSTS = new Set(['localhost', 'ip6-localhost', 'ip6-loopback', 'broadcasthost', 'metadata', 'metadata.google.internal']);

export type NormalizeResult =
  | { ok: true; url: string; hostname: string }
  | { ok: false; reason: 'invalid' | 'unsupported_scheme' | 'forbidden_host'; message: string };

/** Lowercase, strip IPv6 brackets and trailing dots. */
export function cleanHostname(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
}

export function defaultPort(protocol: string): number {
  return protocol === 'https:' || protocol === 'wss:' ? 443 : 80;
}

/**
 * Loopback fixture sites are scannable only in development: SCANNER_ALLOW_LOCAL_FIXTURES=true (exactly) and
 * 127.0.0.1/localhost on ports 4100-4199. MUST be unset in production; as a second line of defence the
 * allowance is ignored whenever NODE_ENV=production, so a leaked development .env cannot open loopback.
 */
export function isFixtureAllowed(hostname: string, port: number | string | null | undefined): boolean {
  if (process.env.SCANNER_ALLOW_LOCAL_FIXTURES !== 'true') return false;
  if (process.env.NODE_ENV === 'production') return false;
  const host = cleanHostname(hostname);
  if (host !== '127.0.0.1' && host !== 'localhost') return false;
  const p = typeof port === 'string' ? Number(port) : port;
  return typeof p === 'number' && Number.isInteger(p) && p >= 4100 && p <= 4199;
}

/** Static (no DNS) host-name policy. Returns a reason when the name itself is forbidden. */
export function forbiddenHostnameReason(hostname: string): string | null {
  const host = cleanHostname(hostname);
  if (!host) return 'empty host';
  if (isIpLiteral(host)) {
    const v = classifyIp(host);
    return v.public ? null : `address is not public (${v.reason})`;
  }
  if (FORBIDDEN_HOSTS.has(host)) return 'local host name';
  for (const s of FORBIDDEN_SUFFIXES) if (host.endsWith(s)) return `reserved suffix ${s}`;
  if (!host.includes('.')) return 'single-label host name';
  if (!/^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)*$/.test(host)) return 'malformed host name';
  return null;
}

/**
 * Normalise what a user typed into a scannable URL. Uses the WHATWG parser, so exotic IP spellings
 * (decimal http://2130706433/, hex http://0x7f.1/, octal) are canonicalised to dotted form BEFORE the
 * private-range check, and userinfo tricks (http://example.com@127.0.0.1/) resolve to the real host.
 */
export function normalizeTargetUrl(input: string): NormalizeResult {
  if (typeof input !== 'string') return { ok: false, reason: 'invalid', message: 'Enter a website address.' };
  let raw = input.trim();
  if (!raw || raw.length > 2048 || /[\s\u0000-\u001f<>"`{}|\\^]/.test(raw)) return { ok: false, reason: 'invalid', message: 'That does not look like a website address.' };
  const hadScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  if (!hadScheme) {
    if (/^(mailto|javascript|data|file|tel|sms|ftp|blob|about|chrome|view-source|ws|wss|gopher|vbscript):/i.test(raw)) {
      return { ok: false, reason: 'unsupported_scheme', message: 'Only http and https websites can be scanned.' };
    }
    raw = raw.replace(/^\/\//, '');
    raw = `https://${raw}`;
  }
  let u: URL;
  try { u = new URL(raw); } catch { return { ok: false, reason: 'invalid', message: 'That does not look like a website address.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'unsupported_scheme', message: 'Only http and https websites can be scanned.' };
  const hostname = cleanHostname(u.hostname);
  if (!hostname) return { ok: false, reason: 'invalid', message: 'That does not look like a website address.' };
  const explicitPort = u.port ? Number(u.port) : null;
  const port = explicitPort ?? defaultPort(u.protocol);

  const fixture = isFixtureAllowed(hostname, port);
  if (fixture && !hadScheme) u.protocol = 'http:';
  if (!fixture) {
    const why = forbiddenHostnameReason(hostname);
    if (why) return { ok: false, reason: 'forbidden_host', message: `This address cannot be scanned (${why}).` };
    if (!ALLOWED_PORTS.has(port)) return { ok: false, reason: 'forbidden_host', message: `Port ${port} cannot be scanned.` };
  }
  u.username = ''; u.password = ''; u.hash = '';
  // Trailing-dot hosts: rebuild with the cleaned name so "example.com." and "example.com" are one site.
  if (u.hostname.endsWith('.')) u.hostname = hostname;
  return { ok: true, url: u.href, hostname };
}

export type HostVerdict = { ok: true; addresses: string[] } | { ok: false; reason: string };

/** Resolves a host name to every address a socket could connect to (A and AAAA). */
export type HostLookup = (host: string) => Promise<Array<{ address: string; family: number }>>;

/** getaddrinfo via the libuv thread pool (what a socket would really use, /etc/hosts included). */
export const systemLookup: HostLookup = (host) => lookup(host, { all: true, verbatim: true });

/**
 * Resolve ALL A/AAAA records (getaddrinfo, i.e. what a socket would really connect to, incl. /etc/hosts)
 * and reject when ANY of them is not a public unicast address. A hostname that mixes one public and one
 * private record is a classic SSRF trick, hence "any", not "all".
 *
 * DNS rebinding: a name can re-resolve to a different address after this check. Callers in this codebase
 * therefore connect to the returned addresses (pinned lookup in ./http and ./proxy) instead of resolving
 * again. Production must still run the scanner in an isolated container behind an egress-filtering proxy.
 *
 * `resolveHost` lets NetworkGuard bound lookups (timeout, concurrency, distinct names per scan); a lookup
 * that throws becomes `dns_failure:<code>` (never "public").
 */
export async function assertPublicHost(hostname: string, port?: number, resolveHost: HostLookup = systemLookup): Promise<HostVerdict> {
  const host = cleanHostname(hostname);
  if (!host) return { ok: false, reason: 'empty host' };
  if (isFixtureAllowed(host, port)) return { ok: true, addresses: ['127.0.0.1'] };
  const why = forbiddenHostnameReason(host);
  if (why) return { ok: false, reason: why };
  if (isIpLiteral(host)) {
    const v = classifyIp(host);
    return v.public ? { ok: true, addresses: [v.address] } : { ok: false, reason: v.reason };
  }
  let records: Array<{ address: string; family: number }>;
  try {
    records = await resolveHost(host);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? 'DNS_ERROR';
    return { ok: false, reason: `dns_failure:${code}` };
  }
  if (!records.length) return { ok: false, reason: 'dns_failure:ENODATA' };
  const addresses: string[] = [];
  for (const r of records) {
    const v = classifyIp(r.address);
    if (!v.public) return { ok: false, reason: `resolves to a non-public address (${v.reason})` };
    addresses.push(v.address);
  }
  // Prefer IPv4 first: many scan hosts have no IPv6 route.
  addresses.sort((a, b) => Number(a.includes(':')) - Number(b.includes(':')));
  return { ok: true, addresses };
}
