import { ALLOWED_PORTS, assertPublicHost, cleanHostname, defaultPort, isFixtureAllowed } from './url';

export type GuardVerdict =
  | { ok: true; hostname: string; port: number; addresses: string[] }
  | { ok: false; reason: string; dnsFailure?: boolean };

const WEB_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:']);

/**
 * Per-scan network guard: one instance per collectSite() call. Every outbound request (browser route
 * handler, the in-process egress proxy, the Node link checker, robots.txt) asks this object, and all of
 * them connect to the addresses it returned, so one DNS answer is validated once and then pinned for the
 * whole scan (no second resolution = no DNS-rebinding window inside a scan).
 */
export class NetworkGuard {
  private cache = new Map<string, Promise<GuardVerdict>>();
  readonly blockedLog: Array<{ url: string; reason: string }> = [];

  checkHost(hostname: string, port: number): Promise<GuardVerdict> {
    const host = cleanHostname(hostname);
    const key = `${host}:${port}`;
    let p = this.cache.get(key);
    if (!p) {
      if (this.cache.size > 2000) this.cache.clear();
      p = this.resolve(host, port);
      this.cache.set(key, p);
    }
    return p;
  }

  private async resolve(host: string, port: number): Promise<GuardVerdict> {
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { ok: false, reason: 'invalid port' };
    if (!isFixtureAllowed(host, port) && !ALLOWED_PORTS.has(port)) return { ok: false, reason: `port ${port} not allowed` };
    const v = await assertPublicHost(host, port);
    if (!v.ok) return { ok: false, reason: v.reason, dnsFailure: v.reason.startsWith('dns_failure') };
    return { ok: true, hostname: host, port, addresses: v.addresses };
  }

  /** Validate scheme + host + port of a full URL. */
  async checkUrl(rawUrl: string): Promise<GuardVerdict> {
    let u: URL;
    try { u = new URL(rawUrl); } catch { return { ok: false, reason: 'invalid url' }; }
    if (!WEB_SCHEMES.has(u.protocol)) return { ok: false, reason: `scheme ${u.protocol} not allowed` };
    const port = u.port ? Number(u.port) : defaultPort(u.protocol);
    return this.checkHost(u.hostname, port);
  }

  noteBlocked(url: string, reason: string): void {
    if (this.blockedLog.length < 500) this.blockedLog.push({ url: url.slice(0, 500), reason });
  }
}
