/**
 * Cron-like scheduler for recurring growth jobs. Stateless and multi-runner safe: each slot is enqueued with the
 * idempotency key `sched:<name>:<local slot>`, so any number of runners ticking at the same time create one job.
 * Missed slots older than the look-back window are skipped (no catch-up storms after downtime).
 */
import type { Db } from '@/db/client';
import type { GrowthSettings } from '../settings';
import { defineSchedule, type GrowthJobType, type ScheduleDef } from '../types';
import { latestSlot, parseCron } from './cron';
import { enqueueJob } from './queue';

/**
 * Core schedules (types owned by other areas: they only run once that area registers a handler).
 * Areas may add more schedules through HandlerModule.schedules (e.g. discovery adds its own nightly run).
 */
export const CORE_SCHEDULES: ReadonlyArray<ScheduleDef> = [
  defineSchedule({ name: 'poll_inbox', cron: '*/5 * * * *', type: 'poll_inbox', payload: (i) => ({ source: String((i.config as { inbox?: { kind?: string } }).inbox?.kind ?? 'sandbox') }) }),
  defineSchedule({ name: 'schedule_followups', cron: '20 * * * *', type: 'schedule_followups', payload: {}, modes: ['supervised', 'autonomous'] }),
  defineSchedule({ name: 'retention', cron: '40 3 * * *', type: 'retention', payload: {} }),
  defineSchedule({ name: 'analytics_rollup', cron: '10 4 * * *', type: 'analytics_rollup', payload: {} }),
];

export interface SchedulerTickResult { enqueued: string[]; skipped: Array<{ name: string; reason: string }> }

export function validateSchedules(defs: ReadonlyArray<ScheduleDef>): void {
  const names = new Set<string>();
  for (const d of defs) {
    if (names.has(d.name)) throw new Error(`duplicate schedule name "${d.name}"`);
    names.add(d.name);
    parseCron(d.cron); // throws on a bad expression
  }
}

export async function schedulerTick(opts: {
  schedules: ReadonlyArray<ScheduleDef>; registeredTypes: ReadonlySet<GrowthJobType>; settings: GrowthSettings;
  now?: Date; lookbackMinutes?: number; db?: Db;
}): Promise<SchedulerTickResult> {
  const now = opts.now ?? new Date();
  const s = opts.settings;
  const tz = s.config.timezone;
  const out: SchedulerTickResult = { enqueued: [], skipped: [] };
  if (s.killSwitch) { out.skipped.push({ name: '*', reason: 'kill_switch' }); return out; }
  for (const def of opts.schedules) {
    if (!opts.registeredTypes.has(def.type)) { out.skipped.push({ name: def.name, reason: 'no_handler' }); continue; }
    if (def.modes && !def.modes.includes(s.mode)) { out.skipped.push({ name: def.name, reason: `mode_${s.mode}` }); continue; }
    const slot = latestSlot(parseCron(def.cron), now, tz, opts.lookbackMinutes ?? 10);
    if (!slot) continue;
    const payload = typeof def.payload === 'function'
      ? def.payload({ mode: s.mode, slot: slot.at, localSlot: slot.local, config: s.config as unknown as Record<string, unknown> })
      : def.payload;
    if (payload === null) { out.skipped.push({ name: def.name, reason: 'payload_null' }); continue; }
    const res = await enqueueJob(def.type, payload, { idempotencyKey: `sched:${def.name}:${slot.local}`, runAfter: slot.at, priority: def.priority ?? 0, db: opts.db });
    if (res.created) out.enqueued.push(def.name);
  }
  return out;
}
