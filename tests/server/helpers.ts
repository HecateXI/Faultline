/** Shared helpers for tests/server. Uses the TEST database through ownerDb (allowed for tests). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';
import { sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import type { MemberRole, PlanTier, Scan } from '@/db/schema';
import type { ScanLimits } from '@/engine/types';
import { PLANS } from '@/lib/plans';
import { randomToken } from '@/server/crypto';

// Artifacts written by tests go to a throwaway directory, never the dev storage.
export const TEST_STORAGE = fs.mkdtempSync(path.join(os.tmpdir(), 'faultline-test-storage-'));
process.env.STORAGE_DIR = TEST_STORAGE;
// Removed after the importing test file has run, so test runs do not leave screenshot directories behind.
afterAll(() => { fs.rmSync(TEST_STORAGE, { recursive: true, force: true }); });
process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
process.env.IP_HASH_SALT ||= 'test-salt';

export const db = () => ownerDb();

export async function resetDb(): Promise<void> {
  const url = process.env.TEST_DATABASE_OWNER_URL ?? '';
  if (!/faultline_test/.test(url)) throw new Error('refusing to truncate: TEST_DATABASE_OWNER_URL does not point at faultline_test');
  await db().execute(sql`TRUNCATE users, organizations, sessions, memberships, sites, scans, scan_pages, artifacts, checks, issues, findings,
    leads, audit_logs, rate_limits, usage_events, scan_optouts, scan_optout_requests, contact_messages, worker_heartbeats RESTART IDENTITY CASCADE`);
}

let seq = 0;
export async function makeUser(opts: { isStaff?: boolean; name?: string } = {}): Promise<string> {
  seq++;
  const [u] = await db().insert(schema.users).values({ email: `user${seq}-${randomToken(4).toLowerCase()}@example.test`, name: opts.name ?? `User ${seq}`, passwordHash: 'x', isStaff: opts.isStaff ?? false }).returning({ id: schema.users.id });
  return u.id;
}

export async function makeOrg(opts: { plan?: PlanTier; ownerId?: string; isDemo?: boolean; name?: string } = {}): Promise<{ orgId: string; ownerId: string }> {
  seq++;
  const ownerId = opts.ownerId ?? (await makeUser());
  const [o] = await db().insert(schema.organizations).values({ name: opts.name ?? `Org ${seq}`, slug: `org-${seq}-${randomToken(4).toLowerCase()}`, plan: opts.plan ?? 'professional', isDemo: opts.isDemo ?? false }).returning({ id: schema.organizations.id });
  await db().insert(schema.memberships).values({ orgId: o.id, userId: ownerId, role: 'owner' });
  return { orgId: o.id, ownerId };
}

export async function addMember(orgId: string, role: MemberRole, userId?: string): Promise<string> {
  const id = userId ?? (await makeUser());
  await db().insert(schema.memberships).values({ orgId, userId: id, role });
  return id;
}

export async function makeSite(orgId: string, opts: { host?: string; schedule?: 'manual' | 'weekly' | 'daily'; nextScanAt?: Date | null; archived?: boolean } = {}): Promise<{ id: string; url: string; hostname: string }> {
  seq++;
  const hostname = opts.host ?? `site${seq}.example.com`;
  const url = `https://${hostname}/`;
  const [s] = await db().insert(schema.sites).values({
    orgId, name: hostname, url, hostname, verificationToken: randomToken(16), schedule: opts.schedule ?? 'manual',
    nextScanAt: opts.nextScanAt ?? null, archivedAt: opts.archived ? new Date() : null,
  }).returning({ id: schema.sites.id });
  return { id: s.id, url, hostname };
}

/** Insert a scan row directly (queue tests). */
export async function makeScan(opts: {
  orgId?: string | null; siteId?: string | null; host?: string; status?: Scan['status']; origin?: Scan['origin']; limits?: ScanLimits;
  queuedAt?: Date; createdAt?: Date; attempts?: number; lockedBy?: string | null; heartbeatAt?: Date | null; startedAt?: Date | null;
  shareToken?: string | null; shareExpiresAt?: Date | null; finishedAt?: Date | null;
} = {}): Promise<Scan> {
  seq++;
  const hostname = opts.host ?? `scan${seq}.example.com`;
  const [s] = await db().insert(schema.scans).values({
    orgId: opts.orgId ?? null, siteId: opts.siteId ?? null, targetUrl: `https://${hostname}/`, hostname, kind: 'public',
    origin: opts.origin ?? (opts.orgId ? 'dashboard' : 'free'), status: opts.status ?? 'queued', limits: opts.limits ?? PLANS.free.scan,
    attempts: opts.attempts ?? 0, lockedBy: opts.lockedBy ?? null, heartbeatAt: opts.heartbeatAt ?? null, startedAt: opts.startedAt ?? null,
    shareToken: opts.shareToken ?? null, shareExpiresAt: opts.shareExpiresAt ?? null, finishedAt: opts.finishedAt ?? null,
    ...(opts.queuedAt ? { queuedAt: opts.queuedAt } : {}), ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
  }).returning();
  return s;
}

export async function getScan(id: string): Promise<Scan> {
  const rows = await db().select().from(schema.scans).where(sql`${schema.scans.id} = ${id}`);
  if (!rows[0]) throw new Error(`scan ${id} not found`);
  return rows[0];
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const quietLog = () => {};
