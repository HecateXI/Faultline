/**
 * The growth runner loop (process entry: src/worker/growth-main.ts, `pnpm growth`). Separate from the scan worker.
 *
 *   pump        every pollMs: settings -> kill switch -> quota-exhausted types -> claim -> run (global cap)
 *   heartbeats  per job (lost lock aborts the handler) and per runner (growth_runner_heartbeats)
 *   recovery    stale running jobs back to the queue / dead letter
 *   scheduler   CORE_SCHEDULES + module schedules, every schedulerMs
 *   housekeeping hourly: prune finished jobs, scrub ingest payloads, expired admin elevations, old counters,
 *               dangling AI reservations (counted as spent: the conservative choice)
 *   shutdown    stop claiming, let running jobs finish within the grace period, release the rest
 *
 * Only job types with a registered handler are claimed or scheduled. Handlers never get raw rows: the payload is
 * re-validated with zod first (an invalid payload cancels the job; it can never become valid by retrying).
 */
import os from 'node:os';
import { sql } from 'drizzle-orm';
import { ownerDb, type Db } from '@/db/client';
import { pruneAdminSessions } from '../admin-session';
import { concurrencyFor, exhaustedJobTypes, loadGrowthSettings } from '../settings';
import { JOB_TYPES, type GrowthActor, type GrowthJobType, type HandlerModule, type JobContext, type JobHandler, type JobOutcome, type ScheduleDef } from '../types';
import {
  backoffMs, cancelJobRun, claimNextJob, completeJob, enqueueJob, failJob, GateRefusedError, heartbeatJob, parsePayload, PermanentJobError,
  recoverStaleJobs, releaseJob, rescheduleJob, toJobRecord, type ClaimedJob,
} from './queue';
import { CORE_SCHEDULES, schedulerTick, validateSchedules } from './scheduler';

export type LogFn = (event: string, fields?: Record<string, unknown>) => void;
export const jsonLog = (runnerId: string): LogFn => (event, fields = {}) => {
  console.log(JSON.stringify({ ts: new Date().toISOString(), runner: runnerId, event, ...fields }));
};

export interface GrowthRunnerConfig {
  runnerId: string;
  modules: ReadonlyArray<HandlerModule>;
  /** Extra schedules on top of CORE_SCHEDULES and module schedules. */
  schedules: ReadonlyArray<ScheduleDef>;
  /** Jobs running at once in this process, across all types (per-type limits come from settings). */
  maxConcurrent: number;
  pollMs: number;
  heartbeatMs: number;
  staleMs: number;
  staleCheckMs: number;
  schedulerMs: number;
  schedulerLookbackMinutes: number;
  housekeepingMs: number;
  shutdownGraceMs: number;
  defaultTimeoutMs: number;
  backoff: (attempt: number) => number;
  log: LogFn;
}

const intEnv = (name: string, fallback: number, min = 0): number => {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v >= min ? v : fallback;
};

export function defaultRunnerConfig(over: Partial<GrowthRunnerConfig> = {}): GrowthRunnerConfig {
  const runnerId = over.runnerId ?? `growth:${os.hostname()}:${process.pid}`;
  return {
    runnerId, modules: [], schedules: [],
    maxConcurrent: intEnv('GROWTH_RUNNER_CONCURRENCY', 4, 1),
    pollMs: 1000, heartbeatMs: 5000, staleMs: 120_000, staleCheckMs: 30_000, schedulerMs: 30_000, schedulerLookbackMinutes: 10,
    housekeepingMs: 3_600_000, shutdownGraceMs: intEnv('GROWTH_SHUTDOWN_GRACE_MS', 20_000, 0), defaultTimeoutMs: 5 * 60_000,
    backoff: (a) => backoffMs(a), log: jsonLog(runnerId),
    ...over,
  };
}

export class JobTimeoutError extends Error { constructor(ms: number) { super(`job exceeded its ${ms} ms timeout`); this.name = 'JobTimeoutError'; } }
export class LostLockError extends Error { constructor() { super('job lock lost (recovered by another runner or cancelled)'); this.name = 'LostLockError'; } }
export class ShutdownError extends Error { constructor() { super('runner shutting down'); this.name = 'ShutdownError'; } }

export type RunOutcome = 'succeeded' | 'rescheduled' | 'cancelled' | 'retry' | 'dead' | 'released' | 'lost';

export function buildRegistry(modules: ReadonlyArray<HandlerModule>): Map<GrowthJobType, JobHandler> {
  const reg = new Map<GrowthJobType, JobHandler>();
  for (const m of modules) for (const h of m.handlers) {
    if (!(JOB_TYPES as readonly string[]).includes(h.type)) throw new Error(`module ${m.area}: unknown job type ${h.type}`);
    if (reg.has(h.type)) throw new Error(`job type ${h.type} has two handlers (module ${m.area})`);
    reg.set(h.type, h);
  }
  return reg;
}

/** Run one claimed job to its next state. Never throws. Exported for tests. */
export async function runJob(row: ClaimedJob, handler: JobHandler, deps: { runnerId: string; heartbeatMs: number; defaultTimeoutMs: number; backoff: (a: number) => number; log: LogFn; db?: Db; shutdownSignal?: AbortSignal }): Promise<RunOutcome> {
  const db = deps.db ?? ownerDb();
  const { runnerId, log } = deps;
  const started = Date.now();
  const base = { jobId: row.id, type: row.type, attempt: row.attempts };
  const controller = new AbortController();
  let rejectAbort: (e: Error) => void = () => {};
  const aborted = new Promise<never>((_, reject) => { rejectAbort = reject; });
  aborted.catch(() => {});
  const stop = (e: Error) => { if (!controller.signal.aborted) controller.abort(e); rejectAbort(e); };
  const timeoutMs = handler.timeoutMs ?? deps.defaultTimeoutMs;
  const timeout = setTimeout(() => stop(new JobTimeoutError(timeoutMs)), timeoutMs);
  const onShutdown = () => stop(new ShutdownError());
  if (deps.shutdownSignal?.aborted) onShutdown(); else deps.shutdownSignal?.addEventListener('abort', onShutdown, { once: true });
  let beating = false;
  const hb = setInterval(() => {
    if (beating) return;
    beating = true;
    heartbeatJob(row.id, runnerId, db).then((ok) => { if (!ok) stop(new LostLockError()); })
      .catch((e) => console.error(`[growth] heartbeat failed for job ${row.id}`, e instanceof Error ? e.message : e))
      .finally(() => { beating = false; });
  }, deps.heartbeatMs);

  try {
    let record;
    try {
      record = toJobRecord(row);
      record.payload = parsePayload(record.type, row.payload);
    } catch (e) {
      await cancelJobRun(row.id, runnerId, `invalid payload: ${(e instanceof Error ? e.message : String(e)).slice(0, 300)}`, db);
      log('job.cancelled', { ...base, reason: 'invalid_payload' });
      return 'cancelled';
    }
    const actor: GrowthActor = { initiatedBy: record.initiatedBy, userId: record.createdBy, jobId: record.id };
    const ctx: JobContext = {
      job: record, actor, signal: controller.signal,
      enqueue: (type, payload, opts = {}) => enqueueJob(type, payload, { ...opts, actor: opts.actor ?? actor, db }),
      log: (event, fields = {}) => log(event, { ...base, ...fields }),
      now: () => new Date(),
    };
    log('job.start', { ...base, initiatedBy: record.initiatedBy });
    const outcome: JobOutcome = await Promise.race([handler.run(ctx), aborted]);
    if (controller.signal.aborted) throw controller.signal.reason;
    const durationMs = Date.now() - started;
    if (outcome.kind === 'done') {
      const ok = await completeJob(row.id, runnerId, outcome.result ?? {}, db);
      log(ok ? 'job.succeeded' : 'job.lost', { ...base, durationMs });
      return ok ? 'succeeded' : 'lost';
    }
    if (outcome.kind === 'reschedule') {
      const r = await rescheduleJob(row.id, runnerId, outcome.delayMs, outcome.reason, db);
      log(`job.${r}`, { ...base, durationMs, delayMs: outcome.delayMs, reason: outcome.reason.slice(0, 200) });
      return r === 'rescheduled' ? 'rescheduled' : r;
    }
    const ok = await cancelJobRun(row.id, runnerId, outcome.reason, db);
    log(ok ? 'job.cancelled' : 'job.lost', { ...base, durationMs, reason: outcome.reason.slice(0, 200) });
    return ok ? 'cancelled' : 'lost';
  } catch (err) {
    const reason = controller.signal.aborted && controller.signal.reason instanceof Error ? controller.signal.reason : err;
    const durationMs = Date.now() - started;
    try {
      if (reason instanceof LostLockError) { log('job.lost', { ...base, durationMs }); return 'lost'; }
      if (reason instanceof ShutdownError) {
        const ok = await releaseJob(row.id, runnerId, db);
        log(ok ? 'job.released' : 'job.lost', { ...base, durationMs });
        return ok ? 'released' : 'lost';
      }
      if (reason instanceof GateRefusedError) {
        const g = reason.gate;
        if (g.retryAt || g.reason === 'kill_switch') {
          const delay = g.retryAt ? g.retryAt.getTime() - Date.now() : 60_000;
          const r = await rescheduleJob(row.id, runnerId, Math.max(1000, delay), `gate: ${g.reason}`, db);
          log(`job.${r}`, { ...base, durationMs, gate: g.reason });
          return r === 'rescheduled' ? 'rescheduled' : r;
        }
        const ok = await cancelJobRun(row.id, runnerId, `gate refused: ${g.reason}: ${g.message}`, db);
        log(ok ? 'job.cancelled' : 'job.lost', { ...base, durationMs, gate: g.reason });
        return ok ? 'cancelled' : 'lost';
      }
      console.error(`[growth] job ${row.id} (${row.type}) attempt ${row.attempts} failed:`, reason instanceof Error ? reason.message : reason);
      const r = await failJob(row, runnerId, reason, { backoff: deps.backoff, permanent: reason instanceof PermanentJobError, db });
      log(`job.${r === 'retry' ? 'retry' : r}`, { ...base, durationMs, error: (reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason)).slice(0, 300) });
      return r;
    } catch (e2) {
      console.error(`[growth] could not record the outcome of job ${row.id}; stale recovery will handle it`, e2 instanceof Error ? e2.message : e2);
      return 'lost';
    }
  } finally {
    clearTimeout(timeout);
    clearInterval(hb);
    deps.shutdownSignal?.removeEventListener('abort', onShutdown);
    if (!controller.signal.aborted) controller.abort(new Error('job finished'));
  }
}

export interface GrowthRunner {
  start(): void;
  stop(): Promise<void>;
  /** One claim pass. Returns the number of jobs started. */
  pump(): Promise<number>;
  idle(): Promise<void>;
  activeCount(): number;
  tickScheduler(now?: Date): Promise<void>;
  housekeeping(): Promise<HousekeepingResult>;
  readonly registeredTypes: ReadonlySet<GrowthJobType>;
}

export interface HousekeepingResult { jobsDeleted: number; payloadsScrubbed: number; adminSessions: number; counters: number; aiReservationsClosed: number; runners: number }
export async function housekeeping(db: Db = ownerDb()): Promise<HousekeepingResult> {
  const n = async (q: ReturnType<typeof sql>) => ((await db.execute(q)) as unknown as unknown[]).length;
  const jobsDeleted = await n(sql`DELETE FROM growth_jobs WHERE (status IN ('succeeded', 'cancelled') AND finished_at < now() - interval '30 days') OR (status = 'dead' AND finished_at < now() - interval '90 days') RETURNING id`);
  const payloadsScrubbed = await n(sql`UPDATE growth_jobs SET payload = '{}'::jsonb WHERE type = 'ingest' AND status IN ('succeeded', 'cancelled', 'dead') AND finished_at < now() - interval '7 days' AND payload <> '{}'::jsonb RETURNING id`);
  const adminSessions = await pruneAdminSessions(db);
  const counters = await n(sql`DELETE FROM growth_daily_counters WHERE day < (now() - interval '400 days')::date RETURNING day`);
  const aiReservationsClosed = await n(sql`UPDATE growth_ai_usage SET status = 'failed', cost_eur = reserved_eur, error = 'reservation never settled (process stopped?): counted as spent', completed_at = now() WHERE status = 'reserved' AND created_at < now() - interval '1 hour' RETURNING id`);
  const runners = await n(sql`DELETE FROM growth_runner_heartbeats WHERE last_seen_at < now() - interval '1 day' RETURNING runner_id`);
  return { jobsDeleted, payloadsScrubbed, adminSessions, counters, aiReservationsClosed, runners };
}

export function createGrowthRunner(over: Partial<GrowthRunnerConfig> = {}): GrowthRunner {
  const cfg = defaultRunnerConfig(over);
  const db = ownerDb();
  const registry = buildRegistry(cfg.modules);
  const registeredTypes: ReadonlySet<GrowthJobType> = new Set(registry.keys());
  const schedules = [...CORE_SCHEDULES, ...cfg.modules.flatMap((m) => m.schedules ?? []), ...cfg.schedules];
  validateSchedules(schedules);
  const active = new Map<string, Promise<RunOutcome>>();
  const shutdown = new AbortController();
  const timers: NodeJS.Timeout[] = [];
  let stopping = false, pumping = false, killLogged = 0;

  const beat = () => db.execute(sql`
    INSERT INTO growth_runner_heartbeats (runner_id, started_at, last_seen_at, active_jobs, handler_types)
    VALUES (${cfg.runnerId}, now(), now(), ${active.size}, ${sql.param([...registeredTypes])}::text[])
    ON CONFLICT (runner_id) DO UPDATE SET last_seen_at = now(), active_jobs = ${active.size}, handler_types = EXCLUDED.handler_types`);

  async function pump(): Promise<number> {
    if (stopping || pumping || !registeredTypes.size) return 0;
    pumping = true;
    let started = 0;
    try {
      const s = await loadGrowthSettings(db);
      if (s.killSwitch) {
        if (Date.now() - killLogged > 60_000) { killLogged = Date.now(); cfg.log('runner.kill_switch', { reason: s.killSwitchReason }); }
        return 0;
      }
      const exhausted = new Set(await exhaustedJobTypes(s, db));
      const types = [...registeredTypes].filter((t) => !exhausted.has(t));
      while (!stopping && active.size < cfg.maxConcurrent && types.length) {
        const row = await claimNextJob(cfg.runnerId, { types, concurrency: (t) => concurrencyFor(s.config, t), db });
        if (!row) break;
        const handler = registry.get(row.type as GrowthJobType)!;
        cfg.log('job.claimed', { jobId: row.id, type: row.type, attempt: row.attempts, queuedMs: Date.now() - row.runAfter.getTime() });
        const p = runJob(row, handler, { ...cfg, db, shutdownSignal: shutdown.signal }).finally(() => { active.delete(row.id); });
        active.set(row.id, p);
        started++;
      }
    } catch (e) {
      console.error('[growth] claim failed', e instanceof Error ? e.message : e);
    } finally { pumping = false; }
    return started;
  }

  async function tickScheduler(now?: Date): Promise<void> {
    const s = await loadGrowthSettings(db);
    const r = await schedulerTick({ schedules, registeredTypes, settings: s, now, lookbackMinutes: cfg.schedulerLookbackMinutes, db });
    if (r.enqueued.length) cfg.log('schedule.enqueued', { names: r.enqueued });
  }

  const safely = (name: string, fn: () => Promise<unknown>) => () => { if (!stopping) fn().catch((e) => console.error(`[growth] ${name} failed`, e instanceof Error ? e.message : e)); };

  return {
    pump, tickScheduler, registeredTypes,
    housekeeping: () => housekeeping(db),
    activeCount: () => active.size,
    async idle() { while (active.size) await Promise.allSettled([...active.values()]); },
    start() {
      cfg.log('runner.start', { maxConcurrent: cfg.maxConcurrent, handlers: [...registeredTypes], missing: JOB_TYPES.filter((t) => !registeredTypes.has(t)), schedules: schedules.map((x) => x.name) });
      const recover = safely('stale recovery', () => recoverStaleJobs({ staleMs: cfg.staleMs, db, log: cfg.log }));
      const schedule = safely('scheduler', () => tickScheduler());
      const keep = safely('housekeeping', async () => { const r = await housekeeping(db); cfg.log('housekeeping.done', { ...r }); });
      const heartbeat = safely('runner heartbeat', beat);
      heartbeat(); recover(); schedule(); keep();
      timers.push(
        setInterval(safely('pump', pump), cfg.pollMs),
        setInterval(heartbeat, cfg.heartbeatMs),
        setInterval(recover, cfg.staleCheckMs),
        setInterval(schedule, cfg.schedulerMs),
        setInterval(keep, cfg.housekeepingMs),
      );
    },
    async stop() {
      if (stopping) return;
      stopping = true;
      timers.forEach(clearInterval);
      cfg.log('runner.stopping', { activeJobs: active.size, graceMs: cfg.shutdownGraceMs });
      if (active.size) {
        let graceTimer: NodeJS.Timeout | undefined;
        const grace = new Promise<'grace'>((r) => { graceTimer = setTimeout(() => r('grace'), cfg.shutdownGraceMs); });
        const done = Promise.allSettled([...active.values()]).then(() => 'done' as const);
        if ((await Promise.race([done, grace])) === 'grace') {
          shutdown.abort();
          await Promise.allSettled([...active.values()]);
        }
        clearTimeout(graceTimer);
      }
      await db.execute(sql`DELETE FROM growth_runner_heartbeats WHERE runner_id = ${cfg.runnerId}`).catch(() => {});
      cfg.log('runner.stopped', {});
    },
  };
}
