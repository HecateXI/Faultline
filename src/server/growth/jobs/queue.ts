/**
 * Postgres job queue for the Growth Engine (table growth_jobs). Same approach as the scan worker:
 * SELECT ... FOR UPDATE SKIP LOCKED, so two runners never take the same job.
 *
 *   enqueueJob        validated payload, idempotency key (same key = same job, forever), run_after, priority
 *   claimNextJob      one job of an allowed type; per-type concurrency enforced under a per-type advisory lock;
 *                     nothing is claimed while the kill switch is on (checked in the claim query itself)
 *   complete / reschedule / cancel / fail / release   terminal and non-terminal transitions, all compare-and-set
 *                     on (status = 'running', locked_by = me), so a job that lost its lock cannot be overwritten
 *   recoverStaleJobs  running jobs whose heartbeat stopped: back to the queue, or dead after max attempts
 *   failures          exponential backoff with jitter; after max_attempts the job is 'dead' (dead letter) and the
 *                     founder is notified
 *
 * State machine: queued -> running -> succeeded | queued (retry, reschedule, release) | dead | cancelled.
 * Admin: queued/dead -> cancelled (cancelJob), dead/cancelled -> queued (retryJob).
 */
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db, type Tx } from '@/db/client';
import { assertElevated, assertRecentStepUp, type AdminActor } from '../admin-session';
import { growthAudit } from '../audit';
import { notify } from '../notify';
import {
  JOB_PAYLOAD_SCHEMAS, JOB_TYPES, SYSTEM_ACTOR,
  type EnqueueOptions, type GateResult, type GrowthActor, type GrowthJobType, type JobPayloads, type JobRecord, type JobStatus,
} from '../types';

type Exec = Db | Tx;

export const DEFAULT_MAX_ATTEMPTS: Readonly<Record<GrowthJobType, number>> = Object.freeze({
  discover: 4, ingest: 5, enrich_contacts: 5, request_scan: 5, await_scan: 5, qualify: 5, evaluate_eligibility: 5,
  draft_message: 3, send_message: 3, poll_inbox: 5, classify_reply: 5, draft_reply: 3, schedule_followups: 3,
  retention: 3, analytics_rollup: 3,
});
/** "Not yet" outcomes allowed per job before it is dead-lettered (e.g. waiting for a scan, or a send window). */
export const MAX_RESCHEDULES = 2000;

/** A gate refused the action. The runner reschedules (retryAt) or cancels (no retryAt); it never counts as a failure. */
export class GateRefusedError extends Error {
  constructor(public gate: Extract<GateResult, { ok: false }>) { super(`gate refused: ${gate.reason}: ${gate.message}`); this.name = 'GateRefusedError'; }
}
/** Throw from a handler when retrying cannot help (bad data, permanent provider error): the job becomes dead at once. */
export class PermanentJobError extends Error {
  constructor(message: string) { super(message); this.name = 'PermanentJobError'; }
}

const isJobType = (t: string): t is GrowthJobType => (JOB_TYPES as readonly string[]).includes(t);
const errText = (e: unknown): string => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]').slice(0, 500);

export function parsePayload<T extends GrowthJobType>(type: T, payload: unknown): JobPayloads[T] {
  return JOB_PAYLOAD_SCHEMAS[type].parse(payload) as JobPayloads[T];
}

/** Exponential backoff with +-20% jitter: 30 s, 1 min, 2 min, ... capped at 1 hour. */
export function backoffMs(attempt: number, opts: { baseMs?: number; maxMs?: number; jitter?: number; random?: () => number } = {}): number {
  const base = opts.baseMs ?? 30_000, max = opts.maxMs ?? 3_600_000, jitter = opts.jitter ?? 0.2, rnd = opts.random ?? Math.random;
  const raw = Math.min(max, base * 2 ** Math.max(0, attempt - 1));
  return Math.max(0, Math.round(raw * (1 - jitter + 2 * jitter * rnd())));
}

/* ------------------------------------------------------------------ enqueue */

export async function enqueueJob<T extends GrowthJobType>(type: T, payload: JobPayloads[T], opts: EnqueueOptions & { db?: Exec } = {}): Promise<{ id: string; created: boolean }> {
  if (!isJobType(type)) throw new Error(`enqueueJob: unknown job type ${String(type)}`);
  const parsed = parsePayload(type, payload);
  const db = opts.db ?? ownerDb();
  const actor: GrowthActor = opts.actor ?? SYSTEM_ACTOR;
  const key = opts.idempotencyKey ? opts.idempotencyKey.slice(0, 300) : null;
  const values = {
    type, payload: parsed as unknown as Record<string, unknown>, idempotencyKey: key,
    priority: Math.max(-100, Math.min(100, Math.round(opts.priority ?? 0))),
    maxAttempts: Math.max(1, Math.min(50, Math.round(opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS[type]))),
    runAfter: opts.runAfter ?? new Date(), businessId: opts.businessId ?? null,
    initiatedBy: actor.initiatedBy, createdBy: actor.initiatedBy === 'staff' ? actor.userId : null,
  };
  const rows = await db.insert(schema.growthJobs).values(values).onConflictDoNothing({ target: schema.growthJobs.idempotencyKey }).returning({ id: schema.growthJobs.id });
  if (rows[0]) return { id: rows[0].id, created: true };
  const [existing] = await db.select({ id: schema.growthJobs.id }).from(schema.growthJobs).where(eq(schema.growthJobs.idempotencyKey, key!)).limit(1);
  if (!existing) throw new Error('enqueueJob: idempotency conflict but the existing job was not found');
  return { id: existing.id, created: false };
}

/* ------------------------------------------------------------------ claim */

export type ClaimedJob = typeof schema.growthJobs.$inferSelect;

export function toJobRecord(row: ClaimedJob): JobRecord {
  if (!isJobType(row.type)) throw new Error(`unknown job type ${row.type}`);
  return {
    id: row.id, type: row.type, payload: row.payload as JobRecord['payload'], attempts: row.attempts, maxAttempts: row.maxAttempts,
    reschedules: row.reschedules, idempotencyKey: row.idempotencyKey, businessId: row.businessId, initiatedBy: row.initiatedBy,
    createdBy: row.createdBy, createdAt: row.createdAt,
  };
}

/**
 * Claim the next runnable job of one of `types`. Ordered by priority (high first), then run_after, then age.
 * Per-type concurrency: under pg_advisory_xact_lock(type) the running count is re-checked, so N runners racing for
 * the last free slot of a type cannot exceed it. Returns null when nothing is runnable (or the kill switch is on).
 */
export async function claimNextJob(runnerId: string, opts: { types: readonly GrowthJobType[]; concurrency: (t: GrowthJobType) => number; db?: Db }): Promise<ClaimedJob | null> {
  const db = opts.db ?? ownerDb();
  const allowed = opts.types.filter((t) => isJobType(t) && opts.concurrency(t) > 0);
  if (!allowed.length) return null;
  return db.transaction(async (tx) => {
    const skip = new Set<string>();
    for (let i = 0; i < allowed.length + 2; i++) {
      const types = allowed.filter((t) => !skip.has(t));
      if (!types.length) return null;
      const cand = (await tx.execute(sql`
        SELECT j.id, j.type FROM growth_jobs j
        WHERE j.status = 'queued' AND j.run_after <= now() AND j.type = ANY(${sql.param(types)}::text[])
          AND NOT coalesce((SELECT s.kill_switch FROM growth_settings s WHERE s.id = 1), true)
        ORDER BY j.priority DESC, j.run_after, j.created_at, j.id
        FOR UPDATE OF j SKIP LOCKED LIMIT 1`)) as unknown as Array<{ id: string; type: GrowthJobType }>;
      if (!cand[0]) return null;
      const { id, type } = cand[0];
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${'growth_job_type:' + type}))`);
      const [{ n }] = (await tx.execute(sql`SELECT count(*)::int AS n FROM growth_jobs WHERE status = 'running' AND type = ${type}`)) as unknown as Array<{ n: number }>;
      if (n >= opts.concurrency(type)) { skip.add(type); continue; }
      const [row] = await tx.update(schema.growthJobs).set({
        status: 'running', lockedBy: runnerId, lockedAt: sql`now()`, heartbeatAt: sql`now()`,
        attempts: sql`${schema.growthJobs.attempts} + 1`, startedAt: sql`coalesce(${schema.growthJobs.startedAt}, now())`,
      }).where(and(eq(schema.growthJobs.id, id), eq(schema.growthJobs.status, 'queued'))).returning();
      return row ?? null;
    }
    return null;
  });
}

/* ------------------------------------------------------------------ transitions (all compare-and-set on the lock) */

const mine = (jobId: string, runnerId: string) => and(eq(schema.growthJobs.id, jobId), eq(schema.growthJobs.status, 'running'), eq(schema.growthJobs.lockedBy, runnerId));
const unlock = { lockedBy: null, lockedAt: null, heartbeatAt: null } as const;

export async function heartbeatJob(jobId: string, runnerId: string, db: Exec = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthJobs).set({ heartbeatAt: sql`now()` }).where(mine(jobId, runnerId)).returning({ id: schema.growthJobs.id });
  return rows.length > 0;
}

export async function completeJob(jobId: string, runnerId: string, result: Record<string, unknown> = {}, db: Exec = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthJobs).set({ status: 'succeeded', result, finishedAt: sql`now()`, ...unlock }).where(mine(jobId, runnerId)).returning({ id: schema.growthJobs.id });
  return rows.length > 0;
}

/** "Not yet": back to the queue after delayMs without using an attempt. Dead after MAX_RESCHEDULES. */
export async function rescheduleJob(jobId: string, runnerId: string, delayMs: number, reason: string, db: Exec = ownerDb()): Promise<'rescheduled' | 'dead' | 'lost'> {
  const delay = Math.max(1000, Math.min(Math.round(delayMs), 30 * 864e5));
  const rows = (await db.execute(sql`
    UPDATE growth_jobs SET
      status = CASE WHEN reschedules + 1 > ${MAX_RESCHEDULES} THEN 'dead'::growth_job_status ELSE 'queued'::growth_job_status END,
      run_after = now() + make_interval(secs => ${delay / 1000}),
      attempts = greatest(attempts - 1, 0), reschedules = reschedules + 1,
      result = jsonb_build_object('waiting', ${reason.slice(0, 300)}::text),
      last_error = CASE WHEN reschedules + 1 > ${MAX_RESCHEDULES} THEN ${'too many reschedules: ' + reason.slice(0, 200)} ELSE last_error END,
      finished_at = CASE WHEN reschedules + 1 > ${MAX_RESCHEDULES} THEN now() ELSE NULL END,
      locked_by = NULL, locked_at = NULL, heartbeat_at = NULL
    WHERE id = ${jobId} AND status = 'running' AND locked_by = ${runnerId}
    RETURNING status::text AS status`)) as unknown as Array<{ status: string }>;
  if (!rows[0]) return 'lost';
  return rows[0].status === 'dead' ? 'dead' : 'rescheduled';
}

export async function cancelJobRun(jobId: string, runnerId: string, reason: string, db: Exec = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthJobs).set({ status: 'cancelled', lastError: reason.slice(0, 500), finishedAt: sql`now()`, ...unlock }).where(mine(jobId, runnerId)).returning({ id: schema.growthJobs.id });
  return rows.length > 0;
}

/** A failed attempt: retry with backoff while attempts < max_attempts, else dead letter. */
export async function failJob(job: Pick<ClaimedJob, 'id' | 'type' | 'attempts' | 'maxAttempts'>, runnerId: string, error: unknown, opts: { backoff?: (attempt: number) => number; permanent?: boolean; db?: Exec } = {}): Promise<'retry' | 'dead' | 'lost'> {
  const db = opts.db ?? ownerDb();
  const text = errText(error);
  const dead = opts.permanent || job.attempts >= job.maxAttempts;
  if (!dead) {
    const delay = (opts.backoff ?? backoffMs)(job.attempts);
    const rows = await db.update(schema.growthJobs).set({ status: 'queued', lastError: text, runAfter: sql`now() + make_interval(secs => ${delay / 1000})`, ...unlock }).where(mine(job.id, runnerId)).returning({ id: schema.growthJobs.id });
    return rows.length ? 'retry' : 'lost';
  }
  const rows = await db.update(schema.growthJobs).set({ status: 'dead', lastError: text, finishedAt: sql`now()`, ...unlock }).where(mine(job.id, runnerId)).returning({ id: schema.growthJobs.id });
  if (!rows.length) return 'lost';
  await notify({ kind: 'job_dead', severity: 'warning', title: `Growth job failed: ${job.type}`, body: `A ${job.type} job failed ${job.attempts} time(s) and was moved to the dead-letter list. Last error: ${text}`, meta: { jobId: job.id, type: job.type }, dedupeKey: `job_dead:${job.id}` });
  return 'dead';
}

/** Shutdown: give the attempt back and requeue immediately. */
export async function releaseJob(jobId: string, runnerId: string, db: Exec = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthJobs).set({ status: 'queued', attempts: sql`greatest(${schema.growthJobs.attempts} - 1, 0)`, runAfter: sql`now()`, ...unlock }).where(mine(jobId, runnerId)).returning({ id: schema.growthJobs.id });
  return rows.length > 0;
}

/** Running jobs whose runner stopped heartbeating: requeue, or dead-letter when attempts are used up. */
export async function recoverStaleJobs(opts: { staleMs?: number; db?: Exec; log?: (event: string, f: Record<string, unknown>) => void } = {}): Promise<{ requeued: number; dead: number }> {
  const db = opts.db ?? ownerDb();
  const staleSec = (opts.staleMs ?? 120_000) / 1000;
  const rows = (await db.execute(sql`
    UPDATE growth_jobs SET
      status = CASE WHEN attempts < max_attempts THEN 'queued'::growth_job_status ELSE 'dead'::growth_job_status END,
      run_after = now(),
      last_error = CASE WHEN attempts < max_attempts THEN coalesce(last_error, 'runner stopped responding; requeued') ELSE 'runner stopped responding; attempts used up' END,
      finished_at = CASE WHEN attempts < max_attempts THEN NULL ELSE now() END,
      locked_by = NULL, locked_at = NULL, heartbeat_at = NULL
    WHERE id IN (SELECT id FROM growth_jobs WHERE status = 'running'
                   AND coalesce(heartbeat_at, locked_at, created_at) < now() - make_interval(secs => ${staleSec})
                 FOR UPDATE SKIP LOCKED)
    RETURNING id, type, status::text AS status, attempts`)) as unknown as Array<{ id: string; type: string; status: string; attempts: number }>;
  let requeued = 0, dead = 0;
  for (const r of rows) {
    if (r.status === 'dead') {
      dead++;
      await notify({ kind: 'job_dead', severity: 'warning', title: `Growth job failed: ${r.type}`, body: `A ${r.type} job stopped responding ${r.attempts} time(s) and was moved to the dead-letter list.`, meta: { jobId: r.id, type: r.type }, dedupeKey: `job_dead:${r.id}` });
    } else requeued++;
    opts.log?.(r.status === 'dead' ? 'job.stale_dead' : 'job.stale_requeued', { jobId: r.id, type: r.type, attempt: r.attempts });
  }
  return { requeued, dead };
}

/* ------------------------------------------------------------------ admin operations (behind requireAdmin2FA) */

/** Staff-triggered work: runs even in manual mode, with priority 10 and the staff actor. */
export async function enqueueAsStaff<T extends GrowthJobType>(actor: AdminActor, type: T, payload: JobPayloads[T], opts: Omit<EnqueueOptions, 'actor'> = {}): Promise<{ id: string; created: boolean }> {
  await assertElevated(actor);
  const res = await enqueueJob(type, payload, { priority: 10, ...opts, actor: { initiatedBy: 'staff', userId: actor.userId } });
  await growthAudit({ action: 'growth.job.enqueue', userId: actor.userId, ipHash: actor.ipHash, targetType: 'growth_job', targetId: res.id, meta: { type, created: res.created } });
  return res;
}

/** Cancel a queued (or dead) job. */
export async function cancelJob(actor: AdminActor, jobId: string, reason: string): Promise<boolean> {
  await assertElevated(actor);
  const rows = await ownerDb().update(schema.growthJobs).set({ status: 'cancelled', lastError: `cancelled by staff: ${reason}`.slice(0, 500), finishedAt: sql`now()` })
    .where(and(eq(schema.growthJobs.id, jobId), inArray(schema.growthJobs.status, ['queued', 'dead']))).returning({ id: schema.growthJobs.id });
  if (rows.length) await growthAudit({ action: 'growth.job.cancel', userId: actor.userId, ipHash: actor.ipHash, targetType: 'growth_job', targetId: jobId, meta: { reason: reason.slice(0, 200) } });
  return rows.length > 0;
}

/** Put dead or cancelled jobs back in the queue with fresh attempts. Several at once requires a step-up. */
export async function retryJobs(actor: AdminActor, jobIds: string[]): Promise<number> {
  if (!jobIds.length) return 0;
  if (jobIds.length > 1) await assertRecentStepUp(actor, 'retry_dead_jobs'); else await assertElevated(actor);
  const rows = await ownerDb().update(schema.growthJobs).set({ status: 'queued', attempts: 0, reschedules: 0, runAfter: sql`now()`, finishedAt: null, ...unlock })
    .where(and(inArray(schema.growthJobs.id, jobIds.slice(0, 200)), inArray(schema.growthJobs.status, ['dead', 'cancelled']))).returning({ id: schema.growthJobs.id });
  await growthAudit({ action: 'growth.job.retry', userId: actor.userId, ipHash: actor.ipHash, meta: { jobIds: rows.map((r) => r.id) } });
  return rows.length;
}

export async function listJobs(filter: { status?: JobStatus; type?: GrowthJobType; limit?: number } = {}) {
  const conds = [];
  if (filter.status) conds.push(eq(schema.growthJobs.status, filter.status));
  if (filter.type) conds.push(eq(schema.growthJobs.type, filter.type));
  return ownerDb().select({
    id: schema.growthJobs.id, type: schema.growthJobs.type, status: schema.growthJobs.status, attempts: schema.growthJobs.attempts,
    maxAttempts: schema.growthJobs.maxAttempts, reschedules: schema.growthJobs.reschedules, runAfter: schema.growthJobs.runAfter,
    lastError: schema.growthJobs.lastError, businessId: schema.growthJobs.businessId, initiatedBy: schema.growthJobs.initiatedBy,
    createdAt: schema.growthJobs.createdAt, finishedAt: schema.growthJobs.finishedAt, result: schema.growthJobs.result,
  }).from(schema.growthJobs).where(conds.length ? and(...conds) : undefined).orderBy(desc(schema.growthJobs.createdAt)).limit(Math.min(Math.max(filter.limit ?? 50, 1), 500));
}

export async function jobStats(db: Exec = ownerDb()): Promise<Array<{ type: string; status: string; count: number; oldestQueuedSec: number | null }>> {
  return (await db.execute(sql`
    SELECT type, status::text AS status, count(*)::int AS count,
      CASE WHEN status = 'queued' THEN extract(epoch FROM now() - min(run_after))::int END AS "oldestQueuedSec"
    FROM growth_jobs GROUP BY type, status ORDER BY type, status`)) as unknown as Array<{ type: string; status: string; count: number; oldestQueuedSec: number | null }>;
}
