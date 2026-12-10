// TEMPORARY verification helper (deleted after use): site scan through the real services.
import 'dotenv/config';
import { and, eq } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { createSiteScan } from '@/server/scans/service';
import { createSite } from '@/server/sites/service';
import { DEMO_ORG_SLUG, SEED_STAFF_EMAIL } from './seed-data';

async function main() {
  const db = ownerDb();
  const [org] = await db.select().from(schema.organizations).where(eq(schema.organizations.slug, DEMO_ORG_SLUG));
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, SEED_STAFF_EMAIL));
  const cmd = process.argv[2];
  if (cmd === 'scan') {
    let [site] = await db.select().from(schema.sites).where(and(eq(schema.sites.orgId, org.id), eq(schema.sites.hostname, '127.0.0.1:4155')));
    if (!site) {
      const r = await createSite({ orgId: org.id, userId: user.id, url: '127.0.0.1:4155', name: 'Temporary e2e check', clientName: 'Verification' });
      console.log('createSite', r);
      [site] = await db.select().from(schema.sites).where(and(eq(schema.sites.orgId, org.id), eq(schema.sites.hostname, '127.0.0.1:4155')));
    }
    console.log('createSiteScan', await createSiteScan({ orgId: org.id, userId: user.id, siteId: site.id, origin: 'dashboard' }));
    console.log('second (should be already_running)', await createSiteScan({ orgId: org.id, userId: user.id, siteId: site.id, origin: 'dashboard' }));
  } else if (cmd === 'issues') {
    const [site] = await db.select().from(schema.sites).where(and(eq(schema.sites.orgId, org.id), eq(schema.sites.hostname, '127.0.0.1:4155')));
    const issues = await db.select().from(schema.issues).where(eq(schema.issues.siteId, site.id));
    for (const i of issues) console.log(i.status.padEnd(9), i.checkKey.padEnd(34), 'rec', i.recurrences, i.title);
    console.log('site last_score', site.lastScore, 'last_scan', site.lastScanId);
  } else if (cmd === 'cleanup') {
    const { deletePrefix } = await import('@/server/storage');
    const [site] = await db.select().from(schema.sites).where(and(eq(schema.sites.orgId, org.id), eq(schema.sites.hostname, '127.0.0.1:4155')));
    if (site) for (const s of await db.select({ id: schema.scans.id }).from(schema.scans).where(eq(schema.scans.siteId, site.id))) await deletePrefix(`scans/${s.id}`);
    const rows = await db.delete(schema.sites).where(and(eq(schema.sites.orgId, org.id), eq(schema.sites.hostname, '127.0.0.1:4155'))).returning({ id: schema.sites.id });
    console.log('deleted sites', rows.length);
  }
  process.exit(0);
}
main();
