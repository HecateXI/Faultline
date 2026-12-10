/**
 * Postgres-backed scan job runner. Uses the privileged connection (ownerDb): the worker is not a tenant.
 *
 * Exposed as small functions (claim, process, recover, schedule, retain) so they can be tested directly,
 * plus createWorker() which wires them into a loop with heartbeats and graceful shutdown.
 */
import os from 'node:os';
import { and, eq, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import type { Scan } from '@/db/schema';
import type { AnalysisResult, ScanHooks, ScanLimits, ScanProgress, ScanTarget, SiteSnapshot } from '@/engine/types';
import { PLANS } from '@/lib/plans';
import { createArtifactSink, scanArtifactPrefix } from '@/server/scans/artifact-sink';
import { persistScanResult, ScanNotActiveError, type PersistSummary } from '@/server/scans/persist';
import { createSiteScan, isOptedOut, OPT_OUT_MESSAGE } from '@/server/scans/service';
import { pruneRateLimits } from '@/server/rate-limit';
import { deletePrefix } from '@/server/storage';

export type RunScanFn = (target: ScanTarget, limits: ScanLimits, hooks: ScanHooks) => Promise<{ snapshot: SiteSnapshot; analysis: AnalysisResult }>;

/** The real detection engine, loaded lazily so the worker file does not depend on engine internals at import time. */
export const loadRealEngine: RunScanFn = async (target, limits, hooks) => {
  const engine = (await import('@/engine')) as { runScan: RunScanFn };
  return engine.runScan(target, limits, hooks);
};

export type LogFn = (event: string, fields?: Record<string, unknown>) => void;
/** One structured JSON line per job event. Never logs raw IPs or secrets. */
export const jsonLog = (workerId: string): LogFn => (event, fields = {}) => {
  console.log(JSON.stringify({ ts: new Date().toISOString(), worker: workerId, event, ...fields }));
};

const intEnv = (name: string, fallback: number, min = 0): number => {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v >= min ? v : fallback;
};

export interface WorkerConfig {
  workerId: string;
  concurrency: number;
  /** Total attempts per scan (first run + retries). Default 3 = up to 2 retries. */
  maxAttempts: number;
  maxScansPerHour: number;
  pollMs: number;
  heartbeatMs: number;
  staleMs: number;
  progressThrottleMs: number;
  /** Added to limits.maxDurationMs for the hard timeout. */
  timeoutGraceMs: number;
  /** Delay before retry n (1-based attempt that just failed). */
  retryBackoffMs: (attempt: number) => number;
  shutdownGraceMs: number;
  schedulerMs: number;
  retentionMs: number;
  staleCheckMs: number;
  runScan: RunScanFn;
  log: LogFn;
}

export function defaultConfig(overrides: Partial<WorkerConfig> = {}): WorkerConfig {
  const workerId = overrides.workerId ?? `${os.hostname()}:${process.pid}`;
  return {
    workerId,
    concurrency: intEnv('WORKER_CONCURRENCY', 2, 1),
    maxAttempts: intEnv('WORKER_MAX_ATTEMPTS', 3, 1),
    maxScansPerHour: intEnv('MAX_SCANS_PER_HOUR', 120, 0),
    pollMs: 1000,
    heartbeatMs: 5000,
    staleMs: 120_000,
    progressThrottleMs: 1000,
    timeoutGraceMs: 30_000,
    retryBackoffMs: (attempt) => Math.min(120_000, 15_000 * 2 ** (attempt - 1)),
    shutdownGraceMs: intEnv('WORKER_SHUTDOWN_GRACE_MS', 25_000, 0),
    schedulerMs: 60_000,
    retentionMs: 24 * 3600_000,
    staleCheckMs: 30_000,
    runScan: loadRealEngine,
    log: jsonLog(workerId),
    ...overrides,
  };
}

/* ------------------------------------------------------------------ user-safe errors */

export const USER_ERROR_TIMEOUT = 'The scan took too long and was stopped. This can happen when a website responds very slowly. Please try again later.';
export const USER_ERROR_INTERNAL = 'The scan could not be completed because of a problem on our side. Nothing is wrong with your website because of this. Please try again.';
export const USER_ERROR_STALLED = 'The scan stopped unexpectedly and could not be restarted. Please try again.';

export class ScanTimeoutError extends Error { constructor(ms: number) { super(`scan exceeded hard timeout of ${ms}ms`); this.name = 'ScanTimeoutError'; } }
export class LostLockError extends Error { constructor() { super('scan lock lost (taken over or canceled)'); this.name = 'LostLockError'; } }
export class ShutdownError extends Error { constructor() { super('worker shutting down'); this.name = 'ShutdownError'; } }

const errText = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 500);

/* ------------------------------------------------------------------ claim */

/** Scans started in the last hour across the whole system (budget guard). */
export async function scansStartedLastHour(db: Db = ownerDb()): Promise<number> {
  const rows = (await db.execute(sql`SELECT count(*)::int AS n FROM scans WHERE started_at > now() - interval '1 hour'`)) as unknown as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

/**
 * Claim the oldest queued scan whose host is not being scanned right now.
 * SELECT ... FOR UPDATE SKIP LOCKED means two runners never take the same row; a per-host advisory lock plus
 * a re-check closes the race where two runners claim two different scans of the same host at the same moment.
 */
export async function claimNextScan(workerId: string, db: Db = ownerDb()): Promise<Scan | null> {
  return db.transaction(async (tx) => {
    const skipHosts: string[] = [];
    for (let i = 0; i < 8; i++) {
      const cand = (await tx.execute(sql`
        SELECT s.id, s.hostname FROM scans s
        WHERE s.status = 'queued' AND s.queued_at <= now()
          AND NOT (s.hostname = ANY(${sql.param(skipHosts)}::text[]))
          AND NOT EXISTS (SELECT 1 FROM scans r WHERE r.status = 'running' AND r.hostname = s.hostname)
        ORDER BY s.queued_at, s.id
        FOR UPDATE OF s SKIP LOCKED LIMIT 1`)) as unknown as Array<{ id: string; hostname: string }>;
      if (!cand[0]) return null;
      const { id, hostname } = cand[0];
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'scanhost:' + hostname}))`);
      const busy = (await tx.execute(sql`SELECT 1 AS x FROM scans WHERE status = 'running' AND hostname = ${hostname} LIMIT 1`)) as unknown as unknown[];
      if (busy.length) { skipHosts.push(hostname); continue; }
      const [row] = await tx.update(schema.scans).set({
        status: 'running', lockedBy: workerId, attempts: sql`${schema.scans.attempts} + 1`, startedAt: sql`now()`, heartbeatAt: sql`now()`, error: null,
        progress: { phase: 'preflight', message: 'Starting', percent: 1, pagesVisited: 0, pagesPlanned: 0, events: [] },
      }).where(and(eq(schema.scans.id, id), eq(schema.scans.status, 'queued'))).returning();
      return row ?? null;
    }
    return null;
  });
}

/* ------------------------------------------------------------------ process one job */

export type JobOutcome =
  | { outcome: 'completed' | 'blocked'; summary?: PersistSummary }
  | { outcome: 'retry'; delayMs: number }
  | { outcome: 'failed' }
  | { outcome: 'released' }
  | { outcome: 'lost' };

export interface JobDeps extends Pick<WorkerConfig, 'workerId' | 'maxAttempts' | 'heartbeatMs' | 'progressThrottleMs' | 'timeoutGraceMs' | 'retryBackoffMs' | 'runScan' | 'log'> {
  db?: Db;
  /** Aborted when the worker must stop now; the job is released back to the queue. */
  shutdownSignal?: AbortSignal;
}

const mine = (scan: Scan, workerId: string) => and(eq(schema.scans.id, scan.id), eq(schema.scans.status, 'running'), eq(schema.scans.lockedBy, workerId));

/** Run one claimed scan to a terminal state (or back to the queue). Never throws. */
export async function processScan(scan: Scan, deps: JobDeps): Promise<JobOutcome> {
  const db = deps.db ?? ownerDb();
  const { workerId, log } = deps;
  const base = { scanId: scan.id, host: scan.hostname, origin: scan.origin, attempt: scan.attempts };
  const startedAt = Date.now();
  const controller = new AbortController();
  const maxDurationMs = Number(scan.limits?.maxDurationMs);
  const hardTimeoutMs = (Number.isFinite(maxDurationMs) && maxDurationMs > 0 ? maxDurationMs : 600_000) + deps.timeoutGraceMs;
  let rejectRace: (e: Error) => void = () => {};
  const aborted = new Promise<never>((_, reject) => { rejectRace = reject; });
  aborted.catch(() => {});
  const stop = (e: Error) => { if (!controller.signal.aborted) controller.abort(e); rejectRace(e); };

  const timeout = setTimeout(() => stop(new ScanTimeoutError(hardTimeoutMs)), hardTimeoutMs);
  const onShutdown = () => stop(new ShutdownError());
  if (deps.shutdownSignal?.aborted) onShutdown(); else deps.shutdownSignal?.addEventListener('abort', onShutdown, { once: true });

  let beating = false;
  const heartbeat = setInterval(() => {
    if (beating) return;
    beating = true;
    db.update(schema.scans).set({ heartbeatAt: sql`now()` }).where(mine(scan, workerId)).returning({ id: schema.scans.id })
      .then((rows) => { if (!rows.length) stop(new LostLockError()); })
      .catch((e) => console.error(`[worker] heartbeat failed for scan ${scan.id}`, e))
      .finally(() => { beating = false; });
  }, deps.heartbeatMs);

  // Throttled progress: keep only the latest snapshot, write at most once per interval, percent never goes backwards.
  let pending: ScanProgress | null = null;
  let lastWrite = 0;
  let maxPercent = 1;
  let writing: Promise<void> = Promise.resolve();
  let closed = false;
  const flush = () => {
    if (!pending || closed) return;
    const p = pending; pending = null; lastWrite = Date.now();
    writing = writing.then(async () => {
      if (closed) return;
      await db.update(schema.scans).set({ progress: p }).where(mine(scan, workerId));
    }).catch((e) => console.error(`[worker] progress write failed for scan ${scan.id}`, e));
  };
  let flushTimer: NodeJS.Timeout | null = null;
  const onProgress = (p: ScanProgress) => {
    if (closed) return;
    maxPercent = Math.max(maxPercent, Math.min(99, Math.round(Number(p.percent) || 0)));
    pending = { ...p, percent: maxPercent, message: String(p.message ?? '').replace(/\u0000/g, '').slice(0, 300), events: (p.events ?? []).slice(-30).map((e) => ({ ...e, text: String(e.text ?? '').replace(/\u0000/g, '').slice(0, 300) })) };
    const wait = deps.progressThrottleMs - (Date.now() - lastWrite);
    if (wait <= 0) flush();
    else if (!flushTimer) flushTimer = setTimeout(() => { flushTimer = null; flush(); }, wait);
  };
  const closeProgress = async () => { closed = true; if (flushTimer) clearTimeout(flushTimer); await writing; };

  const sink = createArtifactSink(db, scan);
  try {
    log('job.start', { ...base, hardTimeoutMs });
    // Still ours? (A worker that stalled past the stale threshold may have lost the scan to another worker.)
    const owned = await db.update(schema.scans).set({ heartbeatAt: sql`now()` }).where(mine(scan, workerId)).returning({ id: schema.scans.id });
    if (!owned.length) throw new LostLockError();
    await sink.reset(); // artifacts of a previous attempt

    // The owner may have opted out after the scan was queued.
    if (await isOptedOut(scan.hostname)) {
      await closeProgress();
      await db.update(schema.scans).set({ status: 'blocked', error: OPT_OUT_MESSAGE, finishedAt: sql`now()`, lockedBy: null, heartbeatAt: null, progress: { phase: 'done', percent: 100, message: 'Scan stopped', events: [] } }).where(mine(scan, workerId));
      log('job.blocked', { ...base, reason: 'opted_out' });
      return { outcome: 'blocked' };
    }

    const target: ScanTarget = { url: scan.targetUrl, kind: 'public' }; // authorized tests do not exist yet: always passive
    const { snapshot, analysis } = await Promise.race([
      deps.runScan(target, scan.limits, { onProgress, artifacts: sink, signal: controller.signal }),
      aborted,
    ]);
    if (controller.signal.aborted) throw controller.signal.reason;
    sink.close(); // the engine is done; nothing may be added after this point

    await closeProgress();
    await db.update(schema.scans).set({ progress: { phase: 'saving', percent: 99, message: 'Saving results', pagesVisited: snapshot.pages.length, pagesPlanned: snapshot.pages.length, events: [] } }).where(mine(scan, workerId));
    const summary = await persistScanResult(db, scan, snapshot, analysis, { lockedBy: workerId });

    try {
      await db.insert(schema.usageEvents).values([
        { orgId: scan.orgId, kind: 'scan', quantity: '1', meta: { scanId: scan.id, origin: scan.origin, status: summary.status } },
        { orgId: scan.orgId, kind: 'page', quantity: String(snapshot.pages.length), meta: { scanId: scan.id } },
      ]);
    } catch (e) { console.error(`[worker] usage event write failed for scan ${scan.id}`, e); }

    log(summary.status === 'blocked' ? 'job.blocked' : 'job.completed', {
      ...base, durationMs: Date.now() - startedAt, pages: summary.pages, checks: summary.checks, findings: summary.findings, score: summary.score,
      issues: summary.issues, artifacts: sink.count(), ...(snapshot.blocked ? { reason: snapshot.blocked.reason } : {}),
    });
    return { outcome: summary.status, summary };
  } catch (err) {
    sink.close();
    await closeProgress();
    const reason = controller.signal.aborted && controller.signal.reason instanceof Error ? controller.signal.reason : err;

    if (reason instanceof LostLockError || err instanceof ScanNotActiveError) {
      await sink.discardOwn().catch((e) => console.error(`[worker] could not discard artifacts of lost scan ${scan.id}`, e));
      log('job.lost', { ...base, error: errText(reason) });
      return { outcome: 'lost' };
    }
    if (reason instanceof ShutdownError) {
      // Not the job's fault: give the attempt back. Partial screenshots are removed first (the sink is closed, so
      // nothing new can arrive), so a released scan that never runs again leaves no orphan files behind.
      await sink.discardOwn().catch((e) => console.error(`[worker] could not discard artifacts of released scan ${scan.id}`, e));
      await db.update(schema.scans).set({ status: 'queued', lockedBy: null, heartbeatAt: null, attempts: sql`greatest(${schema.scans.attempts} - 1, 0)`, progress: { phase: 'queued', message: 'Waiting to start', percent: 0, events: [] } }).where(mine(scan, workerId));
      log('job.released', { ...base, durationMs: Date.now() - startedAt });
      return { outcome: 'released' };
    }

    console.error(`[worker] scan ${scan.id} attempt ${scan.attempts} failed:`, reason); // full error for operators only
    try {
      if (scan.attempts < deps.maxAttempts) {
        const delayMs = deps.retryBackoffMs(scan.attempts);
        const requeued = await db.update(schema.scans).set({
          status: 'queued', lockedBy: null, heartbeatAt: null, queuedAt: sql`now() + make_interval(secs => ${delayMs / 1000})`,
          progress: { phase: 'queued', message: 'Something went wrong; trying again shortly', percent: 0, events: [] },
        }).where(mine(scan, workerId)).returning({ id: schema.scans.id });
        if (!requeued.length) { log('job.lost', { ...base, error: errText(reason) }); return { outcome: 'lost' }; }
        log('job.retry', { ...base, durationMs: Date.now() - startedAt, delayMs, error: errText(reason) });
        return { outcome: 'retry', delayMs };
      }
      const failed = await db.update(schema.scans).set({
        status: 'failed', lockedBy: null, heartbeatAt: null, finishedAt: sql`now()`,
        error: reason instanceof ScanTimeoutError ? USER_ERROR_TIMEOUT : USER_ERROR_INTERNAL,
        progress: { phase: 'done', percent: 100, message: 'Scan failed', events: [] },
      }).where(mine(scan, workerId)).returning({ id: schema.scans.id });
      // Another worker owns the scan now (or it was canceled): leave its rows and files alone.
      if (!failed.length) { log('job.lost', { ...base, error: errText(reason) }); return { outcome: 'lost' }; }
      await sink.reset().catch(() => {}); // a failed scan has no report, so its partial screenshots are not kept
      log('job.failed', { ...base, durationMs: Date.now() - startedAt, error: errText(reason) });
      return { outcome: 'failed' };
    } catch (e2) {
      console.error(`[worker] could not record failure of scan ${scan.id}; stale recovery will handle it`, e2);
      return { outcome: 'lost' };
    }
  } finally {
    sink.close();
    clearTimeout(timeout);
    clearInterval(heartbeat);
    deps.shutdownSignal?.removeEventListener('abort', onShutdown);
    if (!controller.signal.aborted) controller.abort(new Error('job finished')); // stop any engine work still running
  }
}

/* ------------------------------------------------------------------ stale recovery */

/** Requeue (or fail, once attempts are used up) 'running' scans whose worker stopped heartbeating. */
export async function recoverStaleScans(opts: { staleMs?: number; maxAttempts?: number; log?: LogFn; db?: Db } = {}): Promise<{ requeued: number; failed: number }> {
  const db = opts.db ?? ownerDb();
  const staleSec = (opts.staleMs ?? 120_000) / 1000;
  const maxAttempts = opts.maxAttempts ?? 3;
  const rows = (await db.execute(sql`
    UPDATE scans SET
      status = CASE WHEN attempts < ${maxAttempts} THEN 'queued'::scan_status ELSE 'failed'::scan_status END,
      error = CASE WHEN attempts < ${maxAttempts} THEN NULL ELSE ${USER_ERROR_STALLED} END,
      finished_at = CASE WHEN attempts < ${maxAttempts} THEN NULL ELSE now() END,
      queued_at = CASE WHEN attempts < ${maxAttempts} THEN now() ELSE queued_at END,
      progress = CASE WHEN attempts < ${maxAttempts} THEN '{"phase":"queued","message":"Waiting to start","percent":0,"events":[]}'::jsonb
                      ELSE '{"phase":"done","message":"Scan failed","percent":100,"events":[]}'::jsonb END,
      locked_by = NULL, heartbeat_at = NULL
    WHERE id IN (
      SELECT id FROM scans WHERE status = 'running'
        AND coalesce(heartbeat_at, started_at, queued_at) < now() - make_interval(secs => ${staleSec})
      FOR UPDATE SKIP LOCKED)
    RETURNING id, status, attempts, hostname`)) as unknown as Array<{ id: string; status: string; attempts: number; hostname: string }>;
  let requeued = 0, failed = 0;
  for (const r of rows) {
    if (r.status === 'queued') requeued++; else failed++;
    opts.log?.(r.status === 'queued' ? 'job.stale_requeued' : 'job.stale_failed', { scanId: r.id, host: r.hostname, attempt: r.attempts });
  }
  return { requeued, failed };
}

/* ------------------------------------------------------------------ scheduler */

const DAY_MS = 864e5;
/** Next run strictly after `now`, keeping the original time of day. */
export function advanceSchedule(previous: Date, schedule: 'daily' | 'weekly', now: Date = new Date()): Date {
  const step = (schedule === 'daily' ? 1 : 7) * DAY_MS;
  let next = previous.getTime() + step;
  if (next <= now.getTime()) next += Math.ceil((now.getTime() - next + 1) / step) * step;
  return new Date(next);
}

export interface SchedulerResult { due: number; enqueued: number; skipped: Array<{ siteId: string; reason: string }> }

/**
 * Enqueue scans for sites whose schedule is due. Plan limits are enforced by createSiteScan; a schedule the
 * org's plan no longer allows is skipped. next_scan_at always advances so a site is considered once per period.
 */
export async function schedulerTick(opts: { log?: LogFn; db?: Db; includeDemo?: boolean; now?: Date } = {}): Promise<SchedulerResult> {
  const db = opts.db ?? ownerDb();
  const includeDemo = opts.includeDemo ?? process.env.SCHEDULE_DEMO === 'true';
  const now = opts.now ?? new Date();
  const due = await db.select({
    id: schema.sites.id, orgId: schema.sites.orgId, schedule: schema.sites.schedule, nextScanAt: schema.sites.nextScanAt,
    plan: schema.organizations.plan, isDemo: schema.organizations.isDemo,
  }).from(schema.sites).innerJoin(schema.organizations, eq(schema.organizations.id, schema.sites.orgId))
    .where(sql`${schema.sites.schedule} <> 'manual' AND ${schema.sites.nextScanAt} <= ${now.toISOString()}::timestamptz AND ${schema.sites.archivedAt} IS NULL
      AND (${schema.organizations.isDemo} = false OR ${includeDemo})`)
    .orderBy(schema.sites.nextScanAt).limit(200);

  const result: SchedulerResult = { due: due.length, enqueued: 0, skipped: [] };
  for (const site of due) {
    if (site.schedule === 'manual' || !site.nextScanAt) continue;
    const next = advanceSchedule(site.nextScanAt, site.schedule, now);
    // Compare-and-set on next_scan_at: only one worker's tick wins this site for this period.
    const won = (await db.execute(sql`
      UPDATE sites SET next_scan_at = ${next.toISOString()}::timestamptz
      WHERE id = ${site.id} AND archived_at IS NULL AND schedule = ${site.schedule}::site_schedule
        AND date_trunc('milliseconds', next_scan_at) = date_trunc('milliseconds', ${site.nextScanAt.toISOString()}::timestamptz)
      RETURNING id`)) as unknown as unknown[];
    if (!won.length) continue;
    if (!PLANS[site.plan].schedules.includes(site.schedule)) {
      result.skipped.push({ siteId: site.id, reason: 'schedule_not_in_plan' });
      opts.log?.('schedule.skipped', { siteId: site.id, orgId: site.orgId, reason: 'schedule_not_in_plan', plan: site.plan, schedule: site.schedule });
      continue;
    }
    try {
      const res = await createSiteScan({ orgId: site.orgId, userId: null, siteId: site.id, origin: 'scheduled' });
      if (res.ok) { result.enqueued++; opts.log?.('schedule.enqueued', { siteId: site.id, orgId: site.orgId, scanId: res.scanId, next: next.toISOString() }); }
      else { result.skipped.push({ siteId: site.id, reason: res.code }); opts.log?.('schedule.skipped', { siteId: site.id, orgId: site.orgId, reason: res.code }); }
    } catch (e) {
      console.error(`[worker] scheduler could not enqueue site ${site.id}`, e);
      result.skipped.push({ siteId: site.id, reason: 'error' });
    }
  }
  return result;
}

/* ------------------------------------------------------------------ retention */

export interface RetentionResult { freeScansDeleted: number; orgScansDeleted: number; sessionsDeleted: number; staleWorkersDeleted: number }
export const FREE_SCAN_RETENTION_DAYS = 30;

async function deleteScans(db: Db, ids: string[]): Promise<void> {
  for (const id of ids) {
    await db.update(schema.sites).set({ lastScanId: null }).where(eq(schema.sites.lastScanId, id));
    await db.delete(schema.scans).where(eq(schema.scans.id, id)); // cascades to pages, checks, findings, artifacts rows
    await deletePrefix(scanArtifactPrefix(id));
  }
}

/**
 * Daily housekeeping: anonymous free scans older than 30 days (+ stored artifacts), organization scans older than
 * the plan's historyDays (except each site's latest scan), expired sessions, old rate-limit windows, dead worker rows.
 */
export async function runRetention(opts: { log?: LogFn; db?: Db } = {}): Promise<RetentionResult> {
  const db = opts.db ?? ownerDb();
  const free = (await db.execute(sql`
    SELECT id FROM scans WHERE org_id IS NULL AND origin = 'free' AND status NOT IN ('queued','running')
      AND created_at < now() - make_interval(days => ${FREE_SCAN_RETENTION_DAYS})`)) as unknown as Array<{ id: string }>;
  await deleteScans(db, free.map((r) => r.id));

  let orgScans = 0;
  for (const plan of Object.values(PLANS)) {
    const old = (await db.execute(sql`
      SELECT s.id FROM scans s JOIN organizations o ON o.id = s.org_id
      WHERE o.plan = ${plan.id}::plan_tier AND s.status NOT IN ('queued','running')
        AND s.created_at < now() - make_interval(days => ${plan.historyDays})
        -- a site's most recent scan is kept so its dashboard and open issues keep their evidence
        AND NOT EXISTS (SELECT 1 FROM sites st WHERE st.last_scan_id = s.id)`)) as unknown as Array<{ id: string }>;
    await deleteScans(db, old.map((r) => r.id));
    orgScans += old.length;
  }

  const sessions = (await db.execute(sql`DELETE FROM sessions WHERE expires_at < now() RETURNING id`)) as unknown as unknown[];
  await pruneRateLimits();
  const workers = (await db.execute(sql`DELETE FROM worker_heartbeats WHERE last_seen_at < now() - interval '1 day' RETURNING worker_id`)) as unknown as unknown[];

  const result = { freeScansDeleted: free.length, orgScansDeleted: orgScans, sessionsDeleted: sessions.length, staleWorkersDeleted: workers.length };
  opts.log?.('retention.done', { ...result });
  return result;
}

/* ------------------------------------------------------------------ worker loop */

export interface Worker {
  start(): void;
  /** Stop claiming, let running jobs finish within the grace period, then release whatever is left. */
  stop(): Promise<void>;
  /** One claim pass: start as many jobs as capacity and budget allow. Returns how many were started. */
  pump(): Promise<number>;
  /** Resolves when no job is running. */
  idle(): Promise<void>;
  activeCount(): number;
}

export function createWorker(overrides: Partial<WorkerConfig> = {}): Worker {
  const cfg = defaultConfig(overrides);
  const db = ownerDb();
  const active = new Map<string, Promise<JobOutcome>>();
  const shutdown = new AbortController();
  const timers: NodeJS.Timeout[] = [];
  let stopping = false;
  let pumping = false;
  let budgetLogged = 0;

  const beat = async () => {
    await db.execute(sql`
      INSERT INTO worker_heartbeats (worker_id, started_at, last_seen_at, active_jobs) VALUES (${cfg.workerId}, now(), now(), ${active.size})
      ON CONFLICT (worker_id) DO UPDATE SET last_seen_at = now(), active_jobs = ${active.size}`);
  };

  async function pump(): Promise<number> {
    if (stopping || pumping) return 0;
    pumping = true;
    let started = 0;
    try {
      while (!stopping && active.size < cfg.concurrency) {
        if ((await scansStartedLastHour(db)) >= cfg.maxScansPerHour) {
          if (Date.now() - budgetLogged > 60_000) { budgetLogged = Date.now(); cfg.log('budget.exceeded', { maxScansPerHour: cfg.maxScansPerHour }); }
          break; // jobs stay queued
        }
        const scan = await claimNextScan(cfg.workerId, db);
        if (!scan) break;
        cfg.log('job.claimed', { scanId: scan.id, host: scan.hostname, origin: scan.origin, attempt: scan.attempts, queuedMs: Date.now() - scan.queuedAt.getTime() });
        const job = processScan(scan, { ...cfg, db, shutdownSignal: shutdown.signal }).finally(() => { active.delete(scan.id); });
        active.set(scan.id, job);
        started++;
      }
    } catch (e) {
      console.error('[worker] claim failed', e);
    } finally { pumping = false; }
    return started;
  }

  const safely = (name: string, fn: () => Promise<unknown>) => () => { if (!stopping) fn().catch((e) => console.error(`[worker] ${name} failed`, e)); };

  return {
    pump,
    activeCount: () => active.size,
    async idle() { while (active.size) await Promise.allSettled([...active.values()]); },
    start() {
      cfg.log('worker.start', { concurrency: cfg.concurrency, maxAttempts: cfg.maxAttempts, maxScansPerHour: cfg.maxScansPerHour });
      const recover = safely('stale recovery', () => recoverStaleScans({ staleMs: cfg.staleMs, maxAttempts: cfg.maxAttempts, log: cfg.log, db }));
      const schedule = safely('scheduler', () => schedulerTick({ log: cfg.log, db }));
      const retain = safely('retention', () => runRetention({ log: cfg.log, db }));
      const heartbeat = safely('worker heartbeat', beat);
      heartbeat(); recover(); schedule(); retain();
      timers.push(
        setInterval(safely('pump', pump), cfg.pollMs),
        setInterval(heartbeat, cfg.heartbeatMs),
        setInterval(recover, cfg.staleCheckMs),
        setInterval(schedule, cfg.schedulerMs),
        setInterval(retain, cfg.retentionMs),
      );
    },
    async stop() {
      if (stopping) return;
      stopping = true;
      timers.forEach(clearInterval);
      cfg.log('worker.stopping', { activeJobs: active.size, graceMs: cfg.shutdownGraceMs });
      if (active.size) {
        let graceTimer: NodeJS.Timeout | undefined;
        const grace = new Promise<'grace'>((r) => { graceTimer = setTimeout(() => r('grace'), cfg.shutdownGraceMs); });
        const done = Promise.allSettled([...active.values()]).then(() => 'done' as const);
        if ((await Promise.race([done, grace])) === 'grace') {
          shutdown.abort(); // remaining jobs are released back to the queue
          await Promise.allSettled([...active.values()]);
        }
        clearTimeout(graceTimer);
      }
      await db.execute(sql`DELETE FROM worker_heartbeats WHERE worker_id = ${cfg.workerId}`).catch(() => {});
      cfg.log('worker.stopped', {});
    },
  };
}
