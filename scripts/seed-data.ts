/**
 * Shared definitions for the development seeds (scripts/seed.ts, scripts/seed-scans.ts).
 * Demo data is always flagged: the demo organization has is_demo = true and its name says "Demo".
 */
import { NetworkGuard, guardedRequest } from '@/engine/safety';
import { BRAND } from '@/lib/brand';

const brandSlug = BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** Staff account for local development ("founder@faultline.local" while the product name is the codename). */
export const SEED_STAFF_EMAIL = `founder@${brandSlug}.local`;
export const SEED_STAFF_NAME = 'Founder';

export const DEMO_ORG_NAME = 'Demo — fixture sites';
export const DEMO_ORG_SLUG = 'demo-fixture-sites';

/**
 * Fixture test sites served by "pnpm fixtures" on 127.0.0.1. 4107 and 4110 are deliberately not seeded as
 * monitored sites. Names are what the dashboard shows; client names make the agency view realistic, and both
 * say "fixture"/"demo" so nobody mistakes them for real businesses.
 */
export const FIXTURE_SITES: ReadonlyArray<{ port: number; name: string; clientName: string }> = [
  { port: 4101, name: 'Fixture site 4101 (demo)', clientName: 'Demo client 1' },
  { port: 4102, name: 'Fixture site 4102 (demo)', clientName: 'Demo client 2' },
  { port: 4103, name: 'Fixture site 4103 (demo)', clientName: 'Demo client 3' },
  { port: 4104, name: 'Fixture site 4104 (demo)', clientName: 'Demo client 4' },
  { port: 4105, name: 'Fixture site 4105 (demo)', clientName: 'Demo client 5' },
  { port: 4106, name: 'Fixture site 4106 (demo)', clientName: 'Demo client 6' },
  { port: 4108, name: 'Fixture site 4108 (demo)', clientName: 'Demo client 8' },
  { port: 4109, name: 'Fixture site 4109 (demo)', clientName: 'Demo client 9' },
];

export const fixtureUrl = (port: number) => `http://127.0.0.1:${port}/`;

/**
 * The fixture's own name: the <title> of its home page, fetched through the network guard (fixtures are
 * reachable only with SCANNER_ALLOW_LOCAL_FIXTURES=true). Text only, control characters removed, short.
 * Null when the fixture server is not running or the page has no title.
 */
export async function fixtureName(url: string): Promise<string | null> {
  try {
    const res = await guardedRequest(new NetworkGuard(), url, {
      method: 'GET', timeoutMs: 3000, maxBodyBytes: 64 * 1024, maxRedirects: 2,
      headers: { 'user-agent': `${BRAND.botName}/seed`, accept: 'text/html' },
    });
    if (res.status === null || res.status >= 400 || !res.body) return null;
    const m = /<title[^>]*>([\s\S]{1,400}?)<\/title>/i.exec(res.body.toString('utf8'));
    if (!m) return null;
    const text = m[1]
      .replace(/<[^>]*>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
      .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    return text ? text.slice(0, 100) : null;
  } catch {
    return null;
  }
}

/** Seeds create a staff account with a known e-mail address: never in production unless explicitly forced. */
export function assertNotProduction(script: string): void {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    console.error(`${script}: refusing to run with NODE_ENV=production (set SEED_ALLOW_PRODUCTION=true if you really mean it).`);
    process.exit(1);
  }
}
