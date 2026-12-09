import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import type { ScanTarget } from '@/engine/types';
import { audit } from '@/server/audit';
import { createArtifactSink } from '@/server/scans/artifact-sink';
import { persistScanResult } from '@/server/scans/persist';
import { deleteOrganization, deleteUserAccount, exportOrgData } from '@/server/scans/privacy';
import { addMember, db, makeOrg, makeScan, makeSite, resetDb, TEST_STORAGE } from './helpers';
import { fakeAnalysis, fakeSnapshot, TINY_PNG } from './fake-engine';

beforeEach(async () => { await resetDb(); });

/** An org with one site, one completed scan (page, check, finding, issue, artifact file) and an audit entry. */
async function populated(name: string) {
  const { orgId, ownerId } = await makeOrg({ name });
  const site = await makeSite(orgId);
  const scan = await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'running', lockedBy: 'w' });
  const art = await createArtifactSink(db(), scan).put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG });
  const target: ScanTarget = { url: site.url, kind: 'public' };
  const spec = { pages: ['/'], findings: [{ key: 'f', checkKey: 'errors.console', path: '/', withScreenshot: true }] };
  const shots = { [site.url]: art.id };
  const snapshot = fakeSnapshot(target, spec, shots);
  await persistScanResult(db(), scan, snapshot, fakeAnalysis(target, spec, snapshot, shots));
  await audit({ orgId, userId: ownerId, action: 'site.create', targetType: 'site', targetId: site.id, ipHash: 'secret-ip-hash' });
  await db().update(schema.scans).set({ requesterIpHash: 'another-ip-hash' }).where(eq(schema.scans.id, scan.id));
  return { orgId, ownerId, siteId: site.id, scanId: scan.id, artifactId: art.id, file: path.join(TEST_STORAGE, 'scans', scan.id, `${art.id}.png`) };
}
const count = async (table: string, orgId: string) =>
  ((await db().execute(sql.raw(`SELECT count(*)::int AS n FROM ${table} WHERE org_id = '${orgId}'`))) as unknown as Array<{ n: number }>)[0].n;

describe('exportOrgData', () => {
  it('returns everything stored for the org: org, members (name, email), sites, scans, findings, issues, artifact keys, audit logs', async () => {
    const a = await populated('Acme Ltd');
    const viewer = await addMember(a.orgId, 'viewer');
    await populated('Other Co');
    const exp = (await exportOrgData(a.orgId))!;
    expect(exp.formatVersion).toBe(1);
    expect(exp.organization).toMatchObject({ id: a.orgId, name: 'Acme Ltd' });
    expect(exp.members.map((m) => m.userId).sort()).toEqual([a.ownerId, viewer].sort());
    expect(exp.members.every((m) => m.email.includes('@') && m.name.length > 0 && typeof m.joinedAt === 'string')).toBe(true);
    expect(exp.sites.map((s) => s.id)).toEqual([a.siteId]);
    expect(exp.scans.map((s) => s.id)).toEqual([a.scanId]);
    expect(exp.scanPages).toHaveLength(1);
    expect(exp.checks).toHaveLength(1);
    expect(exp.findings).toHaveLength(1);
    expect(exp.issues).toHaveLength(1);
    expect(exp.artifacts).toEqual([expect.objectContaining({ id: a.artifactId, scanId: a.scanId, storageKey: `scans/${a.scanId}/${a.artifactId}.png`, contentType: 'image/png' })]);
    expect(exp.auditLogs.map((l) => l.action)).toEqual(['site.create']);
    expect(exp.usageEvents).toEqual([]);
    // internal and pseudonymised fields are left out
    const text = JSON.stringify(exp);
    expect(text).not.toContain('secret-ip-hash');
    expect(text).not.toContain('another-ip-hash');
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('Other Co');
    expect(JSON.parse(text)).toBeTruthy(); // serialisable
  });

  it('returns null for an unknown or invalid organization id', async () => {
    expect(await exportOrgData(crypto.randomUUID())).toBeNull();
    expect(await exportOrgData('nope')).toBeNull();
  });
});

describe('deleteOrganization', () => {
  it('removes every row and stored file of the org and leaves other orgs untouched', async () => {
    const a = await populated('Delete Me');
    const b = await populated('Keep Me');
    expect(fs.existsSync(a.file)).toBe(true);
    expect(await deleteOrganization(a.orgId, { actorUserId: a.ownerId })).toEqual({ ok: true, scansDeleted: 1 });
    for (const t of ['sites', 'scans', 'scan_pages', 'checks', 'findings', 'issues', 'artifacts', 'memberships', 'audit_logs', 'usage_events']) {
      expect(await count(t, a.orgId), t).toBe(0);
    }
    expect(await db().select().from(schema.organizations).where(eq(schema.organizations.id, a.orgId))).toHaveLength(0);
    expect(fs.existsSync(a.file)).toBe(false);
    expect(fs.existsSync(b.file)).toBe(true);
    for (const t of ['sites', 'scans', 'findings', 'issues', 'artifacts', 'memberships']) expect(await count(t, b.orgId), t).toBeGreaterThan(0);
    // the user account itself is not deleted with the org
    expect(await db().select().from(schema.users).where(eq(schema.users.id, a.ownerId))).toHaveLength(1);
    const [log] = await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'org.delete'));
    expect(log.orgId).toBeNull();
    expect(JSON.stringify(log)).not.toContain(a.orgId);
    expect(await deleteOrganization(a.orgId)).toMatchObject({ ok: false, code: 'not_found' });
  });
});

describe('deleteUserAccount', () => {
  it('refuses while the user is the only owner of an org that has other members', async () => {
    const a = await populated('Team');
    await addMember(a.orgId, 'admin');
    const res = await deleteUserAccount(a.ownerId);
    expect(res).toMatchObject({ ok: false, code: 'sole_owner', organizations: [{ id: a.orgId, name: 'Team' }] });
    expect(await db().select().from(schema.users).where(eq(schema.users.id, a.ownerId))).toHaveLength(1);
    expect(await count('sites', a.orgId)).toBe(1);
  });

  it('deletes orgs the user is the only member of, removes memberships elsewhere, keeps co-owned orgs', async () => {
    const solo = await populated('Solo');
    const user = solo.ownerId;
    const shared = await makeOrg({ name: 'Shared' });
    await addMember(shared.orgId, 'owner', user);
    const memberOf = await makeOrg({ name: 'Member of' });
    await addMember(memberOf.orgId, 'member', user);
    await audit({ orgId: memberOf.orgId, userId: user, action: 'issue.ignored' });

    const res = await deleteUserAccount(user);
    expect(res).toEqual({ ok: true, organizationsDeleted: [solo.orgId] });
    expect(await db().select().from(schema.users).where(eq(schema.users.id, user))).toHaveLength(0);
    expect(await db().select().from(schema.organizations).where(eq(schema.organizations.id, solo.orgId))).toHaveLength(0);
    expect(fs.existsSync(solo.file)).toBe(false);
    expect(await db().select().from(schema.organizations).where(eq(schema.organizations.id, shared.orgId))).toHaveLength(1);
    expect(await db().select().from(schema.memberships).where(eq(schema.memberships.userId, user))).toHaveLength(0);
    // other orgs keep their audit trail, without the person
    const [log] = await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.orgId, memberOf.orgId));
    expect(log.userId).toBeNull();
    expect(await deleteUserAccount(user)).toMatchObject({ ok: false, code: 'not_found' });
  });
});
