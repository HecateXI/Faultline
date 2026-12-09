/**
 * Tenant isolation: org A must never read or change org B's data, through the service functions AND through
 * raw queries inside withOrg (row-level security is the real guarantee, not the WHERE clauses).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { appDb, schema } from '@/db/client';
import { resolveShareToken, withAnon, withOrg, withScanScope } from '@/db/tenant';
import type { ScanTarget } from '@/engine/types';
import { createArtifactSink } from '@/server/scans/artifact-sink';
import { persistScanResult } from '@/server/scans/persist';
import { exportOrgData } from '@/server/scans/privacy';
import {
  createSiteScan, ensureShareLink, getScanStatus, requestRetest, revokeShareLink, setIssueStatus,
} from '@/server/scans/service';
import { archiveSite, restoreSite, updateSite, verifySite } from '@/server/sites/service';
import { db, makeOrg, makeScan, makeSite, resetDb } from './helpers';
import { fakeAnalysis, fakeSnapshot, TINY_PNG } from './fake-engine';

interface Tenant { orgId: string; ownerId: string; siteId: string; scanId: string; issueId: string; findingId: string; artifactId: string; token: string }

async function tenant(host: string): Promise<Tenant> {
  const { orgId, ownerId } = await makeOrg();
  const site = await makeSite(orgId, { host });
  const scan = await makeScan({ orgId, siteId: site.id, host, status: 'running', lockedBy: 'w' });
  const art = await createArtifactSink(db(), scan).put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG, width: 1, height: 1 });
  const target: ScanTarget = { url: site.url, kind: 'public' };
  const spec = { pages: ['/'], findings: [{ key: host, checkKey: 'links.internal_broken', path: '/', withScreenshot: true }] };
  const snapshot = fakeSnapshot(target, spec, { [site.url]: art.id });
  await persistScanResult(db(), scan, snapshot, fakeAnalysis(target, spec, snapshot, { [site.url]: art.id }));
  const share = await ensureShareLink({ orgId, userId: ownerId, scanId: scan.id });
  if (!share.ok) throw new Error('share failed');
  const [issue] = await db().select().from(schema.issues).where(eq(schema.issues.orgId, orgId));
  const [finding] = await db().select().from(schema.findings).where(eq(schema.findings.orgId, orgId));
  return { orgId, ownerId, siteId: site.id, scanId: scan.id, issueId: issue.id, findingId: finding.id, artifactId: art.id, token: share.token };
}

let A: Tenant; let B: Tenant; let freeScanId: string; let freeToken: string;
beforeEach(async () => {
  await resetDb();
  A = await tenant('a.example.com');
  B = await tenant('b.example.com');
  freeToken = 'f'.repeat(32);
  freeScanId = (await makeScan({ status: 'completed', shareToken: freeToken, shareExpiresAt: new Date(Date.now() + 864e5) })).id;
});

const TENANT_TABLES = ['sites', 'scans', 'scan_pages', 'checks', 'findings', 'issues', 'artifacts'] as const;
async function countsAs(scope: (fn: (tx: Parameters<Parameters<typeof withAnon>[0]>[0]) => Promise<unknown>) => Promise<unknown>) {
  const out: Record<string, Array<string | null>> = {};
  await scope(async (tx) => {
    for (const t of TENANT_TABLES) {
      const rows = (await tx.execute(sql.raw(`SELECT DISTINCT org_id::text AS org FROM ${t} ORDER BY 1`))) as unknown as Array<{ org: string | null }>;
      out[t] = rows.map((r) => r.org);
    }
  });
  return out;
}

describe('row-level security through withOrg', () => {
  it('each org sees only its own rows in every tenant table', async () => {
    const seenByA = await countsAs((fn) => withOrg(A.orgId, A.ownerId, fn));
    for (const t of TENANT_TABLES) expect(seenByA[t], t).toEqual([A.orgId]);
    const seenByB = await countsAs((fn) => withOrg(B.orgId, null, fn));
    for (const t of TENANT_TABLES) expect(seenByB[t], t).toEqual([B.orgId]);
  });

  it('org A cannot select B\'s rows even by id', async () => {
    await withOrg(A.orgId, A.ownerId, async (tx) => {
      expect(await tx.select().from(schema.sites).where(eq(schema.sites.id, B.siteId))).toHaveLength(0);
      expect(await tx.select().from(schema.scans).where(eq(schema.scans.id, B.scanId))).toHaveLength(0);
      expect(await tx.select().from(schema.findings).where(eq(schema.findings.id, B.findingId))).toHaveLength(0);
      expect(await tx.select().from(schema.issues).where(eq(schema.issues.id, B.issueId))).toHaveLength(0);
      expect(await tx.select().from(schema.artifacts).where(eq(schema.artifacts.id, B.artifactId))).toHaveLength(0);
      expect(await tx.select().from(schema.memberships).where(eq(schema.memberships.orgId, B.orgId))).toHaveLength(0);
      expect(await tx.select().from(schema.organizations).where(eq(schema.organizations.id, B.orgId))).toHaveLength(0);
      expect(await tx.select().from(schema.auditLogs).where(eq(schema.auditLogs.orgId, B.orgId))).toHaveLength(0);
    });
  });

  it('org A cannot update or delete B\'s rows (zero rows affected)', async () => {
    await withOrg(A.orgId, A.ownerId, async (tx) => {
      expect(await tx.update(schema.sites).set({ name: 'pwned' }).where(eq(schema.sites.id, B.siteId)).returning()).toHaveLength(0);
      expect(await tx.update(schema.issues).set({ status: 'ignored' }).where(eq(schema.issues.id, B.issueId)).returning()).toHaveLength(0);
      expect(await tx.update(schema.scans).set({ shareToken: null }).where(eq(schema.scans.id, B.scanId)).returning()).toHaveLength(0);
      expect(await tx.delete(schema.findings).where(eq(schema.findings.id, B.findingId)).returning()).toHaveLength(0);
      expect(await tx.delete(schema.artifacts).where(eq(schema.artifacts.id, B.artifactId)).returning()).toHaveLength(0);
    });
    const [site] = await db().select().from(schema.sites).where(eq(schema.sites.id, B.siteId));
    expect(site.name).not.toBe('pwned');
    expect(await db().select().from(schema.findings).where(eq(schema.findings.id, B.findingId))).toHaveLength(1);
  });

  it('org A cannot insert rows into org B or move its own rows into B', async () => {
    await expect(withOrg(A.orgId, A.ownerId, (tx) => tx.insert(schema.sites).values({ orgId: B.orgId, name: 'x', url: 'https://x.example.com/', hostname: 'x.example.com', verificationToken: 't' })))
      .rejects.toThrow();
    await expect(withOrg(A.orgId, A.ownerId, (tx) => tx.update(schema.sites).set({ orgId: B.orgId }).where(eq(schema.sites.id, A.siteId))))
      .rejects.toThrow();
    await expect(withOrg(A.orgId, A.ownerId, (tx) => tx.insert(schema.scans).values({ orgId: null, targetUrl: 'https://x.example.com/', hostname: 'x.example.com', origin: 'free', limits: {} as never })))
      .rejects.toThrow();
  });
});

describe('anonymous scope and unscoped connections', () => {
  it('withAnon sees only org-less scans, never org scans or their children', async () => {
    const seen = await countsAs((fn) => withAnon(fn));
    expect(seen.scans).toEqual([null]);
    for (const t of ['sites', 'issues', 'findings', 'artifacts', 'checks', 'scan_pages'] as const) expect(seen[t], t).toEqual([]);
    await withAnon(async (tx) => {
      expect(await tx.select().from(schema.scans).where(eq(schema.scans.id, A.scanId))).toHaveLength(0);
      expect(await tx.update(schema.scans).set({ status: 'canceled' }).where(eq(schema.scans.id, A.scanId)).returning()).toHaveLength(0);
    });
  });

  it('the tenant connection without any scope returns zero rows from tenant tables', async () => {
    for (const t of [...TENANT_TABLES, 'organizations', 'memberships', 'audit_logs', 'usage_events']) {
      const rows = (await appDb().execute(sql.raw(`SELECT count(*)::int AS n FROM ${t}`))) as unknown as Array<{ n: number }>;
      expect(rows[0].n, t).toBe(0);
    }
  });

  it('staff-only tables are not readable by the tenant role at all', async () => {
    for (const t of ['leads', 'scan_optout_requests', 'contact_messages', 'worker_heartbeats']) {
      const err = await withOrg(A.orgId, A.ownerId, (tx) => tx.execute(sql.raw(`SELECT 1 FROM ${t} LIMIT 1`))).then(() => null, (e: { cause?: { code?: string } }) => e);
      expect(err?.cause?.code, t).toBe('42501'); // insufficient_privilege
    }
  });
});

describe('share tokens', () => {
  it('a token resolves only to its own scan; the scope it yields cannot reach other scans', async () => {
    expect(await resolveShareToken(A.token)).toEqual({ scanId: A.scanId, orgId: A.orgId });
    expect(await resolveShareToken(freeToken)).toEqual({ scanId: freeScanId, orgId: null });
    const r = (await resolveShareToken(A.token))!;
    const rows = await withScanScope(r.orgId, (tx) => tx.select({ id: schema.scans.id }).from(schema.scans).where(eq(schema.scans.id, B.scanId)));
    expect(rows).toHaveLength(0);
    expect(await getScanStatus({ orgId: r.orgId, scanId: r.scanId })).toMatchObject({ status: 'completed' });
    // a free-scan token's scope (anonymous) cannot see org scans
    const f = (await resolveShareToken(freeToken))!;
    expect(await getScanStatus({ orgId: f.orgId, scanId: A.scanId })).toBeNull();
  });

  it('rejects expired, revoked, wrong, short and malformed tokens', async () => {
    await db().update(schema.scans).set({ shareExpiresAt: new Date(Date.now() - 1000) }).where(eq(schema.scans.id, B.scanId));
    expect(await resolveShareToken(B.token)).toBeNull();
    await revokeShareLink({ orgId: A.orgId, userId: A.ownerId, scanId: A.scanId });
    expect(await resolveShareToken(A.token)).toBeNull();
    expect(await resolveShareToken('x'.repeat(32))).toBeNull();
    expect(await resolveShareToken(freeToken.slice(0, 20))).toBeNull();
    expect(await resolveShareToken("' OR 1=1 --" + 'a'.repeat(20))).toBeNull();
  });
});

describe('service functions refuse cross-tenant ids', () => {
  it('org A (and its owner) cannot act on B\'s site, scan or issue', async () => {
    const nf = { ok: false, code: 'not_found' };
    expect(await createSiteScan({ orgId: A.orgId, userId: A.ownerId, siteId: B.siteId, origin: 'dashboard' })).toMatchObject(nf);
    expect(await requestRetest({ orgId: A.orgId, userId: A.ownerId, issueId: B.issueId })).toMatchObject(nf);
    expect(await setIssueStatus({ orgId: A.orgId, userId: A.ownerId, issueId: B.issueId, status: 'ignored' })).toMatchObject(nf);
    expect(await ensureShareLink({ orgId: A.orgId, userId: A.ownerId, scanId: B.scanId })).toMatchObject(nf);
    expect(await revokeShareLink({ orgId: A.orgId, userId: A.ownerId, scanId: B.scanId })).toMatchObject(nf);
    expect(await getScanStatus({ orgId: A.orgId, scanId: B.scanId })).toBeNull();
    expect(await updateSite({ orgId: A.orgId, userId: A.ownerId, siteId: B.siteId, name: 'pwned' })).toMatchObject(nf);
    expect(await archiveSite({ orgId: A.orgId, userId: A.ownerId, siteId: B.siteId })).toMatchObject(nf);
    expect(await restoreSite({ orgId: A.orgId, userId: A.ownerId, siteId: B.siteId })).toMatchObject(nf);
    expect(await verifySite({ orgId: A.orgId, userId: A.ownerId, siteId: B.siteId })).toMatchObject(nf);
    const [issueB] = await db().select().from(schema.issues).where(eq(schema.issues.id, B.issueId));
    expect(issueB.status).toBe('open');
    const [siteB] = await db().select().from(schema.sites).where(eq(schema.sites.id, B.siteId));
    expect(siteB).toMatchObject({ name: 'b.example.com', archivedAt: null });
    expect(await db().select().from(schema.scans).where(eq(schema.scans.siteId, B.siteId))).toHaveLength(1);
  });

  it('a user cannot act in an organization they are not a member of by passing its id', async () => {
    const forbidden = { ok: false, code: 'forbidden' };
    expect(await createSiteScan({ orgId: B.orgId, userId: A.ownerId, siteId: B.siteId, origin: 'dashboard' })).toMatchObject(forbidden);
    expect(await setIssueStatus({ orgId: B.orgId, userId: A.ownerId, issueId: B.issueId, status: 'ignored' })).toMatchObject(forbidden);
    expect(await ensureShareLink({ orgId: B.orgId, userId: A.ownerId, scanId: B.scanId })).toMatchObject(forbidden);
    expect(await revokeShareLink({ orgId: B.orgId, userId: A.ownerId, scanId: B.scanId })).toMatchObject(forbidden);
    expect(await updateSite({ orgId: B.orgId, userId: A.ownerId, siteId: B.siteId, name: 'pwned' })).toMatchObject(forbidden);
    expect(await archiveSite({ orgId: B.orgId, userId: A.ownerId, siteId: B.siteId })).toMatchObject(forbidden);
    expect(await verifySite({ orgId: B.orgId, userId: A.ownerId, siteId: B.siteId })).toMatchObject(forbidden);
    expect(await resolveShareToken(B.token)).not.toBeNull(); // untouched
  });

  it('the org data export contains nothing from another organization', async () => {
    const exp = (await exportOrgData(A.orgId))!;
    const text = JSON.stringify(exp);
    for (const id of [B.orgId, B.siteId, B.scanId, B.issueId, B.findingId, B.artifactId, B.ownerId, B.token, freeScanId]) expect(text).not.toContain(id);
    expect(exp.scans.map((s) => s.id)).toEqual([A.scanId]);
  });
});
