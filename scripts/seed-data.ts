/**
 * Shared definitions for the development seeds (scripts/seed.ts, scripts/seed-scans.ts).
 * Demo data is always flagged: the demo organization has is_demo = true and its name says "Demo".
 */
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
  { port: 4101, name: 'Fixture 4101', clientName: 'Demo client 1' },
  { port: 4102, name: 'Fixture 4102', clientName: 'Demo client 2' },
  { port: 4103, name: 'Fixture 4103', clientName: 'Demo client 3' },
  { port: 4104, name: 'Fixture 4104', clientName: 'Demo client 4' },
  { port: 4105, name: 'Fixture 4105', clientName: 'Demo client 5' },
  { port: 4106, name: 'Fixture 4106', clientName: 'Demo client 6' },
  { port: 4108, name: 'Fixture 4108', clientName: 'Demo client 8' },
  { port: 4109, name: 'Fixture 4109', clientName: 'Demo client 9' },
];

export const fixtureUrl = (port: number) => `http://127.0.0.1:${port}/`;

/** Seeds create a staff account with a known e-mail address: never in production unless explicitly forced. */
export function assertNotProduction(script: string): void {
  if (process.env.NODE_ENV === 'production' && process.env.SEED_ALLOW_PRODUCTION !== 'true') {
    console.error(`${script}: refusing to run with NODE_ENV=production (set SEED_ALLOW_PRODUCTION=true if you really mean it).`);
    process.exit(1);
  }
}
