import robotsParser from 'robots-parser';
import type { NetworkGuard } from '../safety/guard';
import { guardedRequest } from '../safety/http';

export interface RobotsInfo {
  /** A robots.txt answer (2xx or 4xx) was obtained. false = network error / 5xx (treated as no rules). */
  fetched: boolean;
  status: number | null;
  /** Crawl-delay for our token (or '*'), capped at 5 s; null when none. */
  crawlDelayMs: number | null;
  isAllowed(url: string): boolean;
}

/** RFC 9309: parsers must handle at least 500 KiB; we read that much and no more. */
const MAX_ROBOTS_BYTES = 500 * 1024;
const MAX_CRAWL_DELAY_MS = 5000;

/**
 * robots.txt per origin (scheme + host + port), fetched once per scan through the network guard.
 * Group selection follows RFC 9309: the group naming our product token wins, otherwise '*'.
 *
 * Status handling: 2xx -> rules apply; 4xx -> "unavailable", no restrictions (RFC 9309 2.3.1.3);
 * 5xx / network error -> we also proceed without rules but record fetched=false. RFC 9309 says to assume
 * complete disallow for 5xx; we deviate because a public scan is a single, user-requested, rate-limited
 * visit of a handful of pages, and a server that fails robots.txt usually fails the home page too, which
 * is exactly what the owner needs to hear about. Revisit if this is ever used for bulk crawling.
 */
export class RobotsCache {
  private cache = new Map<string, Promise<RobotsInfo>>();

  constructor(
    private readonly guard: NetworkGuard,
    private readonly opts: { userAgent: string; token: string; signal?: AbortSignal },
  ) {}

  get(url: string): Promise<RobotsInfo> {
    let origin: string;
    try { origin = new URL(url).origin; } catch { return Promise.resolve(allowAll(false, null)); }
    let p = this.cache.get(origin);
    if (!p) { p = this.load(origin); this.cache.set(origin, p); }
    return p;
  }

  async isAllowed(url: string): Promise<boolean> {
    return (await this.get(url)).isAllowed(url);
  }

  private async load(origin: string): Promise<RobotsInfo> {
    const robotsUrl = `${origin}/robots.txt`;
    const res = await guardedRequest(this.guard, robotsUrl, {
      method: 'GET', timeoutMs: 10_000, maxBodyBytes: MAX_ROBOTS_BYTES, maxRedirects: 5, signal: this.opts.signal,
      headers: { 'user-agent': this.opts.userAgent, accept: 'text/plain,*/*;q=0.5' },
    });
    if (res.status === null || res.status >= 500) return allowAll(false, res.status);
    if (res.status >= 400) return allowAll(true, res.status);
    if (res.status >= 300) return allowAll(true, res.status); // redirect loop / no location: treat as unavailable
    const body = res.body ? res.body.toString('utf8') : '';
    const robots = robotsParser(robotsUrl, body);
    const delay = robots.getCrawlDelay(this.opts.token);
    const token = this.opts.token;
    return {
      fetched: true, status: res.status,
      crawlDelayMs: typeof delay === 'number' && Number.isFinite(delay) && delay > 0 ? Math.min(MAX_CRAWL_DELAY_MS, Math.round(delay * 1000)) : null,
      isAllowed(url: string) {
        // robots-parser answers undefined for URLs on another origin; those are looked up via their own robots.txt.
        const verdict = robots.isAllowed(url, token);
        return verdict !== false;
      },
    };
  }
}

function allowAll(fetched: boolean, status: number | null): RobotsInfo {
  return { fetched, status, crawlDelayMs: null, isAllowed: () => true };
}
