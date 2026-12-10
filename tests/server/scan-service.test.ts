import { beforeEach, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import { resolveShareToken } from '@/db/tenant';
import { FREE_SCAN_LIMITS, FREE_SCAN_RATE, PLANS } from '@/lib/plans';
import {
  addOptOut, createFreeScan, createLeadScan, createSiteScan, ensureShareLink, getScanStatus, isOptedOut, OPT_OUT_MESSAGE, requestRetest,
  revokeShareLink, setIssueStatus,
} from '@/server/scans/service';
import { addMember, db, getScan, makeOrg, makeScan, makeSite, makeUser, resetDb } from './helpers';

const DAY = 864e5;
const freeScans = () => db().select().from(schema.scans).where(eq(schema.scans.origin, 'free'));
const audits = (action: string) => db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, action));
let ipSeq = 0;
const ip = () => `iphash-${++ipSeq}`;

beforeEach(async () => { await resetDb(); });

describe('createFreeScan', () => {
  it('creates an anonymous, passive, small scan with a 30-day share token', async () => {
    const res = await createFreeScan({ url: 'Example-Shop.com/some/page', ipHash: 'abc123' });
    expect(res).toMatchObject({ ok: true, reused: false });
    if (!res.ok) throw new Error('unreachable');
    expect(res.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const [s] = await freeScans();
    expect(s).toMatchObject({
      orgId: null, siteId: null, createdBy: null, kind: 'public', origin: 'free', status: 'queued', hostname: 'example-shop.com',
      targetUrl: 'https://example-shop.com/some/page', shareToken: res.token, requesterIpHash: 'abc123',
    });
    expect(s.limits).toEqual(FREE_SCAN_LIMITS);
    expect(Math.abs(s.shareExpiresAt!.getTime() - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
    expect(await resolveShareToken(res.token)).toEqual({ scanId: s.id, orgId: null });
  });

  it.each([
    ['', 'invalid_url'], ['not a url', 'invalid_url'], ['javascript:alert(1)', 'invalid_url'], ['ftp://example.com/', 'invalid_url'],
    ['http://10.0.0.5/', 'forbidden_target'], ['http://169.254.169.254/latest/meta-data', 'forbidden_target'], ['http://localhost/', 'forbidden_target'],
    ['http://2130706433/', 'forbidden_target'], ['https://example.com:22/', 'forbidden_target'], ['http://printer.local/', 'forbidden_target'],
  ])('rejects %j as %s with a plain-language message', async (url, code) => {
    const res = await createFreeScan({ url, ipHash: ip() });
    expect(res).toMatchObject({ ok: false, code });
    if (!res.ok) expect(res.message).not.toMatch(/Error|stack|undefined/);
    expect(await freeScans()).toHaveLength(0);
  });

  it('dedupes: a queued/running scan of the same host is returned instead of creating another', async () => {
    const a = await createFreeScan({ url: 'https://dedupe.example.com/', ipHash: ip() });
    const b = await createFreeScan({ url: 'dedupe.example.com/contact', ipHash: ip() });
    expect(a.ok && b.ok && b.reused && a.token === b.token).toBe(true);
    const [s] = await freeScans();
    await db().update(schema.scans).set({ status: 'running' }).where(eq(schema.scans.id, s.id));
    const c = await createFreeScan({ url: 'http://dedupe.example.com', ipHash: ip() });
    expect(c).toMatchObject({ ok: true, reused: true });
    expect(await freeScans()).toHaveLength(1);
  });

  it('does not reuse a blocked or canceled scan (the visitor may try again after fixing the problem)', async () => {
    const first = await createFreeScan({ url: 'blocked-once.example.com', ipHash: ip() });
    if (!first.ok) throw new Error('expected ok');
    await db().update(schema.scans).set({ status: 'blocked', finishedAt: new Date() }).where(eq(schema.scans.origin, 'free'));
    const again = await createFreeScan({ url: 'blocked-once.example.com', ipHash: ip() });
    expect(again).toMatchObject({ ok: true, reused: false });
    await db().update(schema.scans).set({ status: 'canceled', finishedAt: new Date() }).where(eq(schema.scans.origin, 'free'));
    // the per-host daily allowance (2) is now used up, so a third new scan is refused rather than reused
    expect(await createFreeScan({ url: 'blocked-once.example.com', ipHash: ip() })).toMatchObject({ ok: false, code: 'rate_limited' });
  });

  it('reuses a completed scan from the last 24 hours, but not an older or failed one', async () => {
    const first = await createFreeScan({ url: 'reuse.example.com', ipHash: ip() });
    if (!first.ok) throw new Error('expected ok');
    const [s] = await freeScans();
    await db().update(schema.scans).set({ status: 'completed', finishedAt: new Date(Date.now() - 2 * 3600_000) }).where(eq(schema.scans.id, s.id));
    expect(await createFreeScan({ url: 'reuse.example.com', ipHash: ip() })).toEqual({ ok: true, token: first.token, reused: true });

    await db().update(schema.scans).set({ finishedAt: new Date(Date.now() - 25 * 3600_000) }).where(eq(schema.scans.id, s.id));
    const fresh = await createFreeScan({ url: 'reuse.example.com', ipHash: ip() });
    expect(fresh).toMatchObject({ ok: true, reused: false });
    if (fresh.ok) expect(fresh.token).not.toBe(first.token);

    await db().update(schema.scans).set({ status: 'failed', finishedAt: new Date() }).where(eq(schema.scans.origin, 'free'));
    await db().delete(schema.rateLimits); // a new day (the per-host daily limit is covered below)
    expect(await createFreeScan({ url: 'reuse.example.com', ipHash: ip() })).toMatchObject({ ok: true, reused: false });
  });

  it('simultaneous requests for one host share a single scan', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => createFreeScan({ url: 'burst.example.com', ipHash: ip() })));
    const tokens = new Set(results.map((r) => (r.ok ? r.token : r.code)));
    expect(tokens.size).toBe(1);
    expect(results.filter((r) => r.ok && !r.reused)).toHaveLength(1);
    expect(await freeScans()).toHaveLength(1);
    // only the request that created the scan used up the host's daily allowance
    const [hostDay] = (await db().execute(sql`SELECT count FROM rate_limits WHERE key = 'freescan:host:d:burst.example.com'`)) as unknown as Array<{ count: number }>;
    expect(hostDay.count).toBe(1);
  });

  it(`rate limits per IP per hour (${FREE_SCAN_RATE.perIpPerHour}); reused results do not count`, async () => {
    const me = ip();
    for (let i = 0; i < FREE_SCAN_RATE.perIpPerHour; i++) {
      expect(await createFreeScan({ url: `host${i}.example.com`, ipHash: me })).toMatchObject({ ok: true, reused: false });
      expect(await createFreeScan({ url: `host${i}.example.com`, ipHash: me })).toMatchObject({ ok: true, reused: true });
    }
    const limited = await createFreeScan({ url: 'one-more.example.com', ipHash: me });
    expect(limited).toMatchObject({ ok: false, code: 'rate_limited' });
    if (!limited.ok) { expect(limited.retryAfterSec).toBeGreaterThan(0); expect(limited.message).toMatch(/hour/); }
    // someone else is not affected
    expect(await createFreeScan({ url: 'one-more.example.com', ipHash: ip() })).toMatchObject({ ok: true });
  });

  it(`rate limits per IP per day (${FREE_SCAN_RATE.perIpPerDay})`, async () => {
    const me = ip();
    await db().execute(sql`INSERT INTO rate_limits (key, window_start, count)
      VALUES (${'freescan:ip:d:' + me}, to_timestamp(floor(extract(epoch from now()) / 86400) * 86400), ${FREE_SCAN_RATE.perIpPerDay})`);
    const res = await createFreeScan({ url: 'daily.example.com', ipHash: me });
    expect(res).toMatchObject({ ok: false, code: 'rate_limited' });
    if (!res.ok) expect(res.message).toMatch(/daily limit/);
  });

  it(`rate limits per hostname per day (${FREE_SCAN_RATE.perHostPerDay}) when earlier scans cannot be reused`, async () => {
    for (let i = 0; i < FREE_SCAN_RATE.perHostPerDay; i++) {
      expect(await createFreeScan({ url: 'popular.example.com', ipHash: ip() })).toMatchObject({ ok: true, reused: false });
      await db().update(schema.scans).set({ status: 'failed' }).where(eq(schema.scans.origin, 'free'));
    }
    const res = await createFreeScan({ url: 'popular.example.com', ipHash: ip() });
    expect(res).toMatchObject({ ok: false, code: 'rate_limited' });
    if (!res.ok) expect(res.message).toMatch(/already been scanned today/);
  });

  it(`global hourly limit (${FREE_SCAN_RATE.globalPerHour})`, async () => {
    await db().execute(sql`INSERT INTO rate_limits (key, window_start, count)
      VALUES ('freescan:global:h', to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), ${FREE_SCAN_RATE.globalPerHour})`);
    expect(await createFreeScan({ url: 'global.example.com', ipHash: ip() })).toMatchObject({ ok: false, code: 'rate_limited' });
  });

  it('honours opt-outs, including subdomains and www of an opted-out domain', async () => {
    await addOptOut('https://Private-Biz.com/', 'owner request');
    expect(await isOptedOut('private-biz.com')).toBe(true);
    expect(await isOptedOut('www.private-biz.com')).toBe(true);
    expect(await isOptedOut('shop.private-biz.com')).toBe(true);
    expect(await isOptedOut('notprivate-biz.com')).toBe(false);
    for (const url of ['private-biz.com', 'https://www.private-biz.com/x', 'shop.private-biz.com']) {
      expect(await createFreeScan({ url, ipHash: ip() })).toEqual({ ok: false, code: 'opted_out', message: OPT_OUT_MESSAGE });
    }
    expect(await freeScans()).toHaveLength(0);
  });
});

describe('addOptOut', () => {
  it('records the opt-out, blocks queued scans of that domain, and validates input', async () => {
    const queued = await makeScan({ host: 'www.stopme.example' });
    const running = await makeScan({ host: 'stopme.example', status: 'running' });
    const other = await makeScan({ host: 'keep.example' });
    expect(await addOptOut('stopme.example', null)).toEqual({ ok: true, hostname: 'stopme.example' });
    expect(await getScan(queued.id)).toMatchObject({ status: 'blocked', error: OPT_OUT_MESSAGE });
    expect((await getScan(running.id)).status).toBe('running'); // the worker re-checks before it starts; a running scan finishes
    expect((await getScan(other.id)).status).toBe('queued');
    expect(await addOptOut('stopme.example', 'again')).toMatchObject({ ok: true }); // idempotent
    expect(await addOptOut('not a domain', null)).toMatchObject({ ok: false, code: 'invalid_hostname' });
    expect(await audits('optout.add')).toHaveLength(2);
  });
});

describe('createSiteScan', () => {
  it('creates a queued passive scan with the plan\'s limits snapshotted', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'studio' });
    const site = await makeSite(orgId);
    const res = await createSiteScan({ orgId, userId: ownerId, siteId: site.id, origin: 'dashboard' });
    if (!res.ok) throw new Error(res.message);
    const s = await getScan(res.scanId);
    expect(s).toMatchObject({ orgId, siteId: site.id, createdBy: ownerId, kind: 'public', origin: 'dashboard', status: 'queued', targetUrl: site.url, hostname: site.hostname, shareToken: null });
    expect(s.limits).toEqual(PLANS.studio.scan);
    expect(await audits('scan.create.dashboard')).toHaveLength(1);
  });

  it('allows one active scan per site at a time, even under concurrent requests', async () => {
    const { orgId, ownerId } = await makeOrg();
    const site = await makeSite(orgId);
    const results = await Promise.all(Array.from({ length: 5 }, () => createSiteScan({ orgId, userId: ownerId, siteId: site.id, origin: 'dashboard' })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.code === 'already_running')).toBe(true);
    const [s] = await db().select().from(schema.scans);
    await db().update(schema.scans).set({ status: 'completed' }).where(eq(schema.scans.id, s.id));
    expect(await createSiteScan({ orgId, userId: ownerId, siteId: site.id, origin: 'dashboard' })).toMatchObject({ ok: true });
  });

  it('enforces the monthly allowance from this calendar month only; failed and canceled scans do not count', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'free' }); // 3 per month
    const site = await makeSite(orgId);
    const lastMonth = new Date(); lastMonth.setUTCDate(1); lastMonth.setUTCMonth(lastMonth.getUTCMonth() - 1);
    for (let i = 0; i < 5; i++) await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'completed', createdAt: lastMonth });
    await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'failed' });
    await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'canceled' });
    for (let i = 0; i < PLANS.free.scansPerMonth; i++) {
      const r = await createSiteScan({ orgId, userId: ownerId, siteId: site.id, origin: 'dashboard' });
      expect(r).toMatchObject({ ok: true });
      if (r.ok) await db().update(schema.scans).set({ status: 'completed' }).where(eq(schema.scans.id, r.scanId));
    }
    const over = await createSiteScan({ orgId, userId: ownerId, siteId: site.id, origin: 'retest' });
    expect(over).toMatchObject({ ok: false, code: 'limit_reached' });
    if (!over.ok) expect(over.message).toMatch(/3 scans per month/);
    // the scheduler (no user) is bound by the same allowance
    expect(await createSiteScan({ orgId, userId: null, siteId: site.id, origin: 'scheduled' })).toMatchObject({ ok: false, code: 'limit_reached' });
  });

  it('rejects archived sites, unknown sites, viewers, and non-members', async () => {
    const { orgId, ownerId } = await makeOrg();
    const archived = await makeSite(orgId, { archived: true });
    expect(await createSiteScan({ orgId, userId: ownerId, siteId: archived.id, origin: 'dashboard' })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await createSiteScan({ orgId, userId: ownerId, siteId: crypto.randomUUID(), origin: 'dashboard' })).toMatchObject({ ok: false, code: 'not_found' });
    expect(await createSiteScan({ orgId, userId: ownerId, siteId: 'not-a-uuid', origin: 'dashboard' })).toMatchObject({ ok: false, code: 'not_found' });
    const site = await makeSite(orgId);
    const viewer = await addMember(orgId, 'viewer');
    expect(await createSiteScan({ orgId, userId: viewer, siteId: site.id, origin: 'dashboard' })).toMatchObject({ ok: false, code: 'forbidden' });
    const outsider = await makeUser();
    expect(await createSiteScan({ orgId, userId: outsider, siteId: site.id, origin: 'dashboard' })).toMatchObject({ ok: false, code: 'forbidden' });
    const member = await addMember(orgId, 'member');
    expect(await createSiteScan({ orgId, userId: member, siteId: site.id, origin: 'dashboard' })).toMatchObject({ ok: true });
    expect(await db().select().from(schema.scans)).toHaveLength(1);
  });

  it('requestRetest re-scans the issue\'s site with origin retest', async () => {
    const { orgId, ownerId } = await makeOrg();
    const site = await makeSite(orgId);
    const [issue] = await db().insert(schema.issues).values({ orgId, siteId: site.id, fingerprint: 'fp', checkKey: 'links.internal_broken', category: 'navigation', severity: 'high', confidence: 'confirmed', title: 'Broken link' }).returning();
    const res = await requestRetest({ orgId, userId: ownerId, issueId: issue.id });
    if (!res.ok) throw new Error(res.message);
    expect(await getScan(res.scanId)).toMatchObject({ origin: 'retest', siteId: site.id });
    expect(await requestRetest({ orgId, userId: ownerId, issueId: crypto.randomUUID() })).toMatchObject({ ok: false, code: 'not_found' });
  });
});

describe('createLeadScan', () => {
  it('is staff-only and creates an org-less passive scan with a share token and Starter limits', async () => {
    const user = await makeUser();
    expect(await createLeadScan({ userId: user, url: 'prospect.example.com' })).toMatchObject({ ok: false, code: 'forbidden' });
    const staff = await makeUser({ isStaff: true });
    const res = await createLeadScan({ userId: staff, url: 'prospect.example.com' });
    if (!res.ok) throw new Error(res.message);
    const s = await getScan(res.scanId);
    expect(s).toMatchObject({ orgId: null, origin: 'lead', kind: 'public', createdBy: staff, shareToken: res.token, hostname: 'prospect.example.com' });
    expect(s.limits).toEqual(PLANS.starter.scan);
    expect(await createLeadScan({ userId: staff, url: 'http://192.168.1.1/' })).toMatchObject({ ok: false, code: 'forbidden_target' });
    await addOptOut('optout-lead.example.com', null);
    expect(await createLeadScan({ userId: staff, url: 'optout-lead.example.com' })).toMatchObject({ ok: false, code: 'opted_out' });
  });
});

describe('share links', () => {
  it('ensureShareLink creates a token once, can extend it, and is audit logged; revoke is admin-only', async () => {
    const { orgId, ownerId } = await makeOrg();
    const site = await makeSite(orgId);
    const scan = await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'completed' });
    const a = await ensureShareLink({ orgId, userId: ownerId, scanId: scan.id });
    if (!a.ok) throw new Error(a.message);
    expect(a.token).toHaveLength(32);
    expect(Math.abs(a.expiresAt!.getTime() - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
    expect(await ensureShareLink({ orgId, userId: ownerId, scanId: scan.id })).toEqual(a);
    const ext = await ensureShareLink({ orgId, userId: ownerId, scanId: scan.id, expiresInDays: 90 });
    expect(ext).toMatchObject({ ok: true, token: a.token });
    if (ext.ok) expect(Math.abs(ext.expiresAt!.getTime() - (Date.now() + 90 * DAY))).toBeLessThan(60_000);
    expect(await resolveShareToken(a.token)).toEqual({ scanId: scan.id, orgId });
    expect((await audits('scan.share.create')).length).toBe(1);
    expect((await audits('scan.share.extend')).length).toBe(1);

    const viewer = await addMember(orgId, 'viewer');
    expect(await ensureShareLink({ orgId, userId: viewer, scanId: scan.id })).toMatchObject({ ok: false, code: 'forbidden' });
    const member = await addMember(orgId, 'member');
    expect(await revokeShareLink({ orgId, userId: member, scanId: scan.id })).toMatchObject({ ok: false, code: 'forbidden' });
    expect(await revokeShareLink({ orgId, userId: ownerId, scanId: scan.id })).toEqual({ ok: true });
    expect(await resolveShareToken(a.token)).toBeNull();
    expect((await audits('scan.share.revoke')).length).toBe(1);

    const again = await ensureShareLink({ orgId, userId: member, scanId: scan.id });
    expect(again).toMatchObject({ ok: true });
    if (again.ok) expect(again.token).not.toBe(a.token);
  });

  it('an expired link is replaced by a new token', async () => {
    const { orgId, ownerId } = await makeOrg();
    const scan = await makeScan({ orgId, status: 'completed', shareToken: 'x'.repeat(32), shareExpiresAt: new Date(Date.now() - 1000) });
    expect(await resolveShareToken('x'.repeat(32))).toBeNull();
    const res = await ensureShareLink({ orgId, userId: ownerId, scanId: scan.id });
    expect(res).toMatchObject({ ok: true });
    if (res.ok) { expect(res.token).not.toBe('x'.repeat(32)); expect(await resolveShareToken(res.token)).toEqual({ scanId: scan.id, orgId }); }
  });
});

describe('getScanStatus', () => {
  it('returns the polling view for the scan in its own scope', async () => {
    const { orgId } = await makeOrg();
    const scan = await makeScan({ orgId, status: 'running' });
    await db().update(schema.scans).set({ progress: { phase: 'crawling', percent: 35, message: 'Visiting pages', pagesVisited: 2, pagesPlanned: 8, events: [] } }).where(eq(schema.scans.id, scan.id));
    expect(await getScanStatus({ orgId, scanId: scan.id })).toEqual({
      status: 'running', progress: { phase: 'crawling', percent: 35, message: 'Visiting pages', pagesVisited: 2, pagesPlanned: 8, events: [] },
      score: null, stats: {}, error: null, finishedAt: null,
    });
    const free = await makeScan({ status: 'completed', finishedAt: new Date('2026-12-01T10:00:00Z') });
    await db().update(schema.scans).set({ score: 81, stats: { findings: 4 } }).where(eq(schema.scans.id, free.id));
    expect(await getScanStatus({ orgId: null, scanId: free.id })).toMatchObject({ status: 'completed', score: 81, stats: { findings: 4 }, finishedAt: '2026-12-01T10:00:00.000Z' });
    expect(await getScanStatus({ orgId: null, scanId: scan.id })).toBeNull();
    expect(await getScanStatus({ orgId, scanId: free.id })).toBeNull();
    expect(await getScanStatus({ orgId, scanId: 'nope' })).toBeNull();
  });
});

describe('setIssueStatus', () => {
  it('sets ignored (with reason), resolved and open; audit logged; viewers cannot', async () => {
    const { orgId, ownerId } = await makeOrg();
    const site = await makeSite(orgId);
    const [issue] = await db().insert(schema.issues).values({ orgId, siteId: site.id, fingerprint: 'fp', checkKey: 'k', category: 'errors', severity: 'low', confidence: 'suspected', title: 'T' }).returning();
    const get = async () => (await db().select().from(schema.issues).where(eq(schema.issues.id, issue.id)))[0];

    expect(await setIssueStatus({ orgId, userId: ownerId, issueId: issue.id, status: 'ignored', reason: '  Intentional redirect  ' })).toEqual({ ok: true });
    expect(await get()).toMatchObject({ status: 'ignored', ignoredReason: 'Intentional redirect', resolvedAt: null });
    expect(await setIssueStatus({ orgId, userId: ownerId, issueId: issue.id, status: 'resolved' })).toEqual({ ok: true });
    const r = await get();
    expect(r.status).toBe('resolved');
    expect(r.resolvedAt).toBeInstanceOf(Date);
    expect(r.ignoredReason).toBeNull();
    expect(await setIssueStatus({ orgId, userId: ownerId, issueId: issue.id, status: 'open' })).toEqual({ ok: true });
    expect(await get()).toMatchObject({ status: 'open', resolvedAt: null });

    const viewer = await addMember(orgId, 'viewer');
    expect(await setIssueStatus({ orgId, userId: viewer, issueId: issue.id, status: 'ignored' })).toMatchObject({ ok: false, code: 'forbidden' });
    const logs = await db().select().from(schema.auditLogs).where(and(eq(schema.auditLogs.orgId, orgId), eq(schema.auditLogs.targetId, issue.id))).orderBy(schema.auditLogs.id);
    expect(logs.map((l) => l.action)).toEqual(['issue.ignored', 'issue.resolved', 'issue.open']);
    expect(logs[0].meta).toMatchObject({ previous: 'open', manual: true, reason: 'Intentional redirect' });
  });
});
