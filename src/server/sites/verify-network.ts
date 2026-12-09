/**
 * Network access for domain verification. HTTP goes through the engine's network guard (every redirect hop
 * is validated, private/loopback addresses are refused, connections are pinned to the validated addresses).
 * Loaded lazily so importing the sites service never pulls engine internals in until a verification runs.
 */
import { resolveTxt } from 'node:dns/promises';
import { BRAND } from '@/lib/brand';

export type FetchTextResult = { ok: true; status: number; body: string; finalUrl: string } | { ok: false; reason: string };

export interface VerificationNetwork {
  /** GET a URL as text through the network guard. Body is capped. */
  fetchText(url: string): Promise<FetchTextResult>;
  /** TXT records of a hostname (chunks joined), [] when there are none, null when DNS does not apply (IP literal). */
  resolveTxt(hostname: string): Promise<string[] | null>;
}

const MAX_BODY_BYTES = 512 * 1024;

export function defaultVerificationNetwork(): VerificationNetwork {
  return {
    async fetchText(url) {
      const { NetworkGuard, guardedRequest } = await import('@/engine/safety');
      const guard = new NetworkGuard();
      const res = await guardedRequest(guard, url, {
        method: 'GET', timeoutMs: 10_000, maxBodyBytes: MAX_BODY_BYTES, maxRedirects: 3,
        headers: { 'user-agent': `Mozilla/5.0 (compatible; ${process.env.SCANNER_USER_AGENT_SUFFIX || `${BRAND.botName}/0.1`})`, accept: 'text/html,text/plain;q=0.9,*/*;q=0.5' },
      });
      if (res.blockedByGuard) return { ok: false, reason: 'This address cannot be reached for verification (it is not a public website address).' };
      if (res.status === null) return { ok: false, reason: 'The website could not be reached.' };
      // Ownership must be proven on the site itself, not on wherever it redirects to.
      const from = new URL(url); const to = new URL(res.finalUrl);
      const bare = (h: string) => h.toLowerCase().replace(/^www\./, '');
      if (bare(from.host) !== bare(to.host)) return { ok: false, reason: `The address redirects to a different website (${to.hostname}).` };
      return { ok: true, status: res.status, body: res.body ? res.body.toString('utf8') : '', finalUrl: res.finalUrl };
    },
    async resolveTxt(hostname) {
      const { isIpLiteral } = await import('@/engine/safety');
      if (isIpLiteral(hostname) || hostname === 'localhost') return null;
      try {
        return (await resolveTxt(hostname)).map((chunks) => chunks.join(''));
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === 'ENODATA' || code === 'ENOTFOUND' || code === 'NXDOMAIN') return [];
        throw e;
      }
    },
  };
}
