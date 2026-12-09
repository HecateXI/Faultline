/**
 * Enqueue one dashboard scan per demo fixture site ("npx tsx scripts/seed-scans.ts"; run "pnpm seed" first).
 *
 * This only QUEUES scans through the normal scan service (plan limits, one active scan per site). The worker
 * then runs the real engine against the fixture server and stores whatever it really finds. Nothing is
 * fabricated here: no findings, no scores. Sites whose fixture port is not listening are skipped (pass
 * --include-unreachable to queue them anyway; the worker then honestly records "could not reach this website").
 */
import 'dotenv/config';
import net from 'node:net';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { createSiteScan } from '@/server/scans/service';
import { assertNotProduction, DEMO_ORG_SLUG, SEED_STAFF_EMAIL } from './seed-data';

/** TCP-level check only (no HTTP request): is anything listening on the fixture port? */
function portOpen(host: string, port: number, timeoutMs = 1000): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    const done = (ok: boolean) => { s.destroy(); resolve(ok); };
    s.setTimeout(timeoutMs, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

async function main(): Promise<void> {
  assertNotProduction('seed-scans');
  const db = ownerDb();
  const [org] = await db.select({ id: schema.organizations.id, isDemo: schema.organizations.isDemo }).from(schema.organizations)
    .where(eq(schema.organizations.slug, DEMO_ORG_SLUG)).limit(1);
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, SEED_STAFF_EMAIL)).limit(1);
  if (!org || !user) throw new Error('The demo organization or staff user does not exist yet. Run "pnpm seed" first.');
  if (!org.isDemo) throw new Error(`Organization ${DEMO_ORG_SLUG} is not flagged as demo; refusing to touch it.`);

  const sites = await db.select({ id: schema.sites.id, name: schema.sites.name, url: schema.sites.url, hostname: schema.sites.hostname })
    .from(schema.sites).where(and(eq(schema.sites.orgId, org.id), isNull(schema.sites.archivedAt))).orderBy(schema.sites.hostname);
  if (!sites.length) throw new Error('The demo organization has no active sites. Run "pnpm seed" first.');

  const includeUnreachable = process.argv.includes('--include-unreachable');
  let queued = 0;
  const down: string[] = [];
  for (const site of sites) {
    const u = new URL(site.url);
    const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
    if (!(await portOpen(u.hostname, port))) {
      down.push(site.hostname);
      if (!includeUnreachable) { console.log(`skipped  ${site.hostname.padEnd(16)} ${site.name}  (nothing is listening on port ${port})`); continue; }
    }
    const res = await createSiteScan({ orgId: org.id, userId: user.id, siteId: site.id, origin: 'dashboard' });
    if (res.ok) { queued++; console.log(`queued   ${site.hostname.padEnd(16)} ${site.name}  scan ${res.scanId}`); }
    else console.log(`skipped  ${site.hostname.padEnd(16)} ${site.name}  (${res.code}: ${res.message})`);
  }
  console.log(`\n${queued} scan(s) queued for the worker.`);

  if (down.length && !includeUnreachable) {
    console.warn(`No fixture server answered on ${down.join(', ')}. Start it with "pnpm fixtures" and run this again`);
    console.warn('(or pass --include-unreachable to queue them anyway; they would be recorded as "could not reach this website").');
  }
  const [hb] = (await db.execute(sql`SELECT extract(epoch FROM now() - max(last_seen_at))::int AS sec FROM worker_heartbeats`)) as unknown as Array<{ sec: number | null }>;
  if (hb?.sec == null || hb.sec > 60) console.warn('No worker is running right now. Start one with "pnpm worker" to execute the queued scans.');
}

main().then(() => process.exit(0), (e) => { console.error('seed-scans failed:', e); process.exit(1); });
