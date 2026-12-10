/**
 * GDPR functions: export everything stored for an organization, delete an organization, delete a user account.
 * Plain functions (no Next.js imports).
 *
 * Required roles (checked by callers): exportOrgData = owner; deleteOrganization = owner (or staff);
 * deleteUserAccount = the user themselves (or staff).
 */
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { withOrg } from '@/db/tenant';
import { audit } from '@/server/audit';
import { sha256 } from '@/server/crypto';
import { deleteObject, deletePrefix } from '@/server/storage';
import { scanArtifactPrefix } from './artifact-sink';
import { isUuid } from './service';

/** Copy of a row without internal fields (queue locks, pseudonymised IP hashes). */
function omit<T extends object, K extends keyof T>(row: T, keys: K[]): Omit<T, K> {
  const out = { ...row };
  for (const k of keys) delete out[k];
  return out;
}

export interface OrgDataExport {
  exportedAt: string;
  formatVersion: 1;
  organization: Record<string, unknown>;
  members: Array<{ userId: string; name: string; email: string; role: string; joinedAt: string }>;
  sites: Array<Record<string, unknown>>;
  scans: Array<Record<string, unknown>>;
  scanPages: Array<Record<string, unknown>>;
  checks: Array<Record<string, unknown>>;
  findings: Array<Record<string, unknown>>;
  issues: Array<Record<string, unknown>>;
  /** Stored files (screenshots). Keys only; the files themselves are served by /api/artifacts/<id>. */
  artifacts: Array<{ id: string; scanId: string; kind: string; storageKey: string; contentType: string; bytes: number; createdAt: string }>;
  auditLogs: Array<Record<string, unknown>>;
  usageEvents: Array<Record<string, unknown>>;
}

/**
 * Everything stored for the organization, read through the tenant connection (RLS), so it can never contain
 * another organization's rows. Internal queue fields and pseudonymised IP hashes are left out.
 */
export async function exportOrgData(orgId: string): Promise<OrgDataExport | null> {
  if (!isUuid(orgId)) return null;
  return withOrg(orgId, null, async (tx) => {
    const [org] = await tx.select().from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
    if (!org) return null;
    const members = await tx.select({ userId: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.memberships.role, joinedAt: schema.memberships.createdAt })
      .from(schema.memberships).innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
      .where(eq(schema.memberships.orgId, orgId)).orderBy(asc(schema.memberships.createdAt));
    const sites = await tx.select().from(schema.sites).where(eq(schema.sites.orgId, orgId)).orderBy(asc(schema.sites.createdAt));
    const scans = await tx.select().from(schema.scans).where(eq(schema.scans.orgId, orgId)).orderBy(asc(schema.scans.createdAt));
    const scanPages = await tx.select().from(schema.scanPages).where(eq(schema.scanPages.orgId, orgId)).orderBy(asc(schema.scanPages.createdAt));
    const checks = await tx.select().from(schema.checks).where(eq(schema.checks.orgId, orgId));
    const findings = await tx.select().from(schema.findings).where(eq(schema.findings.orgId, orgId)).orderBy(asc(schema.findings.createdAt), asc(schema.findings.rank));
    const issues = await tx.select().from(schema.issues).where(eq(schema.issues.orgId, orgId)).orderBy(asc(schema.issues.firstDetectedAt));
    const artifacts = await tx.select().from(schema.artifacts).where(eq(schema.artifacts.orgId, orgId)).orderBy(asc(schema.artifacts.createdAt));
    const auditLogs = await tx.select().from(schema.auditLogs).where(eq(schema.auditLogs.orgId, orgId)).orderBy(asc(schema.auditLogs.id));
    const usageEvents = await tx.select().from(schema.usageEvents).where(eq(schema.usageEvents.orgId, orgId)).orderBy(asc(schema.usageEvents.id));
    return {
      exportedAt: new Date().toISOString(),
      formatVersion: 1 as const,
      organization: org,
      members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
      sites,
      scans: scans.map((s) => omit(s, ['lockedBy', 'heartbeatAt', 'requesterIpHash'])),
      scanPages, checks, findings, issues,
      artifacts: artifacts.map((a) => ({ id: a.id, scanId: a.scanId, kind: a.kind, storageKey: a.storageKey, contentType: a.contentType, bytes: a.bytes, createdAt: a.createdAt.toISOString() })),
      auditLogs: auditLogs.map((a) => omit(a, ['ipHash'])),
      usageEvents,
    };
  });
}

export type DeleteOrgResult = { ok: true; scansDeleted: number } | { ok: false; code: 'not_found'; message: string };

/**
 * Permanently delete an organization: all rows (sites, scans, pages, checks, findings, issues, artifacts,
 * memberships, audit logs, usage events) and every stored artifact file. Role: owner (checked by the caller).
 */
export async function deleteOrganization(orgId: string, opts: { actorUserId?: string | null } = {}): Promise<DeleteOrgResult> {
  if (!isUuid(orgId)) return { ok: false, code: 'not_found', message: 'That organization does not exist.' };
  const db = ownerDb();
  const [org] = await db.select({ id: schema.organizations.id, branding: schema.organizations.branding }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  if (!org) return { ok: false, code: 'not_found', message: 'That organization does not exist.' };

  const scanIds = await db.transaction(async (tx) => {
    // Stop the worker from picking up anything new for this org, then remove the rows.
    await tx.execute(sql`SELECT id FROM organizations WHERE id = ${orgId} FOR UPDATE`);
    const ids = (await tx.select({ id: schema.scans.id }).from(schema.scans).where(eq(schema.scans.orgId, orgId))).map((s) => s.id);
    await tx.delete(schema.auditLogs).where(eq(schema.auditLogs.orgId, orgId));
    await tx.delete(schema.usageEvents).where(eq(schema.usageEvents.orgId, orgId));
    await tx.update(schema.sessions).set({ activeOrgId: null }).where(eq(schema.sessions.activeOrgId, orgId));
    await tx.delete(schema.organizations).where(eq(schema.organizations.id, orgId)); // cascades to memberships, sites, scans (+pages, checks, findings, artifacts rows), issues
    return ids;
  });
  // Files after the rows are gone: a crash in between leaves orphan files (harmless, unreachable), never orphan rows pointing at nothing.
  for (const id of scanIds) await deletePrefix(scanArtifactPrefix(id));
  if (org.branding?.logoKey) { try { await deleteObject(org.branding.logoKey); } catch { /* invalid or already gone */ } }
  // The deletion itself is recorded without the org id, so nothing links back to the deleted organization.
  await audit({ userId: opts.actorUserId ?? null, action: 'org.delete', targetType: 'organization', meta: { orgRef: sha256(orgId).slice(0, 12), scans: scanIds.length } });
  return { ok: true, scansDeleted: scanIds.length };
}

export type DeleteUserResult =
  | { ok: true; organizationsDeleted: string[] }
  | { ok: false; code: 'not_found' | 'sole_owner'; message: string; organizations?: Array<{ id: string; name: string }> };

/**
 * Delete a user account. Refused while the user is the only owner of an organization that has other members
 * (they must transfer ownership or remove the members first). Organizations where the user is the only
 * member are deleted with the account. Memberships in other organizations are simply removed.
 */
export async function deleteUserAccount(userId: string): Promise<DeleteUserResult> {
  if (!isUuid(userId)) return { ok: false, code: 'not_found', message: 'That account does not exist.' };
  const db = ownerDb();
  const [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!user) return { ok: false, code: 'not_found', message: 'That account does not exist.' };

  const owned = await db.select({ orgId: schema.memberships.orgId, name: schema.organizations.name }).from(schema.memberships)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.memberships.orgId))
    .where(sql`${schema.memberships.userId} = ${userId} AND ${schema.memberships.role} = 'owner'`);
  const blocking: Array<{ id: string; name: string }> = [];
  const soloOrgs: string[] = [];
  if (owned.length) {
    const others = await db.select({ orgId: schema.memberships.orgId, userId: schema.memberships.userId, role: schema.memberships.role }).from(schema.memberships)
      .where(inArray(schema.memberships.orgId, owned.map((o) => o.orgId)));
    for (const o of owned) {
      const rest = others.filter((m) => m.orgId === o.orgId && m.userId !== userId);
      if (rest.length === 0) soloOrgs.push(o.orgId);
      else if (!rest.some((m) => m.role === 'owner')) blocking.push({ id: o.orgId, name: o.name });
    }
  }
  if (blocking.length) {
    return {
      ok: false, code: 'sole_owner', organizations: blocking,
      message: `You are the only owner of ${blocking.map((b) => `"${b.name}"`).join(', ')}, which still has other members. Make someone else an owner or remove the other members before deleting your account.`,
    };
  }
  for (const orgId of soloOrgs) await deleteOrganization(orgId, { actorUserId: null });
  await db.transaction(async (tx) => {
    await tx.update(schema.auditLogs).set({ userId: null }).where(eq(schema.auditLogs.userId, userId)); // keep other orgs' audit trails, without the person
    await tx.delete(schema.users).where(eq(schema.users.id, userId)); // cascades to sessions and memberships; scans.created_by -> NULL
  });
  await audit({ action: 'user.delete', targetType: 'user', meta: { organizationsDeleted: soloOrgs.length } });
  return { ok: true, organizationsDeleted: soloOrgs };
}
