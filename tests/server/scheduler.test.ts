import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import { PLANS } from '@/lib/plans';
import { sha256 } from '@/server/crypto';
import { createArtifactSink } from '@/server/scans/artifact-sink';
import { advanceSchedule, FREE_SCAN_RETENTION_DAYS, runRetention, schedulerTick } from '@/worker/runner';
import { db, getScan, makeOrg, makeScan, makeSite, makeUser, resetDb, TEST_STORAGE } from './helpers';
import { TINY_PNG } from './fake-engine';

const DAY = 864e5;
const site = async (id: string) => (await db().select().from(schema.sites).where(eq(schema.sites.id, id)))[0];
const scansOf = (siteId: string) => db().select().from(schema.scans).where(eq(schema.scans.siteId, siteId));

beforeEach(async () => { await resetDb(); });

describe('advanceSchedule', () => {
  it('moves one period ahead, keeping the time of day, and skips missed periods', () => {
    const prev = new Date('2026-12-01T06:30:00Z');
    expect(advanceSchedule(prev, 'daily', new Date('2026-12-01T07:00:00Z')).toISOString()).toBe('2026-12-02T06:30:00.000Z');
    expect(advanceSchedule(prev, 'weekly', new Date('2026-12-01T07:00:00Z')).toISOString()).toBe('2026-12-08T06:30:00.000Z');
    // worker was down for 10 days: next run is the first slot after now, not a backlog
    expect(advanceSchedule(prev, 'daily', new Date('2026-12-11T08:00:00Z')).toISOString()).toBe('2026-12-12T06:30:00.000Z');
    expect(advanceSchedule(prev, 'weekly', new Date('2026-12-20T08:00:00Z')).toISOString()).toBe('2026-12-22T06:30:00.000Z');
  });
});

describe('schedulerTick', () => {
  it('enqueues a scheduled scan for a due site and advances next_scan_at by the period', async () => {
    const { orgId } = await makeOrg({ plan: 'professional' });
    const due = new Date(Date.now() - 60_000);
    const weekly = await makeSite(orgId, { schedule: 'weekly', nextScanAt: due });
    const daily = await makeSite(orgId, { schedule: 'daily', nextScanAt: due });
    const res = await schedulerTick({ db: db() });
    expect(res).toMatchObject({ due: 2, enqueued: 2, skipped: [] });
    const [w] = await scansOf(weekly.id);
    expect(w).toMatchObject({ origin: 'scheduled', status: 'queued', kind: 'public', orgId, createdBy: null });
    expect(w.limits).toEqual(PLANS.professional.scan);
    expect((await site(weekly.id)).nextScanAt!.getTime()).toBe(due.getTime() + 7 * DAY);
    expect((await site(daily.id)).nextScanAt!.getTime()).toBe(due.getTime() + DAY);
    // second tick: nothing is due any more
    expect(await schedulerTick({ db: db() })).toMatchObject({ due: 0, enqueued: 0 });
    expect(await scansOf(weekly.id)).toHaveLength(1);
  });

  it('ignores manual, not-yet-due and archived sites', async () => {
    const { orgId } = await makeOrg();
    await makeSite(orgId, { schedule: 'manual' });
    await makeSite(orgId, { schedule: 'weekly', nextScanAt: new Date(Date.now() + DAY) });
    await makeSite(orgId, { schedule: 'weekly', nextScanAt: new Date(Date.now() - DAY), archived: true });
    expect(await schedulerTick({ db: db() })).toMatchObject({ due: 0, enqueued: 0 });
    expect(await db().select().from(schema.scans)).toHaveLength(0);
  });

  it('skips a schedule the plan does not allow (and still advances it)', async () => {
    const { orgId } = await makeOrg({ plan: 'starter' }); // starter: manual + weekly
    const due = new Date(Date.now() - 1000);
    const s = await makeSite(orgId, { schedule: 'daily', nextScanAt: due });
    const res = await schedulerTick({ db: db() });
    expect(res.enqueued).toBe(0);
    expect(res.skipped).toEqual([{ siteId: s.id, reason: 'schedule_not_in_plan' }]);
    expect(await scansOf(s.id)).toHaveLength(0);
    expect((await site(s.id)).nextScanAt!.getTime()).toBeGreaterThan(Date.now());
  });

  it('respects the monthly scan allowance and the one-active-scan-per-site rule', async () => {
    const { orgId } = await makeOrg({ plan: 'starter' });
    const s = await makeSite(orgId, { schedule: 'weekly', nextScanAt: new Date(Date.now() - 1000) });
    for (let i = 0; i < PLANS.starter.scansPerMonth; i++) await makeScan({ orgId, siteId: s.id, host: s.hostname, status: 'completed' });
    const res = await schedulerTick({ db: db() });
    expect(res.skipped).toEqual([{ siteId: s.id, reason: 'limit_reached' }]);

    const { orgId: org2 } = await makeOrg();
    const busy = await makeSite(org2, { schedule: 'daily', nextScanAt: new Date(Date.now() - 1000) });
    await makeScan({ orgId: org2, siteId: busy.id, host: busy.hostname, status: 'running' });
    const res2 = await schedulerTick({ db: db() });
    expect(res2.skipped).toEqual([{ siteId: busy.id, reason: 'already_running' }]);
  });

  it('skips demo organizations unless SCHEDULE_DEMO is enabled', async () => {
    const { orgId } = await makeOrg({ isDemo: true });
    const s = await makeSite(orgId, { schedule: 'weekly', nextScanAt: new Date(Date.now() - 1000) });
    expect(await schedulerTick({ db: db(), includeDemo: false })).toMatchObject({ due: 0 });
    expect(await schedulerTick({ db: db(), includeDemo: true })).toMatchObject({ due: 1, enqueued: 1 });
    expect(await scansOf(s.id)).toHaveLength(1);
  });

  it('two workers ticking at the same time enqueue each due site once', async () => {
    const { orgId } = await makeOrg();
    for (let i = 0; i < 3; i++) await makeSite(orgId, { schedule: 'daily', nextScanAt: new Date(Date.now() - 1000) });
    const [a, b] = await Promise.all([schedulerTick({ db: db() }), schedulerTick({ db: db() })]);
    expect(a.enqueued + b.enqueued).toBe(3);
    expect(await db().select().from(schema.scans)).toHaveLength(3);
  });
});

describe('runRetention', () => {
  async function scanWithArtifact(opts: Parameters<typeof makeScan>[0]) {
    const scan = await makeScan(opts);
    const ref = await createArtifactSink(db(), scan).put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG });
    return { scan, file: path.join(TEST_STORAGE, 'scans', scan.id, `${ref.id}.png`) };
  }
  const exists = async (id: string) => (await db().select({ id: schema.scans.id }).from(schema.scans).where(eq(schema.scans.id, id))).length === 1;

  it('deletes anonymous free scans (rows and stored files) after 30 days, and nothing else', async () => {
    const old = new Date(Date.now() - (FREE_SCAN_RETENTION_DAYS + 1) * DAY);
    const oldFree = await scanWithArtifact({ status: 'completed', createdAt: old });
    const recentFree = await scanWithArtifact({ status: 'completed', createdAt: new Date(Date.now() - 10 * DAY) });
    const oldQueued = await makeScan({ status: 'queued', createdAt: old });
    const staff = await makeUser({ isStaff: true });
    const oldLead = await makeScan({ status: 'completed', origin: 'lead', createdAt: old });
    await db().update(schema.scans).set({ createdBy: staff }).where(eq(schema.scans.id, oldLead.id));
    expect(fs.existsSync(oldFree.file)).toBe(true);

    const res = await runRetention({ db: db() });
    expect(res.freeScansDeleted).toBe(1);
    expect(await exists(oldFree.scan.id)).toBe(false);
    expect(fs.existsSync(oldFree.file)).toBe(false);
    expect(await db().select().from(schema.artifacts).where(eq(schema.artifacts.scanId, oldFree.scan.id))).toHaveLength(0);
    expect(await exists(recentFree.scan.id)).toBe(true);
    expect(fs.existsSync(recentFree.file)).toBe(true);
    expect(await exists(oldQueued.id)).toBe(true);
    expect(await exists(oldLead.id)).toBe(true);
  });

  it('prunes organization scans older than the plan\'s history, but keeps each site\'s latest scan', async () => {
    const { orgId: freeOrg } = await makeOrg({ plan: 'free' }); // 30 days
    const { orgId: proOrg } = await makeOrg({ plan: 'professional' }); // 365 days
    const s = await makeSite(freeOrg);
    const ancient = await scanWithArtifact({ orgId: freeOrg, siteId: s.id, host: s.hostname, status: 'completed', createdAt: new Date(Date.now() - 60 * DAY) });
    const latest = await makeScan({ orgId: freeOrg, siteId: s.id, host: s.hostname, status: 'completed', createdAt: new Date(Date.now() - 45 * DAY) });
    await db().update(schema.sites).set({ lastScanId: latest.id }).where(eq(schema.sites.id, s.id));
    const recent = await makeScan({ orgId: freeOrg, siteId: s.id, host: s.hostname, status: 'failed', createdAt: new Date(Date.now() - 5 * DAY) });
    const ps = await makeSite(proOrg);
    const proOld = await makeScan({ orgId: proOrg, siteId: ps.id, host: ps.hostname, status: 'completed', createdAt: new Date(Date.now() - 100 * DAY) });

    const res = await runRetention({ db: db() });
    expect(res.orgScansDeleted).toBe(1);
    expect(await exists(ancient.scan.id)).toBe(false);
    expect(fs.existsSync(ancient.file)).toBe(false);
    expect(await exists(latest.id)).toBe(true);
    expect(await exists(recent.id)).toBe(true);
    expect(await exists(proOld.id)).toBe(true);
    expect((await getScan(latest.id)).status).toBe('completed');
  });

  it('removes expired sessions and old rate-limit windows', async () => {
    const userId = await makeUser();
    await db().insert(schema.sessions).values([
      { tokenHash: sha256('expired'), userId, expiresAt: new Date(Date.now() - DAY) },
      { tokenHash: sha256('valid'), userId, expiresAt: new Date(Date.now() + DAY) },
    ]);
    await db().execute(sql`INSERT INTO rate_limits (key, window_start, count) VALUES ('old', now() - interval '5 days', 3), ('fresh', now(), 1)`);
    const res = await runRetention({ db: db() });
    expect(res.sessionsDeleted).toBe(1);
    expect((await db().select().from(schema.sessions)).map((s) => s.tokenHash)).toEqual([sha256('valid')]);
    expect((await db().select().from(schema.rateLimits)).map((r) => r.key)).toEqual(['fresh']);
  });
});
