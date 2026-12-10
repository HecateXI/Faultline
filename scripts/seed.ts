/**
 * Development seed ("pnpm seed"). Idempotent: running it again updates the same rows instead of adding more.
 *
 * Creates:
 *   - a staff user (founder@<brand>.local). Password: env SEED_PASSWORD, or generated and printed ONCE when the
 *     user is first created. On later runs the password is left alone unless SEED_PASSWORD is set.
 *   - the demo organization "Demo — fixture sites" (is_demo = true, Agency plan) with the staff user as owner
 *   - one monitored site per fixture site (127.0.0.1:4101-4106, 4108, 4109) with a client name. The site is
 *     named after the fixture itself (its home-page <title>, read through the engine's network guard) when the
 *     fixture server is running; otherwise "Fixture <port>". Re-run the seed after "pnpm fixtures" to refresh.
 *
 * It never creates scans, findings or scores: run scripts/seed-scans.ts and the worker to get real results.
 * Uses the privileged connection (seeds are allowed to; see docs/CONVENTIONS.md).
 */
import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { normalizeTargetUrl } from '@/engine/safety/url';
import { audit } from '@/server/audit';
import { randomToken } from '@/server/crypto';
import { hostKey } from '@/server/scans/service';
import { assertNotProduction, DEMO_ORG_NAME, DEMO_ORG_SLUG, FIXTURE_SITES, fixtureName, fixtureUrl, SEED_STAFF_EMAIL, SEED_STAFF_NAME } from './seed-data';

/** Same parameters as src/server/auth.ts (argon2id, OWASP minimum), so the seeded user can sign in normally. */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
/** Names this seed gives a site while its fixture is not running (current and earlier wording). */
const PLACEHOLDER_NAME = /^Fixture (site )?\d{4}( \(demo\))?$/;

async function main(): Promise<void> {
  assertNotProduction('seed');
  const envPassword = process.env.SEED_PASSWORD?.trim() || null;
  if (envPassword !== null && (envPassword.length < 10 || envPassword.length > 200)) {
    throw new Error('SEED_PASSWORD must be 10 to 200 characters long.');
  }
  const db = ownerDb();

  /* staff user */
  const [existingUser] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, SEED_STAFF_EMAIL)).limit(1);
  let userId: string;
  let printedPassword: string | null = null;
  if (existingUser) {
    userId = existingUser.id;
    await db.update(schema.users).set({
      isStaff: true,
      ...(envPassword ? { passwordHash: await hash(envPassword, ARGON) } : {}),
    }).where(eq(schema.users.id, userId));
    console.log(`staff user ${SEED_STAFF_EMAIL}: exists${envPassword ? ' (password updated from SEED_PASSWORD)' : ' (password unchanged)'}`);
  } else {
    const password = envPassword ?? randomToken(18);
    const [u] = await db.insert(schema.users).values({
      email: SEED_STAFF_EMAIL, name: SEED_STAFF_NAME, passwordHash: await hash(password, ARGON), isStaff: true,
    }).returning({ id: schema.users.id });
    userId = u.id;
    if (!envPassword) printedPassword = password;
    console.log(`staff user ${SEED_STAFF_EMAIL}: created${envPassword ? ' (password from SEED_PASSWORD)' : ''}`);
  }

  /* demo organization */
  const [existingOrg] = await db.select({ id: schema.organizations.id }).from(schema.organizations).where(eq(schema.organizations.slug, DEMO_ORG_SLUG)).limit(1);
  let orgId: string;
  if (existingOrg) {
    orgId = existingOrg.id;
    await db.update(schema.organizations).set({ name: DEMO_ORG_NAME, plan: 'agency', kind: 'agency', isDemo: true }).where(eq(schema.organizations.id, orgId));
    console.log(`organization "${DEMO_ORG_NAME}": exists (plan agency, demo)`);
  } else {
    const [o] = await db.insert(schema.organizations).values({ name: DEMO_ORG_NAME, slug: DEMO_ORG_SLUG, plan: 'agency', kind: 'agency', isDemo: true })
      .returning({ id: schema.organizations.id });
    orgId = o.id;
    console.log(`organization "${DEMO_ORG_NAME}": created (plan agency, demo)`);
  }
  await db.insert(schema.memberships).values({ orgId, userId, role: 'owner' })
    .onConflictDoUpdate({ target: [schema.memberships.orgId, schema.memberships.userId], set: { role: 'owner' } });

  /* fixture sites */
  let created = 0, updated = 0;
  const skipped: string[] = [];
  const unnamed: number[] = [];
  for (const f of FIXTURE_SITES) {
    const n = normalizeTargetUrl(fixtureUrl(f.port));
    if (!n.ok) { skipped.push(`${f.port} (${n.message})`); continue; }
    const host = hostKey(n.url);
    const name = (await fixtureName(n.url)) ?? f.name;
    if (name === f.name) unnamed.push(f.port);
    const [site] = await db.select({ id: schema.sites.id, name: schema.sites.name }).from(schema.sites)
      .where(and(eq(schema.sites.orgId, orgId), eq(schema.sites.hostname, host))).limit(1);
    if (site) {
      // Keep a real fixture name from an earlier run when the fixture server is down now.
      const keep = name === f.name && !PLACEHOLDER_NAME.test(site.name);
      await db.update(schema.sites).set({ ...(keep ? {} : { name }), clientName: f.clientName, url: n.url }).where(eq(schema.sites.id, site.id));
      updated++;
    } else {
      await db.insert(schema.sites).values({ orgId, name, clientName: f.clientName, url: n.url, hostname: host, verificationToken: randomToken(16), schedule: 'manual' });
      created++;
    }
  }
  console.log(`fixture sites: ${created} created, ${updated} updated${skipped.length ? `, ${skipped.length} skipped` : ''}`);
  if (skipped.length) {
    console.warn(`skipped: ${skipped.join('; ')}`);
    console.warn('Fixture sites on 127.0.0.1 need SCANNER_ALLOW_LOCAL_FIXTURES=true (development only).');
  }

  if (unnamed.length) console.log(`no fixture answered on port(s) ${unnamed.join(', ')}: those sites keep their placeholder or earlier name (start "pnpm fixtures" and re-run to use the fixtures' own names)`);

  const [{ n: siteCount }] = (await db.execute(sql`SELECT count(*)::int AS n FROM sites WHERE org_id = ${orgId}`)) as unknown as Array<{ n: number }>;
  await audit({ orgId, userId, action: 'seed.run', meta: { sitesCreated: created, sitesUpdated: updated } });

  console.log(`\ndemo organization ${orgId} has ${siteCount} site(s). No scans or findings were created.`);
  console.log('Next: "pnpm fixtures" (fixture sites), "pnpm worker", then "npx tsx scripts/seed-scans.ts" to scan them for real.');
  if (printedPassword) {
    console.log('\n------------------------------------------------------------------');
    console.log(`Sign in as ${SEED_STAFF_EMAIL} with this generated password.`);
    console.log('It is shown only this once; set SEED_PASSWORD and re-run the seed to change it.');
    console.log(`  ${printedPassword}`);
    console.log('------------------------------------------------------------------');
  }
}

main().then(() => process.exit(0), (e) => { console.error('seed failed:', e); process.exit(1); });
