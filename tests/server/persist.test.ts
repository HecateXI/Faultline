import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@/db/client';
import type { Issue } from '@/db/schema';
import type { ScanTarget } from '@/engine/types';
import { createArtifactSink } from '@/server/scans/artifact-sink';
import { addressRecheck, persistScanResult, ScanNotActiveError, normalizePageUrl } from '@/server/scans/persist';
import { setIssueStatus } from '@/server/scans/service';
import { db, getScan, makeOrg, makeScan, makeSite, resetDb } from './helpers';
import { fakeAnalysis, fakeSnapshot, fingerprintOf, TINY_PNG, type FakeSpec } from './fake-engine';

let orgId: string; let ownerId: string; let site: { id: string; url: string; hostname: string };

beforeEach(async () => {
  await resetDb();
  ({ orgId, ownerId } = await makeOrg());
  site = await makeSite(orgId);
});

/** Create a running scan for the site and persist a fake result described by `spec`. */
async function scanSite(spec: FakeSpec, s = site, org: string | null = orgId) {
  const scan = await makeScan({ orgId: org, siteId: org ? s.id : null, host: s.hostname, status: 'running', lockedBy: 'w1' });
  const target: ScanTarget = { url: s.url, kind: 'public' };
  const snapshot = fakeSnapshot(target, spec);
  const analysis = fakeAnalysis(target, spec, snapshot);
  const summary = await persistScanResult(db(), scan, snapshot, analysis);
  return { scan, summary, snapshot, analysis };
}
const issuesOf = async (siteId = site.id): Promise<Issue[]> => db().select().from(schema.issues).where(eq(schema.issues.siteId, siteId));
const issueFor = async (key: string, checkKey: string, siteId = site.id): Promise<Issue> => {
  const fp = fingerprintOf([checkKey, key]);
  const i = (await issuesOf(siteId)).find((x) => x.fingerprint === fp);
  if (!i) throw new Error(`no issue for ${key}`);
  return i;
};
const BROKEN = { key: 'broken-link-a', checkKey: 'links.internal_broken', path: '/contact' } as const;

describe('persistScanResult: rows', () => {
  it('writes pages, checks, ranked findings and the scan summary in one go', async () => {
    const { scan, summary } = await scanSite({
      pages: ['/', '/contact'],
      findings: [{ ...BROKEN, severity: 'high' }, { key: 'console-err', checkKey: 'errors.console', path: '/', severity: 'low' }],
      checks: { 'links.external_broken': 'passed', 'perf.lcp': 'untested' }, score: 72,
    });
    expect(summary).toMatchObject({ status: 'completed', score: 72, pages: 2, checks: 4, findings: 2 });
    const row = await getScan(scan.id);
    expect(row.status).toBe('completed');
    expect(row.score).toBe(72);
    expect(row.scoreBreakdown?.score).toBe(72);
    expect(row.stats.findings).toBe(2);
    expect(row.finishedAt).toBeInstanceOf(Date);
    expect(row.engineVersion).toMatch(/fake/);
    expect(row.lockedBy).toBeNull();
    expect(row.error).toBeNull();
    const pages = await db().select().from(schema.scanPages).where(eq(schema.scanPages.scanId, scan.id));
    expect(pages.map((p) => new URL(p.url).pathname).sort()).toEqual(['/', '/contact']);
    expect(pages.every((p) => p.orgId === orgId && p.statusCode === 200)).toBe(true);
    expect((pages[0].metrics as { desktop: { lcpMs: number } }).desktop.lcpMs).toBe(700);
    const checks = await db().select().from(schema.checks).where(eq(schema.checks.scanId, scan.id));
    expect(Object.fromEntries(checks.map((c) => [c.checkKey, c.status]))).toEqual({
      'links.internal_broken': 'failed', 'errors.console': 'failed', 'links.external_broken': 'passed', 'perf.lcp': 'untested',
    });
    const findings = await db().select().from(schema.findings).where(eq(schema.findings.scanId, scan.id));
    expect(findings.sort((a, b) => a.rank - b.rank).map((f) => [f.rank, f.fingerprint])).toEqual([
      [0, fingerprintOf(['links.internal_broken', 'broken-link-a'])], [1, fingerprintOf(['errors.console', 'console-err'])],
    ]);
    expect(findings.every((f) => f.issueId !== null && f.evidence.length > 0)).toBe(true);
    const [s] = await db().select().from(schema.sites).where(eq(schema.sites.id, site.id));
    expect(s.lastScanId).toBe(scan.id);
    expect(s.lastScore).toBe(72);
  });

  it('free scans (no site) store findings but never create issues', async () => {
    const { scan } = await scanSite({ findings: [BROKEN], pages: ['/', '/contact'] }, site, null);
    const findings = await db().select().from(schema.findings).where(eq(schema.findings.scanId, scan.id));
    expect(findings).toHaveLength(1);
    expect(findings[0].issueId).toBeNull();
    expect(findings[0].orgId).toBeNull();
    expect(await db().select().from(schema.issues)).toHaveLength(0);
  });

  it('a blocked scan is stored as blocked with a plain message, no score, and resolves nothing', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const { scan, summary } = await scanSite({ blocked: { reason: 'robots_disallowed', detail: 'Disallow: /' }, checks: { 'links.internal_broken': 'passed' } });
    expect(summary.status).toBe('blocked');
    const row = await getScan(scan.id);
    expect(row.status).toBe('blocked');
    expect(row.score).toBeNull();
    expect(row.error).toMatch(/robots\.txt/);
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('open');
  });

  it('is atomic: a failure while writing leaves no partial rows and the scan untouched', async () => {
    const scan = await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'running' });
    const target: ScanTarget = { url: site.url, kind: 'public' };
    const spec: FakeSpec = { pages: ['/'], findings: [BROKEN, { key: 'bad', checkKey: 'errors.console' }] };
    const snapshot = fakeSnapshot(target, spec);
    const analysis = fakeAnalysis(target, spec, snapshot);
    (analysis.findings[1] as { severity: string }).severity = 'not-a-severity'; // rejected by the database enum
    await expect(persistScanResult(db(), scan, snapshot, analysis)).rejects.toThrow();
    expect((await getScan(scan.id)).status).toBe('running');
    expect(await db().select().from(schema.scanPages)).toHaveLength(0);
    expect(await db().select().from(schema.checks)).toHaveLength(0);
    expect(await db().select().from(schema.findings)).toHaveLength(0);
    expect(await db().select().from(schema.issues)).toHaveLength(0);
  });

  it('refuses to overwrite a scan that is no longer active or is locked by another worker', async () => {
    const { scan, snapshot, analysis } = await scanSite({ findings: [BROKEN], pages: ['/', '/contact'] });
    await expect(persistScanResult(db(), scan, snapshot, analysis)).rejects.toBeInstanceOf(ScanNotActiveError);
    const other = await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'running', lockedBy: 'worker-b' });
    await expect(persistScanResult(db(), other, snapshot, analysis, { lockedBy: 'worker-a' })).rejects.toBeInstanceOf(ScanNotActiveError);
    await expect(persistScanResult(db(), other, snapshot, analysis, { lockedBy: 'worker-b' })).resolves.toMatchObject({ status: 'completed' });
  });

  it('keeps screenshot evidence only when the artifact was really stored for this scan, and strips NUL bytes', async () => {
    const scan = await makeScan({ orgId, siteId: site.id, host: site.hostname, status: 'running' });
    const sink = createArtifactSink(db(), scan);
    const real = await sink.put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG, width: 1, height: 1 });
    const target: ScanTarget = { url: site.url, kind: 'public' };
    const spec: FakeSpec = { pages: ['/'], findings: [{ key: 'k', checkKey: 'errors.console', path: '/' }] };
    const snapshot = fakeSnapshot(target, spec, { [site.url]: real.id });
    const analysis = fakeAnalysis(target, spec, snapshot);
    analysis.findings[0].title = 'Bad\u0000 title';
    analysis.findings[0].evidence.push(
      { kind: 'screenshot', artifactId: real.id, caption: 'real', viewport: 'desktop', pageUrl: site.url },
      { kind: 'screenshot', artifactId: crypto.randomUUID(), caption: 'does not exist', viewport: 'desktop', pageUrl: site.url },
    );
    await persistScanResult(db(), scan, snapshot, analysis);
    const [f] = await db().select().from(schema.findings).where(eq(schema.findings.scanId, scan.id));
    expect(f.title).toBe('Bad title');
    expect(f.evidence.filter((e) => e.kind === 'screenshot').map((e) => (e as { caption: string }).caption)).toEqual(['real']);
    const [page] = await db().select().from(schema.scanPages).where(eq(schema.scanPages.scanId, scan.id));
    expect(page.screenshots).toEqual({ desktop: real.id });
    const [a] = await db().select().from(schema.artifacts).where(eq(schema.artifacts.id, real.id));
    expect(a.storageKey).toBe(`scans/${scan.id}/${real.id}.png`);
    expect(a.orgId).toBe(orgId);
  });
});

describe('persistScanResult: issue reconciliation', () => {
  it('new fingerprint -> open issue; seen again -> still open with last_seen and latest_finding updated', async () => {
    const first = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    expect(first.summary.issues).toMatchObject({ created: 1, reopened: 0, resolved: 0 });
    const a = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(a).toMatchObject({ status: 'open', recurrences: 0, firstScanId: first.scan.id, lastSeenScanId: first.scan.id, orgId, checkKey: 'links.internal_broken' });

    const second = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    expect(second.summary.issues).toMatchObject({ created: 0, stillOpen: 1, reopened: 0, resolved: 0 });
    const b = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(await issuesOf()).toHaveLength(1);
    expect(b.id).toBe(a.id);
    expect(b).toMatchObject({ status: 'open', recurrences: 0, firstScanId: first.scan.id, lastSeenScanId: second.scan.id });
    expect(b.latestFindingId).not.toBe(a.latestFindingId);
    expect(b.lastSeenAt.getTime()).toBeGreaterThanOrEqual(a.lastSeenAt.getTime());
    const [latest] = await db().select().from(schema.findings).where(eq(schema.findings.id, b.latestFindingId!));
    expect(latest.scanId).toBe(second.scan.id);
    expect(latest.issueId).toBe(a.id);
  });

  it('open issue not seen -> resolved when its check was evaluated (passed) and its page was visited', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const { summary } = await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': 'passed' } });
    expect(summary.issues).toMatchObject({ resolved: 1, leftOpenUntested: 0 });
    const i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i.status).toBe('resolved');
    expect(i.resolvedAt).toBeInstanceOf(Date);
  });

  it('also resolves when the check still fails for OTHER problems (it was evaluated) but this one is gone', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', '/contact'], findings: [{ key: 'another-link', checkKey: 'links.internal_broken', path: '/' }] });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('resolved');
    expect((await issueFor('another-link', 'links.internal_broken')).status).toBe('open');
  });

  it.each(['untested', 'not_applicable'] as const)('open issue not seen but check is %s -> stays open (missing data is not a pass)', async (status) => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const { summary } = await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': status } });
    expect(summary.issues).toMatchObject({ resolved: 0, leftOpenUntested: 1 });
    const i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i.status).toBe('open');
    expect(i.resolvedAt).toBeNull();
  });

  it('open issue not seen and its check did not run at all -> stays open', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', '/contact'], checks: { 'errors.console': 'passed' } });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('open');
  });

  it('open issue not seen, check passed, but its page was not crawled this time -> stays open', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const { summary } = await scanSite({ pages: ['/'], checks: { 'links.internal_broken': 'passed' } });
    expect(summary.issues).toMatchObject({ resolved: 0, leftOpenUntested: 1 });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('open');
  });

  it.each([
    ['navigation error', { path: '/contact', status: null, navError: 'net::ERR_TIMED_OUT' }],
    ['HTTP 500', { path: '/contact', status: 500 }],
  ] as const)('open issue not seen, page attempted but %s -> stays open', async (_label, page) => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', page], checks: { 'links.internal_broken': 'passed' } });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('open');
  });

  describe('a broken link that was not observed this time', () => {
    const LINK = { key: 'old-menu-link', checkKey: 'links.internal_broken', path: '/', linkTo: '/old-menu' } as const;
    const first = () => scanSite({ pages: ['/', '/about'], findings: [LINK], links: [{ from: '/', to: '/old-menu', check: 'broken' }] });

    it('is resolved when its destination was requested again and now works', async () => {
      await first();
      const { summary } = await scanSite({ pages: ['/', '/about'], checks: { 'links.internal_broken': 'passed' }, links: [{ from: '/', to: '/old-menu', check: 'ok' }] });
      expect(summary.issues).toMatchObject({ resolved: 1, leftOpenUntested: 0 });
      expect((await issueFor(LINK.key, LINK.checkKey)).status).toBe('resolved');
    });

    it('is resolved when the link was removed from the page (nothing links to it any more)', async () => {
      await first();
      await scanSite({ pages: ['/', '/about'], checks: { 'links.internal_broken': 'passed' }, links: [{ from: '/', to: '/about', check: 'ok' }] });
      expect((await issueFor(LINK.key, LINK.checkKey)).status).toBe('resolved');
    });

    it.each(['unchecked', 'inconclusive'] as const)('stays open when the link is still on the page but its destination was %s this time', async (check) => {
      await first();
      const { summary } = await scanSite({ pages: ['/', '/about'], checks: { 'links.internal_broken': 'passed' }, links: [{ from: '/', to: '/old-menu', check }] });
      expect(summary.issues).toMatchObject({ resolved: 0, leftOpenUntested: 1 });
      expect((await issueFor(LINK.key, LINK.checkKey)).status).toBe('open');
    });

    it('addressRecheck treats a destination crawled as a page as re-tested', () => {
      const target: ScanTarget = { url: site.url, kind: 'public' };
      const snap = fakeSnapshot(target, { pages: ['/', '/old-menu'], links: [{ from: '/', to: '/old-menu', check: 'unchecked' }] });
      const ev = [{ kind: 'http' as const, url: new URL('/old-menu/#x', site.url).toString(), method: 'GET', status: 404 }];
      expect(addressRecheck(snap)(ev)).toBe(true);
      const snap2 = fakeSnapshot(target, { pages: ['/'], links: [{ from: '/', to: '/old-menu', check: 'unchecked' }] });
      expect(addressRecheck(snap2)(ev)).toBe(false);
      expect(addressRecheck(snap2)([{ kind: 'text', label: 'x', value: 'no addresses' }])).toBe(true);
    });
  });

  it('page URL comparison ignores trailing slashes and fragments', async () => {
    expect(normalizePageUrl('https://Example.com/contact/#top')).toBe(normalizePageUrl('https://example.com/contact'));
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', '/contact/'], checks: { 'links.internal_broken': 'passed' } });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('resolved');
  });

  it('a site-wide issue (no page) resolves when its check is evaluated, and stays open when it is not', async () => {
    const wide = { key: 'no-contact-route', checkKey: 'journeys.contact', path: null };
    await scanSite({ pages: ['/'], findings: [wide] });
    await scanSite({ pages: ['/'], checks: { 'journeys.contact': 'untested' } });
    expect((await issueFor(wide.key, wide.checkKey)).status).toBe('open');
    await scanSite({ pages: ['/'], checks: { 'journeys.contact': 'suspected' } });
    expect((await issueFor(wide.key, wide.checkKey)).status).toBe('resolved');
  });

  it('resolved issue seen again -> reopened and recurrences incremented each time it comes back', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': 'passed' } });
    const back = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    expect(back.summary.issues).toMatchObject({ reopened: 1, created: 0 });
    let i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i).toMatchObject({ status: 'open', recurrences: 1, resolvedAt: null, lastSeenScanId: back.scan.id });
    await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': 'passed' } });
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i).toMatchObject({ status: 'open', recurrences: 2 });
    expect(await issuesOf()).toHaveLength(1);
  });

  it('an issue resolved BY HAND is reopened by the next scan if it is still detected', async () => {
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const issue = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(await setIssueStatus({ orgId, userId: ownerId, issueId: issue.id, status: 'resolved' })).toEqual({ ok: true });
    expect((await issueFor(BROKEN.key, BROKEN.checkKey)).status).toBe('resolved');
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    expect(await issueFor(BROKEN.key, BROKEN.checkKey)).toMatchObject({ status: 'open', recurrences: 1 });
  });

  it('ignored issues stay ignored whether seen (last_seen updated) or not seen', async () => {
    const first = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    const issue = await issueFor(BROKEN.key, BROKEN.checkKey);
    await setIssueStatus({ orgId, userId: ownerId, issueId: issue.id, status: 'ignored', reason: 'Known, intentional' });
    const second = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    expect(second.summary.issues).toMatchObject({ ignoredSeen: 1, reopened: 0, stillOpen: 0 });
    let i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i).toMatchObject({ status: 'ignored', ignoredReason: 'Known, intentional', lastSeenScanId: second.scan.id, recurrences: 0 });
    expect(i.lastSeenScanId).not.toBe(first.scan.id);
    await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': 'passed' } });
    i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i).toMatchObject({ status: 'ignored', lastSeenScanId: second.scan.id });
  });

  it('issues are per site: the same fingerprint on another site is a separate issue', async () => {
    const other = await makeSite(orgId);
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] });
    await scanSite({ pages: ['/', '/contact'], findings: [BROKEN] }, other);
    expect(await issuesOf(site.id)).toHaveLength(1);
    expect(await issuesOf(other.id)).toHaveLength(1);
    await scanSite({ pages: ['/', '/contact'], checks: { 'links.internal_broken': 'passed' } }, other);
    expect((await issueFor(BROKEN.key, BROKEN.checkKey, site.id)).status).toBe('open');
    expect((await issueFor(BROKEN.key, BROKEN.checkKey, other.id)).status).toBe('resolved');
  });

  it('two findings with the same fingerprint in one scan map to one issue', async () => {
    const { scan } = await scanSite({ pages: ['/', '/contact'], findings: [BROKEN, { ...BROKEN, title: 'duplicate' }] });
    expect(await issuesOf()).toHaveLength(1);
    const findings = await db().select().from(schema.findings).where(eq(schema.findings.scanId, scan.id));
    expect(findings).toHaveLength(2);
    expect(new Set(findings.map((f) => f.issueId)).size).toBe(1);
    const i = await issueFor(BROKEN.key, BROKEN.checkKey);
    expect(i.latestFindingId).toBe(findings.find((f) => f.rank === 0)!.id);
  });
});
