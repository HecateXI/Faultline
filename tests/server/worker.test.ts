import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import type { Scan } from '@/db/schema';
import type { ScanHooks, ScanLimits, ScanTarget } from '@/engine/types';
import { FREE_SCAN_LIMITS } from '@/lib/plans';
import { addOptOut, OPT_OUT_MESSAGE } from '@/server/scans/service';
import {
  claimNextScan, createWorker, processScan, recoverStaleScans, scansStartedLastHour, USER_ERROR_INTERNAL, USER_ERROR_STALLED,
  USER_ERROR_TIMEOUT, type JobDeps, type RunScanFn, type Worker,
} from '@/worker/runner';
import { db, getScan, makeOrg, makeScan, makeSite, quietLog, resetDb, sleep, TEST_STORAGE } from './helpers';
import { fakeAnalysis, fakeSnapshot, makeFakeEngine, TINY_PNG } from './fake-engine';

const W = 'test-host:1';
const deps = (runScan: RunScanFn, over: Partial<JobDeps> = {}): JobDeps => ({
  workerId: W, maxAttempts: 3, heartbeatMs: 5000, progressThrottleMs: 20, timeoutGraceMs: 30_000,
  retryBackoffMs: () => 0, runScan, log: quietLog, db: db(), ...over,
});
const claim = async (workerId = W): Promise<Scan> => {
  const s = await claimNextScan(workerId, db());
  if (!s) throw new Error('expected a scan to be claimed');
  return s;
};

let workers: Worker[] = [];
beforeEach(async () => { await resetDb(); });
afterEach(async () => { for (const w of workers) await w.stop(); workers = []; });

describe('claimNextScan', () => {
  it('claims the oldest queued scan and marks it running, locked, attempt 1, started', async () => {
    const newer = await makeScan({ queuedAt: new Date(Date.now() - 1000) });
    const older = await makeScan({ queuedAt: new Date(Date.now() - 60_000) });
    const s = await claim();
    expect(s.id).toBe(older.id);
    expect(s).toMatchObject({ status: 'running', lockedBy: W, attempts: 1, error: null });
    expect(s.startedAt).toBeInstanceOf(Date);
    expect(s.heartbeatAt).toBeInstanceOf(Date);
    expect((await getScan(newer.id)).status).toBe('queued');
  });

  it('returns null when nothing is queued, and never claims a scan whose retry time is in the future', async () => {
    expect(await claimNextScan(W, db())).toBeNull();
    await makeScan({ queuedAt: new Date(Date.now() + 60_000) });
    expect(await claimNextScan(W, db())).toBeNull();
  });

  it('two runners never take the same job, even when racing on many jobs', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 12; i++) ids.add((await makeScan({ host: `race${i}.example.com` })).id);
    const claimed: string[] = [];
    const runner = async (name: string) => { for (;;) { const s = await claimNextScan(name, db()); if (!s) return; claimed.push(s.id); } };
    await Promise.all([runner('a:1'), runner('b:2'), runner('c:3'), runner('d:4')]);
    expect(claimed).toHaveLength(12);
    expect(new Set(claimed)).toEqual(ids);
    const rows = await db().select().from(schema.scans);
    expect(rows.every((r) => r.status === 'running' && r.attempts === 1)).toBe(true);
  });

  it('at most one running scan per hostname: same-host jobs wait, other hosts go ahead', async () => {
    const a1 = await makeScan({ host: 'same.example.com', queuedAt: new Date(Date.now() - 3000) });
    const a2 = await makeScan({ host: 'same.example.com', queuedAt: new Date(Date.now() - 2000) });
    const b = await makeScan({ host: 'other.example.com', queuedAt: new Date(Date.now() - 1000) });
    expect((await claim()).id).toBe(a1.id);
    expect((await claim()).id).toBe(b.id); // a2 is older but its host is busy
    expect(await claimNextScan(W, db())).toBeNull();
    await db().update(schema.scans).set({ status: 'completed' }).where(eq(schema.scans.id, a1.id));
    expect((await claim()).id).toBe(a2.id);
  });

  it('two runners racing on two jobs of ONE host start only one of them', async () => {
    await makeScan({ host: 'one.example.com' });
    await makeScan({ host: 'one.example.com' });
    const results = await Promise.all([claimNextScan('a:1', db()), claimNextScan('b:2', db()), claimNextScan('c:3', db())]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const running = await db().select().from(schema.scans).where(eq(schema.scans.status, 'running'));
    expect(running).toHaveLength(1);
  });
});

describe('processScan', () => {
  it('runs the engine, persists results, stores artifacts, records usage and returns completed', async () => {
    const { orgId } = await makeOrg();
    const site = await makeSite(orgId);
    await makeScan({ orgId, siteId: site.id, host: site.hostname });
    const scan = await claim();
    const engine = makeFakeEngine({ spec: { pages: ['/', '/contact'], findings: [{ key: 'x', checkKey: 'links.internal_broken', path: '/contact', withScreenshot: true }] } });
    const out = await processScan(scan, deps(engine.runScan));
    expect(out.outcome).toBe('completed');
    expect(engine.calls[0].target).toEqual({ url: site.url, kind: 'public' });
    expect(engine.calls[0].limits).toEqual(scan.limits);

    const row = await getScan(scan.id);
    expect(row).toMatchObject({ status: 'completed', lockedBy: null, error: null });
    expect(row.progress).toMatchObject({ phase: 'done', percent: 100 });
    const findings = await db().select().from(schema.findings).where(eq(schema.findings.scanId, scan.id));
    expect(findings).toHaveLength(1);
    const shot = findings[0].evidence.find((e) => e.kind === 'screenshot');
    expect(shot).toBeDefined();
    const arts = await db().select().from(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id));
    expect(arts).toHaveLength(2);
    for (const a of arts) expect(fs.existsSync(path.join(TEST_STORAGE, a.storageKey))).toBe(true);
    const usage = await db().select().from(schema.usageEvents).where(eq(schema.usageEvents.orgId, orgId));
    expect(usage.map((u) => [u.kind, Number(u.quantity)]).sort()).toEqual([['page', 2], ['scan', 1]]);
    expect(await db().select().from(schema.issues)).toHaveLength(1);
  });

  it('a blocked snapshot (e.g. robots.txt) is stored as blocked with a plain-language reason', async () => {
    await makeScan();
    const scan = await claim();
    const engine = makeFakeEngine({ spec: { blocked: { reason: 'robots_disallowed', detail: 'Disallow: /' } } });
    expect((await processScan(scan, deps(engine.runScan))).outcome).toBe('blocked');
    const row = await getScan(scan.id);
    expect(row.status).toBe('blocked');
    expect(row.error).toMatch(/robots\.txt/);
  });

  it('retries on error with backoff, then marks failed with a user-safe message (no internals)', async () => {
    await makeScan();
    const engine = makeFakeEngine({ failTimes: 99, spec: { pages: ['/'] } });
    const backoffs: number[] = [];
    const d = deps(engine.runScan, { retryBackoffMs: (n) => { backoffs.push(n); return 0; } });

    let scan = await claim();
    expect(await processScan(scan, d)).toEqual({ outcome: 'retry', delayMs: 0 });
    let row = await getScan(scan.id);
    expect(row).toMatchObject({ status: 'queued', attempts: 1, lockedBy: null });

    scan = await claim();
    expect(scan.attempts).toBe(2);
    expect((await processScan(scan, d)).outcome).toBe('retry');

    scan = await claim();
    expect(scan.attempts).toBe(3);
    expect((await processScan(scan, d)).outcome).toBe('failed');
    row = await getScan(scan.id);
    expect(row.status).toBe('failed');
    expect(row.error).toBe(USER_ERROR_INTERNAL);
    expect(row.error).not.toMatch(/secret|\.ts|fake engine/);
    expect(row.finishedAt).toBeInstanceOf(Date);
    expect(backoffs).toEqual([1, 2]);
    expect(engine.calls).toHaveLength(3);
    // a failed scan keeps no partial screenshots
    expect(await db().select().from(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id))).toHaveLength(0);
    expect(fs.existsSync(path.join(TEST_STORAGE, 'scans', scan.id))).toBe(false);
    expect(await db().select().from(schema.usageEvents)).toHaveLength(0);
  });

  it('a retried scan waits for its backoff before it can be claimed again', async () => {
    await makeScan();
    const engine = makeFakeEngine({ failTimes: 1 });
    const scan = await claim();
    expect(await processScan(scan, deps(engine.runScan, { retryBackoffMs: () => 60_000 }))).toEqual({ outcome: 'retry', delayMs: 60_000 });
    expect(await claimNextScan(W, db())).toBeNull();
    const row = await getScan(scan.id);
    expect(row.queuedAt.getTime()).toBeGreaterThan(Date.now() + 50_000);
  });

  it('succeeds on a retry after a transient failure, replacing the first attempt\'s artifacts', async () => {
    await makeScan();
    const engine = makeFakeEngine({ failTimes: 1, spec: { pages: ['/'] } });
    let scan = await claim();
    expect((await processScan(scan, deps(engine.runScan))).outcome).toBe('retry');
    scan = await claim();
    expect((await processScan(scan, deps(engine.runScan))).outcome).toBe('completed');
    expect(await db().select().from(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id))).toHaveLength(1);
  });

  it('enforces the hard timeout (maxDurationMs + grace) even when the engine hangs and ignores the signal', async () => {
    const limits: ScanLimits = { ...FREE_SCAN_LIMITS, maxDurationMs: 100 };
    await makeScan({ limits });
    const engine = makeFakeEngine({ hang: true });
    const scan = await claim();
    const t0 = Date.now();
    expect((await processScan(scan, deps(engine.runScan, { timeoutGraceMs: 100, maxAttempts: 1 }))).outcome).toBe('failed');
    expect(Date.now() - t0).toBeLessThan(3000);
    const row = await getScan(scan.id);
    expect(row).toMatchObject({ status: 'failed', error: USER_ERROR_TIMEOUT });
  });

  it('aborts the engine through the signal on timeout', async () => {
    await makeScan({ limits: { ...FREE_SCAN_LIMITS, maxDurationMs: 50 } });
    let signalSeen: AbortSignal | undefined;
    const runScan: RunScanFn = async (_t, _l, hooks) => { signalSeen = hooks.signal; return new Promise((_, rej) => hooks.signal!.addEventListener('abort', () => rej(new Error('stopped')))); };
    const scan = await claim();
    await processScan(scan, deps(runScan, { timeoutGraceMs: 50, maxAttempts: 1 }));
    expect(signalSeen?.aborted).toBe(true);
  });

  it('artifacts an engine tries to store after its job ended are refused', async () => {
    await makeScan({ limits: { ...FREE_SCAN_LIMITS, maxDurationMs: 50 } });
    let late: Promise<string> | undefined;
    const runScan: RunScanFn = async (_t, _l, hooks: ScanHooks) => {
      await sleep(250); // ignores the abort signal
      late = hooks.artifacts.put({ kind: 'screenshot', contentType: 'image/png', data: Buffer.from([1, 2, 3]) }).then(() => 'stored', (e: Error) => e.message);
      throw new Error('too late');
    };
    const scan = await claim();
    await processScan(scan, deps(runScan, { timeoutGraceMs: 50, maxAttempts: 1 }));
    await sleep(300);
    expect(await late).toMatch(/ended/);
    expect(await db().select().from(schema.artifacts)).toHaveLength(0);
  });

  it('writes throttled progress while running; percent never goes backwards', async () => {
    await makeScan();
    const scan = await claim();
    const seen: Array<number | undefined> = [];
    const runScan: RunScanFn = async (target: ScanTarget, _l, hooks) => {
      const ev = (percent: number, message: string) => hooks.onProgress?.({ phase: 'crawling', message, percent, pagesVisited: 1, pagesPlanned: 5, events: [{ at: new Date().toISOString(), kind: 'page', text: message }] });
      await ev(40, 'forty');
      await ev(20, 'twenty'); // a lower percent must not move the bar back
      await sleep(150);
      seen.push((await getScan(scan.id)).progress.percent);
      const p = (await getScan(scan.id)).progress;
      expect(p.message).toBe('twenty');
      const snapshot = fakeSnapshot(target, { pages: ['/'] });
      return { snapshot, analysis: fakeAnalysis(target, { pages: ['/'] }, snapshot) };
    };
    expect((await processScan(scan, deps(runScan))).outcome).toBe('completed');
    expect(seen).toEqual([40]);
  });

  it('heartbeats while running, and stops (lost) when another worker took the scan over', async () => {
    await makeScan();
    const scan = await claim();
    const before = (await getScan(scan.id)).heartbeatAt!.getTime();
    const runScan: RunScanFn = async (_t, _l, hooks) => {
      await sleep(120);
      expect((await getScan(scan.id)).heartbeatAt!.getTime()).toBeGreaterThan(before);
      await db().update(schema.scans).set({ lockedBy: 'someone-else:9' }).where(eq(schema.scans.id, scan.id));
      return new Promise((_, rej) => hooks.signal!.addEventListener('abort', () => rej(hooks.signal!.reason)));
    };
    expect((await processScan(scan, deps(runScan, { heartbeatMs: 30 }))).outcome).toBe('lost');
    const row = await getScan(scan.id);
    expect(row).toMatchObject({ status: 'running', lockedBy: 'someone-else:9', attempts: 1 }); // untouched
  });

  it('on shutdown the job is released back to the queue and the attempt is not counted', async () => {
    await makeScan();
    const scan = await claim();
    const shutdown = new AbortController();
    // stores a screenshot, then keeps "crawling" until it is told to stop
    const runScan: RunScanFn = async (_t, _l, hooks) => {
      await hooks.artifacts.put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG, width: 1, height: 1 });
      return new Promise((_, reject) => hooks.signal?.addEventListener('abort', () => reject(hooks.signal!.reason), { once: true }));
    };
    const job = processScan(scan, deps(runScan, { shutdownSignal: shutdown.signal }));
    for (let i = 0; i < 50 && (await db().select().from(schema.artifacts)).length === 0; i++) await sleep(20);
    expect(await db().select().from(schema.artifacts)).toHaveLength(1);
    shutdown.abort();
    expect((await job).outcome).toBe('released');
    expect(await getScan(scan.id)).toMatchObject({ status: 'queued', attempts: 0, lockedBy: null });
    // the partial attempt's screenshot (row and file) is gone
    expect(await db().select().from(schema.artifacts)).toHaveLength(0);
    expect(fs.existsSync(path.join(TEST_STORAGE, 'scans', scan.id)) ? fs.readdirSync(path.join(TEST_STORAGE, 'scans', scan.id)) : []).toEqual([]);
  });

  it('honours an opt-out recorded after the scan was queued', async () => {
    await makeScan({ host: 'www.optedout.example' });
    const scan = await claim();
    await addOptOut('optedout.example', 'owner asked');
    const engine = makeFakeEngine();
    expect((await processScan(scan, deps(engine.runScan))).outcome).toBe('blocked');
    expect(engine.calls).toHaveLength(0);
    expect(await getScan(scan.id)).toMatchObject({ status: 'blocked', error: OPT_OUT_MESSAGE });
  });
});

describe('recoverStaleScans', () => {
  it('requeues running scans whose heartbeat is older than 2 minutes, fails them once attempts are used up', async () => {
    const old = new Date(Date.now() - 5 * 60_000);
    const retryable = await makeScan({ status: 'running', attempts: 1, lockedBy: 'dead:1', heartbeatAt: old, startedAt: old });
    const exhausted = await makeScan({ status: 'running', attempts: 3, lockedBy: 'dead:1', heartbeatAt: old, startedAt: old });
    const alive = await makeScan({ status: 'running', attempts: 1, lockedBy: 'live:2', heartbeatAt: new Date(Date.now() - 10_000), startedAt: old });
    const noHeartbeat = await makeScan({ status: 'running', attempts: 1, lockedBy: 'dead:3', heartbeatAt: null, startedAt: old });
    const events: string[] = [];
    const res = await recoverStaleScans({ maxAttempts: 3, log: (e) => events.push(e), db: db() });
    expect(res).toEqual({ requeued: 2, failed: 1 });
    expect(await getScan(retryable.id)).toMatchObject({ status: 'queued', lockedBy: null, error: null, attempts: 1 });
    expect(await getScan(noHeartbeat.id)).toMatchObject({ status: 'queued' });
    expect(await getScan(exhausted.id)).toMatchObject({ status: 'failed', error: USER_ERROR_STALLED });
    expect(await getScan(alive.id)).toMatchObject({ status: 'running', lockedBy: 'live:2' });
    expect(events.sort()).toEqual(['job.stale_failed', 'job.stale_requeued', 'job.stale_requeued']);
    // the requeued scan can be claimed again
    expect([retryable.id, noHeartbeat.id]).toContain((await claim()).id);
  });

  it('a worker that lost its scan to stale recovery cannot overwrite the new attempt', async () => {
    await makeScan();
    const scan = await claim('slow:1');
    await db().update(schema.scans).set({ heartbeatAt: new Date(Date.now() - 10 * 60_000) }).where(eq(schema.scans.id, scan.id));
    await recoverStaleScans({ db: db() });
    const again = await claim('fresh:2');
    expect(again.id).toBe(scan.id);
    const engine = makeFakeEngine({ spec: { pages: ['/'] } });
    expect((await processScan(scan, deps(engine.runScan, { workerId: 'slow:1' }))).outcome).toBe('lost');
    expect(engine.calls).toHaveLength(0);
    expect(await getScan(scan.id)).toMatchObject({ status: 'running', lockedBy: 'fresh:2' });
  });

  it('a job that loses its lock mid-run removes only the artifacts it stored itself', async () => {
    await makeScan();
    const scan = await claim('a:1');
    let otherArtifact = '';
    const runScan: RunScanFn = async (_t, _l, hooks) => {
      await hooks.artifacts.put({ kind: 'screenshot', contentType: 'image/png', data: Buffer.from([1, 2, 3]) });
      // Another worker takes the scan over and stores its own artifact.
      await db().update(schema.scans).set({ lockedBy: 'b:2' }).where(eq(schema.scans.id, scan.id));
      const [a] = await db().insert(schema.artifacts).values({ scanId: scan.id, orgId: null, kind: 'screenshot', storageKey: `scans/${scan.id}/other.png`, contentType: 'image/png', bytes: 3 }).returning();
      otherArtifact = a.id;
      return new Promise((_, rej) => hooks.signal!.addEventListener('abort', () => rej(hooks.signal!.reason)));
    };
    expect((await processScan(scan, deps(runScan, { workerId: 'a:1', heartbeatMs: 30 }))).outcome).toBe('lost');
    const left = await db().select().from(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id));
    expect(left.map((a) => a.id)).toEqual([otherArtifact]);
  });
});

describe('createWorker', () => {
  it('pumps jobs up to the concurrency limit and runs them to completion', async () => {
    for (let i = 0; i < 3; i++) await makeScan({ host: `w${i}.example.com` });
    const engine = makeFakeEngine({ delayMs: 100, spec: { pages: ['/'] } });
    const w = createWorker({ workerId: 'pump:1', concurrency: 2, runScan: engine.runScan, log: quietLog, retryBackoffMs: () => 0 });
    workers.push(w);
    expect(await w.pump()).toBe(2);
    expect(w.activeCount()).toBe(2);
    expect(await w.pump()).toBe(0); // at capacity
    await w.idle();
    expect(await w.pump()).toBe(1);
    await w.idle();
    const rows = await db().select().from(schema.scans);
    expect(rows.map((r) => r.status)).toEqual(['completed', 'completed', 'completed']);
    expect(engine.calls).toHaveLength(3);
  });

  it('budget guard: when MAX_SCANS_PER_HOUR is reached, jobs stay queued', async () => {
    await makeScan({ status: 'completed', startedAt: new Date(Date.now() - 10 * 60_000) });
    const queued = await makeScan();
    expect(await scansStartedLastHour(db())).toBe(1);
    const engine = makeFakeEngine();
    const events: string[] = [];
    const w = createWorker({ workerId: 'budget:1', maxScansPerHour: 1, runScan: engine.runScan, log: (e) => events.push(e) });
    workers.push(w);
    expect(await w.pump()).toBe(0);
    expect((await getScan(queued.id)).status).toBe('queued');
    expect(events).toContain('budget.exceeded');
  });

  it('start() registers a heartbeat and processes queued work; stop() lets the running job finish', async () => {
    const scan = await makeScan();
    const engine = makeFakeEngine({ delayMs: 300, spec: { pages: ['/'] } });
    const events: string[] = [];
    const w = createWorker({ workerId: 'loop:1', pollMs: 20, runScan: engine.runScan, log: (e) => events.push(e), shutdownGraceMs: 5000 });
    w.start();
    for (let i = 0; i < 100 && (await getScan(scan.id)).status === 'queued'; i++) await sleep(20);
    expect((await getScan(scan.id)).status).toBe('running');
    const hb = await db().select().from(schema.workerHeartbeats);
    expect(hb.map((h) => h.workerId)).toContain('loop:1');
    await w.stop();
    expect((await getScan(scan.id)).status).toBe('completed');
    expect(await db().select().from(schema.workerHeartbeats).where(eq(schema.workerHeartbeats.workerId, 'loop:1'))).toHaveLength(0);
    expect(events).toEqual(expect.arrayContaining(['worker.start', 'job.claimed', 'job.start', 'job.completed', 'worker.stopping', 'worker.stopped']));
  });

  it('stop() releases a job that does not finish within the grace period', async () => {
    const scan = await makeScan();
    const engine = makeFakeEngine({ untilAborted: true });
    const w = createWorker({ workerId: 'grace:1', runScan: engine.runScan, log: quietLog, shutdownGraceMs: 50 });
    expect(await w.pump()).toBe(1);
    await sleep(30);
    await w.stop();
    expect(await getScan(scan.id)).toMatchObject({ status: 'queued', attempts: 0, lockedBy: null });
  });

  it('two workers pumping the same queue never run one scan twice', async () => {
    for (let i = 0; i < 6; i++) await makeScan({ host: `dual${i}.example.com` });
    const a = makeFakeEngine({ delayMs: 30, spec: { pages: ['/'] } });
    const b = makeFakeEngine({ delayMs: 30, spec: { pages: ['/'] } });
    const wa = createWorker({ workerId: 'a:1', concurrency: 3, runScan: a.runScan, log: quietLog });
    const wb = createWorker({ workerId: 'b:2', concurrency: 3, runScan: b.runScan, log: quietLog });
    workers.push(wa, wb);
    await Promise.all([wa.pump(), wb.pump()]);
    await Promise.all([wa.idle(), wb.idle()]);
    await Promise.all([wa.pump(), wb.pump()]);
    await Promise.all([wa.idle(), wb.idle()]);
    const urls = [...a.calls, ...b.calls].map((c) => c.target.url);
    expect(urls).toHaveLength(6);
    expect(new Set(urls).size).toBe(6);
    const rows = await db().select().from(schema.scans);
    expect(rows.every((r) => r.status === 'completed' && r.attempts === 1)).toBe(true);
    const usage = (await db().execute(sql`SELECT count(*)::int AS n FROM usage_events WHERE kind = 'scan'`)) as unknown as Array<{ n: number }>;
    expect(usage[0].n).toBe(6);
  });
});
