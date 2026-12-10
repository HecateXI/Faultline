/**
 * Growth runner entry point ("pnpm growth"). A separate Node process from the scan worker: it claims growth jobs
 * from Postgres (growth_jobs), runs the registered handlers, ticks the growth scheduler and does housekeeping.
 * See src/server/growth/jobs/runner.ts and docs/growth/ARCHITECTURE.md.
 *
 * Safety: the kill switch (growth_settings.kill_switch) stops every claim; real email transports refuse to run
 * unless GROWTH_ALLOW_REAL_SEND=true (never set in development); the default mode is supervised.
 *
 * Env: GROWTH_RUNNER_CONCURRENCY (4), GROWTH_SHUTDOWN_GRACE_MS (20000), GROWTH_SUPPRESSION_KEY (required for
 *      sends and lead scans; without it those gates fail closed).
 *
 * Signals: SIGINT / SIGTERM / SIGHUP start a graceful shutdown (stop claiming, let running jobs finish within the
 * grace period, release the rest back to the queue). A second signal exits at once; stale recovery requeues.
 */
import 'dotenv/config';
import { createGrowthRunner } from '@/server/growth/jobs/runner';
import { HANDLER_MODULES } from '@/server/growth/jobs/modules';

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

const runner = createGrowthRunner({ modules: HANDLER_MODULES });

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) process.exit(1);
  shuttingDown = true;
  console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'runner.signal', signal }));
  try { await runner.stop(); } catch (e) { console.error('[growth] shutdown error', e); process.exitCode = 1; }
  process.exit();
}
for (const s of SHUTDOWN_SIGNALS) process.on(s, () => void shutdown(s));
process.on('unhandledRejection', (e) => { console.error('[growth] unhandled rejection', e instanceof Error ? e.message : e); });

runner.start();
