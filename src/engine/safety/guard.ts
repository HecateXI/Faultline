import { lookup } from 'node:dns/promises';
import { ALLOWED_PORTS, assertPublicHost, cleanHostname, defaultPort, forbiddenHostnameReason, isFixtureAllowed, isIpLiteral, systemLookup, type HostLookup } from './url';

/**
 * DNS budget per scan. getaddrinfo runs on libuv's small thread pool (4 threads by default) and has no
 * timeout of its own, so a hostile page naming hundreds of hosts on a black-hole name server could stall
 * every thread-pool user in the worker (file I/O, crypto, other scans' lookups) for minutes. Each guard
 * therefore runs at most MAX_CONCURRENT_LOOKUPS lookups at a time, gives up after LOOKUP_TIMEOUT_MS
 * (queue time included; reported as dns_failure:ETIMEOUT, which callers treat as inconclusive), and
 * resolves at most MAX_DISTINCT_HOSTS names per scan (further names are refused, not resolved).
 */
export const MAX_CONCURRENT_LOOKUPS = 2;
export const LOOKUP_TIMEOUT_MS = 6000;
export const MAX_DISTINCT_HOSTS = 400;

export interface NetworkGuardOptions {
  /** Resolver used for host names (tests inject hostile answers). Defaults to getaddrinfo. */
  lookup?: HostLookup;
  maxConcurrentLookups?: number;
  lookupTimeoutMs?: number;
  maxDistinctHosts?: number;
}

function codedError(message: string, code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(message), { code });
}

export type GuardVerdict =
  | { ok: true; hostname: string; port: number; addresses: string[] }
  | { ok: false; reason: string; dnsFailure?: boolean };

const WEB_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:']);
/** "host:port" of a URL or of a CONNECT target ("example.com:443"); null for non-network schemes. */
function targetKey(target: string): string | null {
  try {
    const u = new URL(target.includes('://') ? target : `http://${target}`);
    if (!WEB_SCHEMES.has(u.protocol) || !u.hostname) return null;
    return `${cleanHostname(u.hostname)}:${u.port ? Number(u.port) : defaultPort(u.protocol)}`;
  } catch { return null; }
}

/** Names that always resolve on a working resolver; used to tell "dead domain" from "no DNS at all". */
const DNS_CANARIES = ['example.com', 'iana.org', 'wikipedia.org'];

/**
 * Per-scan network guard: one instance per collectSite() call. Every outbound request (browser route
 * handler, the in-process egress proxy, the Node link checker, robots.txt) asks this object, and all of
 * them connect to the addresses it returned, so one DNS answer is validated once and then pinned for the
 * whole scan (no second resolution = no DNS-rebinding window inside a scan).
 *
 * Residual risk (documented on purpose): the pinned answer is only as good as the resolver. A hostile
 * authoritative server can still answer differently to different scans, and anything that bypasses this
 * process (a Chromium feature that opens its own sockets) is not covered. Production therefore runs the
 * worker as non-root in an isolated container whose egress firewall denies private, link-local and
 * metadata ranges; this guard is the in-process layer, not the only one.
 */
export class NetworkGuard {
  private cache = new Map<string, Promise<GuardVerdict>>();
  private dnsHealth: Promise<boolean> | null = null;
  readonly blockedLog: Array<{ url: string; reason: string }> = [];
  /** host:port targets the guard refused during this scan. */
  private blockedTargets = new Set<string>();
  /** One DNS answer per host NAME for the whole scan (shared by all ports: one pinned answer per name). */
  private dnsAnswers = new Map<string, Promise<Array<{ address: string; family: number }>>>();
  private activeLookups = 0;
  /** Waiting lookups; called with owned=true when handed a slot, false when cancelled by close(). */
  private lookupQueue: Array<(owned: boolean) => void> = [];
  private closed = false;
  private readonly lookupFn: HostLookup;
  private readonly maxConcurrentLookups: number;
  private readonly lookupTimeoutMs: number;
  private readonly maxDistinctHosts: number;

  constructor(opts: NetworkGuardOptions = {}) {
    this.lookupFn = opts.lookup ?? systemLookup;
    this.maxConcurrentLookups = Math.max(1, opts.maxConcurrentLookups ?? MAX_CONCURRENT_LOOKUPS);
    this.lookupTimeoutMs = Math.max(1, opts.lookupTimeoutMs ?? LOOKUP_TIMEOUT_MS);
    this.maxDistinctHosts = Math.max(1, opts.maxDistinctHosts ?? MAX_DISTINCT_HOSTS);
  }

  checkHost(hostname: string, port: number): Promise<GuardVerdict> {
    const host = cleanHostname(hostname);
    const key = `${host}:${port}`;
    let p = this.cache.get(key);
    if (!p) {
      // Dropping verdicts only costs a re-check: DNS answers stay pinned in dnsAnswers for the whole scan.
      if (this.cache.size > 2000) this.cache.clear();
      p = this.resolve(host, port);
      this.cache.set(key, p);
    }
    return p;
  }

  private async resolve(host: string, port: number): Promise<GuardVerdict> {
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, reason: 'invalid port' };
    if (!isFixtureAllowed(host, port) && !ALLOWED_PORTS.has(port)) return { ok: false, reason: `port ${port} not allowed` };
    const needsDns = !isFixtureAllowed(host, port) && !isIpLiteral(host) && forbiddenHostnameReason(host) === null;
    if (needsDns && !this.dnsAnswers.has(host) && this.dnsAnswers.size >= this.maxDistinctHosts) {
      return { ok: false, reason: `more than ${this.maxDistinctHosts} distinct host names in one scan` };
    }
    const v = await assertPublicHost(host, port, (name) => this.pinnedAnswer(name));
    if (!v.ok) return { ok: false, reason: v.reason, dnsFailure: v.reason.startsWith('dns_failure') };
    return { ok: true, hostname: host, port, addresses: v.addresses };
  }

  private pinnedAnswer(name: string): Promise<Array<{ address: string; family: number }>> {
    let p = this.dnsAnswers.get(name);
    if (!p) { p = this.boundedLookup(name); this.dnsAnswers.set(name, p); }
    return p;
  }

  /** getaddrinfo with a per-scan concurrency limit and a timeout that includes the time spent queued. */
  private boundedLookup(name: string): Promise<Array<{ address: string; family: number }>> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (err: Error | null, value?: Array<{ address: string; family: number }>) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err); else resolve(value ?? []);
      };
      const timer = setTimeout(() => finish(codedError(`DNS lookup for ${name} timed out`, 'ETIMEOUT')), this.lookupTimeoutMs);
      timer.unref?.();
      const start = (owned: boolean) => {
        if (settled || this.closed || !owned) {
          finish(codedError('scan finished', 'ECANCELLED'));
          if (owned) this.releaseLookup();
          return;
        }
        let pending: Promise<Array<{ address: string; family: number }>>;
        try { pending = this.lookupFn(name); } catch (e) { pending = Promise.reject(e); }
        // The slot is held until getaddrinfo really returns (a timed-out lookup still occupies a pool thread).
        pending.then((v) => finish(null, v), (e) => finish(e as Error)).finally(() => this.releaseLookup());
      };
      if (this.activeLookups < this.maxConcurrentLookups) { this.activeLookups++; start(true); } else this.lookupQueue.push(start);
    });
  }

  private releaseLookup(): void {
    const next = this.lookupQueue.shift();
    if (next) next(true); // the slot passes straight to the next waiter
    else this.activeLookups = Math.max(0, this.activeLookups - 1);
  }

  /** End of scan: queued lookups are dropped (they fail as ECANCELLED) instead of running after the scan. */
  close(): void {
    this.closed = true;
    for (const start of this.lookupQueue.splice(0)) start(false);
  }

  /** Validate scheme + host + port of a full URL. */
  async checkUrl(rawUrl: string): Promise<GuardVerdict> {
    let u: URL;
    try { u = new URL(rawUrl); } catch { return { ok: false, reason: 'invalid url' }; }
    if (!WEB_SCHEMES.has(u.protocol)) return { ok: false, reason: `scheme ${u.protocol} not allowed` };
    const port = u.port ? Number(u.port) : defaultPort(u.protocol);
    return this.checkHost(u.hostname, port);
  }

  /**
   * Record a request the guard refused (host, address or port policy). Only for guard refusals: passivity
   * blocks (a refused form POST) must not make the site's own host look blocked. `target` is a URL or a
   * CONNECT-style "host:port".
   */
  noteBlocked(target: string, reason: string): void {
    if (this.blockedLog.length < 500) this.blockedLog.push({ url: target.slice(0, 500), reason });
    const key = targetKey(target);
    if (key && this.blockedTargets.size < 2000) this.blockedTargets.add(key);
  }

  private connectErrors = new Map<string, string>();

  /** The egress proxy could not connect to a validated host (site down): remember the socket error code. */
  noteConnectError(hostname: string, port: number, code: string): void {
    if (this.connectErrors.size < 500) this.connectErrors.set(`${cleanHostname(hostname)}:${port}`, code);
  }

  /** Last connection error for host:port during this scan (explains Chromium's opaque tunnel failures). */
  connectError(hostname: string, port: number): string | null {
    return this.connectErrors.get(`${cleanHostname(hostname)}:${port}`) ?? null;
  }

  /** Was a request to this URL's host:port refused by the guard during this scan? (Explains tunnel failures.) */
  wasBlocked(target: string): boolean {
    const key = targetKey(target);
    return key !== null && this.blockedTargets.has(key);
  }

  /**
   * Does this process have a working resolver at all? Checked once per scan, only after a DNS failure.
   * When no canary resolves either, a DNS failure says nothing about the site (it is the scanner's
   * network), so callers must treat it as inconclusive instead of "broken".
   */
  dnsResolverWorks(): Promise<boolean> {
    if (!this.dnsHealth) {
      this.dnsHealth = (async () => {
        for (const name of DNS_CANARIES) {
          try {
            const res = await Promise.race([
              lookup(name, { all: true }),
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000).unref()),
            ]);
            if (res.length) return true;
          } catch { /* try the next canary */ }
        }
        return false;
      })();
    }
    return this.dnsHealth;
  }
}
