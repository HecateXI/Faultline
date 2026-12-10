import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@/db/client';
import { PLAN_ORDER, PLANS } from '@/lib/plans';
import { addOptOut } from '@/server/scans/service';
import {
  archiveSite, createSite, extractVerificationMeta, restoreSite, updateSite, verificationTxtRecord, VERIFICATION_FILE_PATH, VERIFICATION_META_NAME, verifySite,
} from '@/server/sites/service';
import { defaultVerificationNetwork, type VerificationNetwork } from '@/server/sites/verify-network';
import { addMember, db, makeOrg, makeScan, resetDb } from './helpers';

const DAY = 864e5;
const getSite = async (id: string) => (await db().select().from(schema.sites).where(eq(schema.sites.id, id)))[0];
const audits = (action: string) => db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, action));

beforeEach(async () => { await resetDb(); });

describe('createSite', () => {
  it('normalizes the URL, stores host, name, client and a verification token, audit logged', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'agency' });
    const res = await createSite({ orgId, userId: ownerId, url: 'WWW.Bakery-Example.com/menu', clientName: '  Bakery  Ltd ' });
    if (!res.ok) throw new Error(res.message);
    const s = await getSite(res.siteId);
    expect(s).toMatchObject({ orgId, url: 'https://www.bakery-example.com/menu', hostname: 'www.bakery-example.com', name: 'www.bakery-example.com', clientName: 'Bakery Ltd', schedule: 'manual', nextScanAt: null, verifiedAt: null });
    expect(s.verificationToken).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await audits('site.create')).toHaveLength(1);
    const named = await createSite({ orgId, userId: ownerId, url: 'https://other-example.com', name: 'Main shop' });
    if (named.ok) expect((await getSite(named.siteId)).name).toBe('Main shop');
  });

  it('rejects invalid, private and opted-out addresses, duplicates, and members without admin rights', async () => {
    const { orgId, ownerId } = await makeOrg();
    expect(await createSite({ orgId, userId: ownerId, url: 'nope nope' })).toMatchObject({ ok: false, code: 'invalid_url' });
    expect(await createSite({ orgId, userId: ownerId, url: 'http://192.168.0.10/' })).toMatchObject({ ok: false, code: 'forbidden_target' });
    await addOptOut('optedout-example.com', null);
    expect(await createSite({ orgId, userId: ownerId, url: 'optedout-example.com' })).toMatchObject({ ok: false, code: 'opted_out' });
    expect(await createSite({ orgId, userId: ownerId, url: 'dup-example.com' })).toMatchObject({ ok: true });
    expect(await createSite({ orgId, userId: ownerId, url: 'https://DUP-example.com/other' })).toMatchObject({ ok: false, code: 'duplicate' });
    const member = await addMember(orgId, 'member');
    expect(await createSite({ orgId, userId: member, url: 'member-example.com' })).toMatchObject({ ok: false, code: 'forbidden' });
  });

  it('enforces the plan\'s site limit; archived sites do not count; restoring counts again', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'starter' });
    expect(PLANS.starter.maxSites).toBe(1);
    const first = await createSite({ orgId, userId: ownerId, url: 'one-example.com' });
    if (!first.ok) throw new Error(first.message);
    const second = await createSite({ orgId, userId: ownerId, url: 'two-example.com' });
    expect(second).toMatchObject({ ok: false, code: 'limit_reached' });
    if (!second.ok) expect(second.message).toMatch(/Starter plan includes 1 site/);

    expect(await archiveSite({ orgId, userId: ownerId, siteId: first.siteId })).toEqual({ ok: true });
    const third = await createSite({ orgId, userId: ownerId, url: 'two-example.com' });
    expect(third).toMatchObject({ ok: true });
    expect(await restoreSite({ orgId, userId: ownerId, siteId: first.siteId })).toMatchObject({ ok: false, code: 'limit_reached' });
    if (third.ok) await archiveSite({ orgId, userId: ownerId, siteId: third.siteId });
    expect(await restoreSite({ orgId, userId: ownerId, siteId: first.siteId })).toEqual({ ok: true });
    expect((await getSite(first.siteId)).archivedAt).toBeNull();
    // adding an archived site again points the user to restore
    expect(await createSite({ orgId, userId: ownerId, url: 'two-example.com' })).toMatchObject({ ok: false, code: 'duplicate', message: expect.stringMatching(/archived/) });
  });

  it('concurrent creates cannot exceed the limit', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'professional' }); // 3 sites
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => createSite({ orgId, userId: ownerId, url: `c${i}-example.com` })));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await db().select().from(schema.sites).where(eq(schema.sites.orgId, orgId))).toHaveLength(3);
  });
});

describe('updateSite / archiveSite', () => {
  it('accepts only schedules the plan allows and sets next_scan_at', async () => {
    const { orgId, ownerId } = await makeOrg({ plan: 'starter' });
    const res = await createSite({ orgId, userId: ownerId, url: 'sched-example.com' });
    if (!res.ok) throw new Error(res.message);
    expect(await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule: 'daily' })).toMatchObject({ ok: false, code: 'schedule_not_allowed' });
    expect(await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule: 'weekly', name: '  New  name ', clientName: 'Client' })).toEqual({ ok: true });
    let s = await getSite(res.siteId);
    expect(s).toMatchObject({ schedule: 'weekly', name: 'New name', clientName: 'Client' });
    expect(Math.abs(s.nextScanAt!.getTime() - (Date.now() + 7 * DAY))).toBeLessThan(60_000);
    expect(await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule: 'manual' })).toEqual({ ok: true });
    s = await getSite(res.siteId);
    expect(s).toMatchObject({ schedule: 'manual', nextScanAt: null });
    expect(await updateSite({ orgId, userId: ownerId, siteId: res.siteId, name: '   ' })).toMatchObject({ ok: false, code: 'invalid' });
    const viewer = await addMember(orgId, 'viewer');
    expect(await updateSite({ orgId, userId: viewer, siteId: res.siteId, name: 'x' })).toMatchObject({ ok: false, code: 'forbidden' });
    expect((await audits('site.update')).length).toBe(2);
  });

  it.each(PLAN_ORDER)('the %s plan accepts exactly the schedules it lists', async (plan) => {
    const { orgId, ownerId } = await makeOrg({ plan });
    const res = await createSite({ orgId, userId: ownerId, url: `${plan}-sched-example.com` });
    if (!res.ok) throw new Error(res.message);
    for (const schedule of ['daily', 'weekly', 'manual'] as const) {
      const r = await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule });
      expect(r.ok, `${plan} ${schedule}`).toBe(PLANS[plan].schedules.includes(schedule));
    }
  });

  it('archiving stops the schedule and cancels queued scans; a running scan is left to finish', async () => {
    const { orgId, ownerId } = await makeOrg();
    const res = await createSite({ orgId, userId: ownerId, url: 'arch-example.com' });
    if (!res.ok) throw new Error(res.message);
    await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule: 'daily' });
    const queued = await makeScan({ orgId, siteId: res.siteId, host: 'arch-example.com' });
    expect(await archiveSite({ orgId, userId: ownerId, siteId: res.siteId })).toEqual({ ok: true });
    expect(await getSite(res.siteId)).toMatchObject({ schedule: 'manual', nextScanAt: null });
    const [scan] = await db().select().from(schema.scans).where(eq(schema.scans.id, queued.id));
    expect(scan.status).toBe('canceled');
    expect(await archiveSite({ orgId, userId: ownerId, siteId: res.siteId })).toEqual({ ok: true }); // idempotent
    expect(await audits('site.archive')).toHaveLength(1);
    expect(await updateSite({ orgId, userId: ownerId, siteId: res.siteId, schedule: 'weekly' })).toMatchObject({ ok: false, code: 'invalid' });
  });
});

describe('verification helpers', () => {
  it('extracts the verification meta tag content as text from untrusted HTML', () => {
    expect(VERIFICATION_META_NAME).toBe('faultline-verification');
    expect(VERIFICATION_FILE_PATH).toBe('/.well-known/faultline-verification.txt');
    expect(verificationTxtRecord('abc')).toBe('faultline-verification=abc');
    expect(extractVerificationMeta('<head><META NAME="Faultline-Verification" CONTENT="tok1"></head>')).toEqual(['tok1']);
    expect(extractVerificationMeta(`<meta content='tok2' name='faultline-verification' />`)).toEqual(['tok2']);
    expect(extractVerificationMeta('<meta name=faultline-verification content=tok3>')).toEqual(['tok3']);
    expect(extractVerificationMeta('<meta data-name="faultline-verification" content="nope"><meta name="other" content="x">')).toEqual([]);
    expect(extractVerificationMeta('<p>faultline-verification tok4</p>')).toEqual([]);
  });
});

describe('verifySite (real HTTP through the network guard, local server on 4150-4199)', () => {
  let server: http.Server;
  let port = 0;
  let route: (req: http.IncomingMessage, res: http.ServerResponse) => void = (_q, r) => { r.statusCode = 404; r.end(); };

  beforeAll(async () => {
    server = http.createServer((q, r) => route(q, r));
    for (let p = 4150 + Math.floor(Math.random() * 40); ; p++) {
      if (p > 4199) throw new Error('no free port in 4150-4199');
      const ok = await new Promise<boolean>((resolve) => {
        server.once('error', () => resolve(false));
        server.listen(p, '127.0.0.1', () => resolve(true));
      });
      if (ok) { port = (server.address() as AddressInfo).port; break; }
    }
  });
  afterAll(async () => { await new Promise((r) => server.close(r)); });

  async function localSite(plan: 'professional' | 'agency' = 'professional') {
    const { orgId, ownerId } = await makeOrg({ plan });
    const res = await createSite({ orgId, userId: ownerId, url: `http://127.0.0.1:${port}/` });
    if (!res.ok) throw new Error(res.message);
    const s = await getSite(res.siteId);
    return { orgId, ownerId, siteId: s.id, token: s.verificationToken };
  }
  const html = (head: string) => (_q: http.IncomingMessage, r: http.ServerResponse) => { r.setHeader('content-type', 'text/html'); r.end(`<!doctype html><html><head>${head}</head><body>Hi</body></html>`); };

  it('succeeds with the meta tag on the home page and records the method', async () => {
    const s = await localSite();
    route = html(`<title>x</title><meta name="faultline-verification" content="${s.token}">`);
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId })).toEqual({ ok: true, method: 'meta' });
    expect(await getSite(s.siteId)).toMatchObject({ verificationMethod: 'meta' });
    expect((await getSite(s.siteId)).verifiedAt).toBeInstanceOf(Date);
    expect(await audits('site.verify')).toHaveLength(1);
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId })).toEqual({ ok: true, method: 'meta', alreadyVerified: true });
  });

  it('succeeds with the well-known file', async () => {
    const s = await localSite();
    const paths: string[] = [];
    route = (q, r) => {
      paths.push(q.url ?? '');
      if (q.url === VERIFICATION_FILE_PATH) { r.setHeader('content-type', 'text/plain'); r.end(`${s.token}\n`); } else html('<title>no tag</title>')(q, r);
    };
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId })).toEqual({ ok: true, method: 'file' });
    expect(paths).toEqual(['/', VERIFICATION_FILE_PATH]);
  });

  it('fails clearly when nothing matches, listing what was tried (wrong token, missing file, no DNS for an IP)', async () => {
    const s = await localSite();
    route = (q, r) => {
      if (q.url === VERIFICATION_FILE_PATH) { r.statusCode = 404; r.end('not found'); } else html('<meta name="faultline-verification" content="someone-elses-token">')(q, r);
    };
    const res = await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId });
    expect(res).toMatchObject({ ok: false, code: 'not_verified' });
    if (res.ok || res.code !== 'not_verified') throw new Error('unreachable');
    expect(res.attempts?.map((a) => [a.method, a.ok])).toEqual([['meta', false], ['file', false], ['dns', false]]);
    expect(res.attempts?.[0].detail).toMatch(/does not match/);
    expect(res.attempts?.[1].detail).toMatch(/HTTP 404/);
    expect(res.attempts?.[2].detail).toMatch(/not possible/);
    expect((await getSite(s.siteId)).verifiedAt).toBeNull();
    expect(await audits('site.verify_failed')).toHaveLength(1);
  });

  it('does not accept proof served by a different website after a redirect', async () => {
    const s = await localSite();
    route = (q, r) => {
      // the "other website" (a different host name) does carry a valid tag: it must still not count
      if (q.headers.host?.startsWith('localhost')) return html(`<meta name="faultline-verification" content="${s.token}">`)(q, r);
      r.statusCode = 302; r.setHeader('location', `http://localhost:${port}/elsewhere`); r.end();
    };
    const res = await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId });
    expect(res).toMatchObject({ ok: false, code: 'not_verified' });
    if (!res.ok && res.code === 'not_verified') expect(res.attempts?.[0].detail).toMatch(/redirects to a different website/);
  });

  it('succeeds with a DNS TXT record (resolver injected; the HTTP checks still run for real)', async () => {
    const s = await localSite();
    route = html('<title>nothing</title>');
    const real = defaultVerificationNetwork();
    const asked: string[] = [];
    const network: VerificationNetwork = { fetchText: real.fetchText, resolveTxt: async (h) => { asked.push(h); return ['v=spf1 -all', verificationTxtRecord(s.token)]; } };
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId }, { network })).toEqual({ ok: true, method: 'dns' });
    expect(asked).toEqual(['127.0.0.1']);
  });

  it('only admins can verify; attempts are rate limited per site', async () => {
    const s = await localSite();
    const member = await addMember(s.orgId, 'member');
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: member })).toMatchObject({ ok: false, code: 'forbidden' });
    route = html('');
    const network: VerificationNetwork = { fetchText: async () => ({ ok: false, reason: 'offline' }), resolveTxt: async () => [] };
    for (let i = 0; i < 10; i++) expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId }, { network })).toMatchObject({ code: 'not_verified' });
    expect(await verifySite({ orgId: s.orgId, siteId: s.siteId, userId: s.ownerId }, { network })).toMatchObject({ ok: false, code: 'rate_limited' });
  });

  it('the network guard refuses private addresses during verification', async () => {
    const real = defaultVerificationNetwork();
    expect(await real.fetchText('http://10.1.2.3/')).toMatchObject({ ok: false, reason: expect.stringMatching(/cannot be reached for verification/) });
    expect(await real.fetchText(`http://127.0.0.1:22/`)).toMatchObject({ ok: false });
  });
});
