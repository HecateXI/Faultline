import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import { parseCron, cronMatches, latestSlot } from '@/server/growth/jobs/cron';
import {
  backoffMs, claimNextJob, completeJob, enqueueJob, GateRefusedError, PermanentJobError, recoverStaleJobs, MAX_RESCHEDULES,
} from '@/server/growth/jobs/queue';
import { schedulerTick, CORE_SCHEDULES } from '@/server/growth/jobs/scheduler';
import { buildRegistry, createGrowthRunner, housekeeping, runJob, type GrowthRunner } from '@/server/growth/jobs/runner';
import { consumeQuota, exhaustedJobTypes, loadGrowthSettings } from '@/server/growth/settings';
import { defineHandler, type GrowthJobType, type HandlerModule, type JobHandler } from '@/server/growth/types';
import { db, makeBusiness, quietLog, resetGrowth, setConfig, setSettingsRow, sleep } from './helpers';

const R = 'growth-test:1';
const deps = (over: Partial<Parameters<typeof runJob>[2]> = {}): Parameters<typeof runJob>[2] => ({
  runnerId: R, heartbeatMs: 5000, defaultTimeoutMs: 30_000, backoff: () => 60_000, log: quietLog, db: db(), ...over,
});
const uuid = () => crypto.randomUUID();
const jobRow = async (id: string) => (await db().select().from(schema.growthJobs).where(eq(schema.growthJobs.id, id)))[0];
const claimAs = (runner = R, types: GrowthJobType[] = ['qualify'], conc = 8) => claimNextJob(runner, { types, concurrency: () => conc, db: db() });

let runners: GrowthRunner[] = [];
beforeEach(async () => { await resetGrowth(); });
afterEach(async () => { for (const r of runners) await r.stop(); runners = []; });

describe('enqueueJob', () => {
  it('validates the payload against the job type schema', async () => {
    await expect(enqueueJob('qualify', { businessId: 'not-a-uuid', scanId: uuid() } as never)).rejects.toThrow();
    await expect(enqueueJob('send_message', {} as never)).rejects.toThrow();
    const ok = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    expect(ok.created).toBe(true);
  });

  it('is idempotent on the idempotency key, even with 20 concurrent enqueues', async () => {
    const payload = { businessId: uuid(), scanId: uuid() };
    const results = await Promise.all(Array.from({ length: 20 }, () => enqueueJob('qualify', payload, { idempotencyKey: 'qualify:x:y' })));
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    const [{ n }] = (await db().execute(sql`SELECT count(*)::int AS n FROM growth_jobs`)) as unknown as Array<{ n: number }>;
    expect(n).toBe(1);
    // A finished job keeps its key: enqueueing again is still a no-op.
    const claimed = await claimAs();
    await completeJob(claimed!.id, R);
    const again = await enqueueJob('qualify', payload, { idempotencyKey: 'qualify:x:y' });
    expect(again).toEqual({ id: results[0].id, created: false });
  });

  it('records who initiated the job (system by default, staff when given)', async () => {
    const sys = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    const userId = (await db().insert(schema.users).values({ email: `s-${uuid()}@example.test`, name: 's', passwordHash: 'x', isStaff: true }).returning({ id: schema.users.id }))[0].id;
    const staff = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { actor: { initiatedBy: 'staff', userId } });
    expect((await jobRow(sys.id))).toMatchObject({ initiatedBy: 'system', createdBy: null, maxAttempts: 5 });
    expect((await jobRow(staff.id))).toMatchObject({ initiatedBy: 'staff', createdBy: userId });
  });
});

describe('claimNextJob', () => {
  it('four racing runners claim 40 jobs exactly once each', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 40; i++) ids.add((await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() })).id);
    const claimed: string[] = [];
    const runner = async (name: string) => { for (;;) { const j = await claimAs(name, ['qualify'], 100); if (!j) return; claimed.push(j.id); } };
    await Promise.all(['a:1', 'b:2', 'c:3', 'd:4'].map(runner));
    expect(claimed).toHaveLength(40);
    expect(new Set(claimed)).toEqual(ids);
    const rows = await db().select().from(schema.growthJobs);
    expect(rows.every((r) => r.status === 'running' && r.attempts === 1 && r.lockedBy)).toBe(true);
  });

  it('enforces per-type concurrency across racing runners', async () => {
    for (let i = 0; i < 6; i++) await enqueueJob('send_message', { messageId: uuid() });
    const got = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((n) => claimNextJob(n, { types: ['send_message'], concurrency: () => 1, db: db() })));
    expect(got.filter(Boolean)).toHaveLength(1);
    // Other types are unaffected by a full type.
    await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    const q = await claimNextJob('f', { types: ['send_message', 'qualify'], concurrency: (t) => (t === 'send_message' ? 1 : 2), db: db() });
    expect(q?.type).toBe('qualify');
    // When the running send finishes, the next one can be claimed.
    const running = got.find(Boolean)!;
    await completeJob(running.id, running.lockedBy!);
    expect((await claimNextJob('g', { types: ['send_message'], concurrency: () => 1, db: db() }))?.type).toBe('send_message');
  });

  it('respects run_after and priority, and never claims a type with concurrency 0', async () => {
    const later = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { runAfter: new Date(Date.now() + 60_000) });
    const low = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { priority: 0 });
    const high = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { priority: 10 });
    expect(await claimAs(R, ['qualify'], 0)).toBeNull();
    expect((await claimAs())?.id).toBe(high.id);
    expect((await claimAs())?.id).toBe(low.id);
    expect(await claimAs()).toBeNull();
    expect((await jobRow(later.id)).status).toBe('queued');
  });

  it('claims nothing while the kill switch is on (checked inside the claim query)', async () => {
    await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    await setSettingsRow({ killSwitch: true });
    expect(await claimAs()).toBeNull();
    await setSettingsRow({ killSwitch: false });
    expect(await claimAs()).not.toBeNull();
  });

  it('fails closed when the settings row is missing', async () => {
    await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    await db().execute(sql`DELETE FROM growth_settings`);
    expect(await claimAs()).toBeNull();
    await loadGrowthSettings(db()); // recreates the default row (kill switch off)
    expect(await claimAs()).not.toBeNull();
  });
});

describe('runJob outcomes', () => {
  const handler = (run: JobHandler['run'], timeoutMs?: number): JobHandler => ({ type: 'qualify', run, timeoutMs });
  const claimOne = async () => { await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }); return (await claimAs())!; };

  it('done -> succeeded with the result', async () => {
    const row = await claimOne();
    expect(await runJob(row, handler(async () => ({ kind: 'done', result: { score: 72 } })), deps())).toBe('succeeded');
    expect(await jobRow(row.id)).toMatchObject({ status: 'succeeded', result: { score: 72 }, lockedBy: null });
  });

  it('failures retry with backoff, then go to the dead-letter state with a notification', async () => {
    await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { maxAttempts: 2 });
    const boom = handler(async () => { throw new Error('provider timeout for owner@example.com'); });
    let row = (await claimAs())!;
    expect(await runJob(row, boom, deps())).toBe('retry');
    const after1 = await jobRow(row.id);
    expect(after1).toMatchObject({ status: 'queued', attempts: 1 });
    expect(after1.lastError).toContain('provider timeout for [email]'); // no addresses in operator logs
    expect(after1.runAfter.getTime()).toBeGreaterThan(Date.now() + 50_000);
    await db().update(schema.growthJobs).set({ runAfter: new Date(Date.now() - 1000) }).where(eq(schema.growthJobs.id, row.id));
    row = (await claimAs())!;
    expect(row.attempts).toBe(2);
    expect(await runJob(row, boom, deps())).toBe('dead');
    expect(await jobRow(row.id)).toMatchObject({ status: 'dead', attempts: 2 });
    const notes = await db().select().from(schema.growthNotifications);
    expect(notes.map((n) => n.kind)).toEqual(['job_dead']);
  });

  it('PermanentJobError goes straight to dead', async () => {
    const row = await claimOne();
    expect(await runJob(row, handler(async () => { throw new PermanentJobError('bad data'); }), deps())).toBe('dead');
  });

  it('reschedule does not use an attempt', async () => {
    const row = await claimOne();
    expect(await runJob(row, handler(async () => ({ kind: 'reschedule', delayMs: 30_000, reason: 'scan still running' })), deps())).toBe('rescheduled');
    const j = await jobRow(row.id);
    expect(j).toMatchObject({ status: 'queued', attempts: 0, reschedules: 1, result: { waiting: 'scan still running' } });
    expect(j.runAfter.getTime()).toBeGreaterThan(Date.now() + 20_000);
    expect(MAX_RESCHEDULES).toBeGreaterThan(100);
  });

  it('gate refusals reschedule (retryAt) or cancel (no retryAt), never fail', async () => {
    let row = await claimOne();
    const retryAt = new Date(Date.now() + 3_600_000);
    expect(await runJob(row, handler(async () => { throw new GateRefusedError({ ok: false, reason: 'daily_cap', message: 'cap', retryAt }); }), deps())).toBe('rescheduled');
    expect(await jobRow(row.id)).toMatchObject({ status: 'queued', attempts: 0 });
    row = await claimOne();
    expect(await runJob(row, handler(async () => { throw new GateRefusedError({ ok: false, reason: 'compliance_blocked', message: 'blocked' }); }), deps())).toBe('cancelled');
    expect((await jobRow(row.id)).lastError).toMatch(/compliance_blocked/);
  });

  it('an invalid stored payload cancels the job (retrying cannot fix it)', async () => {
    const row = await claimOne();
    row.payload = { businessId: 'nope' };
    let ran = false;
    expect(await runJob(row, handler(async () => { ran = true; return { kind: 'done' }; }), deps())).toBe('cancelled');
    expect(ran).toBe(false);
  });

  it('a handler that hangs is stopped by its timeout and retried', async () => {
    const row = await claimOne();
    const hang = handler(() => new Promise(() => {}), 150);
    expect(await runJob(row, hang, deps())).toBe('retry');
    expect((await jobRow(row.id)).lastError).toMatch(/JobTimeoutError/);
  });

  it('a runner that lost its lock does not overwrite the new owner', async () => {
    const row = await claimOne();
    const slow = handler(async (ctx) => { await new Promise<void>((r) => ctx.signal.addEventListener('abort', () => r())); return { kind: 'done' }; });
    const p = runJob(row, slow, deps({ heartbeatMs: 30 }));
    await sleep(20);
    await db().update(schema.growthJobs).set({ lockedBy: 'someone-else' }).where(eq(schema.growthJobs.id, row.id));
    expect(await p).toBe('lost');
    expect(await jobRow(row.id)).toMatchObject({ status: 'running', lockedBy: 'someone-else' });
  });

  it('ctx.enqueue chains work with the same actor, idempotently', async () => {
    const row = await claimOne();
    const chain = handler(async (ctx) => {
      await ctx.enqueue('evaluate_eligibility', { contactId: '00000000-0000-4000-8000-000000000001', purpose: 'draft' }, { idempotencyKey: `eval:${ctx.job.id}` });
      await ctx.enqueue('evaluate_eligibility', { contactId: '00000000-0000-4000-8000-000000000001', purpose: 'draft' }, { idempotencyKey: `eval:${ctx.job.id}` });
      return { kind: 'done' };
    });
    await runJob(row, chain, deps());
    const evals = await db().select().from(schema.growthJobs).where(eq(schema.growthJobs.type, 'evaluate_eligibility'));
    expect(evals).toHaveLength(1);
    expect(evals[0]).toMatchObject({ initiatedBy: 'system', idempotencyKey: `eval:${row.id}` });
  });
});

describe('recoverStaleJobs', () => {
  it('requeues jobs whose runner stopped heartbeating, and dead-letters them when attempts are used up', async () => {
    const a = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    const b = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() }, { maxAttempts: 1 });
    await claimAs(); await claimAs();
    await db().update(schema.growthJobs).set({ heartbeatAt: new Date(Date.now() - 10 * 60_000) });
    const r = await recoverStaleJobs({ staleMs: 60_000, db: db() });
    expect(r).toEqual({ requeued: 1, dead: 1 });
    expect(await jobRow(a.id)).toMatchObject({ status: 'queued', lockedBy: null });
    expect(await jobRow(b.id)).toMatchObject({ status: 'dead' });
  });
});

describe('backoff', () => {
  it('grows exponentially with bounded jitter and a cap', () => {
    const mid = () => 0.5;
    expect([1, 2, 3, 4].map((a) => backoffMs(a, { random: mid }))).toEqual([30_000, 60_000, 120_000, 240_000]);
    expect(backoffMs(20, { random: mid })).toBe(3_600_000);
    expect(backoffMs(1, { random: () => 0 })).toBe(24_000);
    expect(backoffMs(1, { random: () => 1 })).toBe(36_000);
  });
});

describe('cron', () => {
  it('parses fields, ranges, steps, lists and Sunday as 0 or 7', () => {
    const s = parseCron('*/15 9-17 * * 1-5');
    expect([...s.minute]).toEqual([0, 15, 30, 45]);
    expect([...s.hour]).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(parseCron('0 0 * * 7').dow.has(0)).toBe(true);
    expect([...parseCron('5/20 * * * *').minute]).toEqual([5, 25, 45]);
    expect(() => parseCron('* * * *')).toThrow();
    expect(() => parseCron('61 * * * *')).toThrow();
    expect(() => parseCron('a * * * *')).toThrow();
  });

  it('matches in the growth time zone, across daylight-saving changes', () => {
    const s = parseCron('40 3 * * *');
    expect(cronMatches(s, new Date('2026-12-10T02:40:00Z'), 'Europe/Brussels')).toBe(true);   // CET = UTC+1
    expect(cronMatches(s, new Date('2026-07-10T01:40:00Z'), 'Europe/Brussels')).toBe(true);   // CEST = UTC+2
    expect(cronMatches(s, new Date('2026-12-10T03:40:00Z'), 'Europe/Brussels')).toBe(false);
    const slot = latestSlot(parseCron('*/5 * * * *'), new Date('2026-12-10T10:07:30Z'), 'Europe/Brussels');
    expect(slot).toEqual({ at: new Date('2026-12-10T10:05:00Z'), local: '2026-12-10T11:05' });
    expect(latestSlot(s, new Date('2026-12-10T05:00:00Z'), 'Europe/Brussels', 10)).toBeNull();
  });
});

describe('scheduler', () => {
  const types = new Set<GrowthJobType>(['retention', 'poll_inbox', 'schedule_followups', 'analytics_rollup']);

  it('enqueues each slot once even when several runners tick at the same moment', async () => {
    const settings = await loadGrowthSettings(db());
    const now = new Date('2026-12-10T02:41:00Z'); // 03:41 Brussels: retention (03:40) is due
    const ticks = await Promise.all([1, 2, 3].map(() => schedulerTick({ schedules: CORE_SCHEDULES, registeredTypes: types, settings, now, db: db() })));
    expect(ticks.flatMap((t) => t.enqueued).filter((n) => n === 'retention')).toHaveLength(1);
    const rows = await db().select().from(schema.growthJobs).where(eq(schema.growthJobs.type, 'retention'));
    expect(rows).toHaveLength(1);
    expect(rows[0].idempotencyKey).toBe('sched:retention:2026-12-10T03:40');
  });

  it('skips types without a handler, modes not listed, and everything under the kill switch', async () => {
    let settings = await loadGrowthSettings(db());
    const now = new Date('2026-12-10T10:20:00Z'); // :20 -> schedule_followups; */5 -> poll_inbox
    const r1 = await schedulerTick({ schedules: CORE_SCHEDULES, registeredTypes: new Set(['retention']), settings, now, db: db() });
    expect(r1.enqueued).toEqual([]);
    expect(r1.skipped.map((s) => s.reason)).toContain('no_handler');
    await setSettingsRow({ mode: 'manual' });
    settings = await loadGrowthSettings(db());
    const r2 = await schedulerTick({ schedules: CORE_SCHEDULES, registeredTypes: types, settings, now, db: db() });
    expect(r2.enqueued).toEqual(['poll_inbox']);
    expect(r2.skipped).toContainEqual({ name: 'schedule_followups', reason: 'mode_manual' });
    await setSettingsRow({ killSwitch: true });
    settings = await loadGrowthSettings(db());
    const r3 = await schedulerTick({ schedules: CORE_SCHEDULES, registeredTypes: types, settings, now: new Date('2026-12-10T10:25:00Z'), db: db() });
    expect(r3.enqueued).toEqual([]);
  });
});

describe('growth runner (end to end with fake handlers)', () => {
  it('processes a chain of jobs, honouring per-type daily caps at claim time', async () => {
    const seen: string[] = [];
    const mod: HandlerModule = {
      area: 'test',
      handlers: [
        defineHandler({ type: 'request_scan', run: async (ctx) => { seen.push(`scan:${ctx.job.payload.businessId}`); await ctx.enqueue('qualify', { businessId: ctx.job.payload.businessId, scanId: uuid() }, { idempotencyKey: `q:${ctx.job.payload.businessId}` }); return { kind: 'done' }; } }),
        defineHandler({ type: 'qualify', run: async (ctx) => { seen.push(`qualify:${ctx.job.payload.businessId}`); return { kind: 'done', result: { score: 70 } }; } }),
      ],
    };
    const r = createGrowthRunner({ runnerId: 'e2e:1', modules: [mod], log: quietLog, maxConcurrent: 3 });
    runners.push(r);
    expect([...r.registeredTypes].sort()).toEqual(['qualify', 'request_scan']);
    const b1 = await makeBusiness(), b2 = await makeBusiness();
    await enqueueJob('request_scan', { businessId: b1.id, purpose: 'qualification' });
    await enqueueJob('request_scan', { businessId: b2.id, purpose: 'qualification' });
    await enqueueJob('send_message', { messageId: uuid() }); // no handler registered: stays queued
    for (let i = 0; i < 6; i++) { await r.pump(); await r.idle(); }
    expect(seen.sort()).toEqual([`qualify:${b1.id}`, `qualify:${b2.id}`, `scan:${b1.id}`, `scan:${b2.id}`].sort());
    const rows = await db().select().from(schema.growthJobs);
    expect(rows.filter((j) => j.status === 'succeeded')).toHaveLength(4);
    expect(rows.find((j) => j.type === 'send_message')?.status).toBe('queued');

    // The scan quota is used up today: request_scan jobs are not claimed.
    await setConfig((c) => ({ ...c, limits: { ...c.limits, scansPerDay: 1 } }));
    const s = await loadGrowthSettings(db());
    expect((await consumeQuota('scan', 1, 1, { db: db(), tz: s.config.timezone })).ok).toBe(true);
    expect(await exhaustedJobTypes(s, db())).toContain('request_scan');
    await enqueueJob('request_scan', { businessId: b1.id, purpose: 'reverify' });
    expect(await r.pump()).toBe(0);
  });

  it('kill switch: the runner claims nothing', async () => {
    const ran: string[] = [];
    const r = createGrowthRunner({ runnerId: 'ks:1', modules: [{ area: 't', handlers: [defineHandler({ type: 'qualify', run: async (ctx) => { ran.push(ctx.job.id); return { kind: 'done' }; } })] }], log: quietLog });
    runners.push(r);
    await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    await setSettingsRow({ killSwitch: true });
    expect(await r.pump()).toBe(0);
    await setSettingsRow({ killSwitch: false });
    expect(await r.pump()).toBe(1);
    await r.idle();
    expect(ran).toHaveLength(1);
  });

  it('graceful stop releases a job that does not finish within the grace period', async () => {
    const r = createGrowthRunner({ runnerId: 'stop:1', shutdownGraceMs: 50, log: quietLog, modules: [{ area: 't', handlers: [defineHandler({ type: 'qualify', run: (ctx) => new Promise((res) => ctx.signal.addEventListener('abort', () => res({ kind: 'done' }))) })] }] });
    const { id } = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    expect(await r.pump()).toBe(1);
    await r.stop();
    expect(await jobRow(id)).toMatchObject({ status: 'queued', attempts: 0, lockedBy: null });
  });

  it('refuses two handlers for one type', () => {
    const h = defineHandler({ type: 'qualify', run: async () => ({ kind: 'done' }) });
    expect(() => buildRegistry([{ area: 'a', handlers: [h] }, { area: 'b', handlers: [h] }])).toThrow(/two handlers/);
  });
});

describe('housekeeping', () => {
  it('prunes old finished jobs, scrubs ingest payloads and closes dangling AI reservations as spent', async () => {
    const old = new Date(Date.now() - 40 * 864e5);
    const { id: done } = await enqueueJob('qualify', { businessId: uuid(), scanId: uuid() });
    await db().update(schema.growthJobs).set({ status: 'succeeded', finishedAt: old }).where(eq(schema.growthJobs.id, done));
    const record = { source: 'manual', sourceRef: 'r1', license: 'founder-list', retrievedAt: new Date().toISOString(), fields: ['name'], data: {} };
    const { id: ing } = await enqueueJob('ingest', { sourceId: 'manual', businesses: [{ name: 'Shop', email: { address: 'info@shop.example', kind: 'own_website' }, record }] });
    await db().update(schema.growthJobs).set({ status: 'succeeded', finishedAt: new Date(Date.now() - 8 * 864e5) }).where(eq(schema.growthJobs.id, ing));
    await db().insert(schema.growthAiUsage).values({ purpose: 'qualify', model: 'claude-haiku-5-5', reservedEur: '0.010000', createdAt: new Date(Date.now() - 2 * 3600_000) });
    const r = await housekeeping(db());
    expect(r).toMatchObject({ jobsDeleted: 1, payloadsScrubbed: 1, aiReservationsClosed: 1 });
    expect((await jobRow(ing)).payload).toEqual({});
    const [ai] = await db().select().from(schema.growthAiUsage);
    expect(ai).toMatchObject({ status: 'failed', costEur: '0.010000' });
  });
});
