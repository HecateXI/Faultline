/**
 * Scan worker entry point ("pnpm worker"). Separate Node process: claims queued scans from Postgres, runs
 * the real detection engine, persists results. See runner.ts for the job loop.
 *
 * Env: WORKER_CONCURRENCY (2), WORKER_MAX_ATTEMPTS (3), MAX_SCANS_PER_HOUR (120), SCHEDULE_DEMO (false),
 *      WORKER_SHUTDOWN_GRACE_MS (25000).
 *
 * Signals: SIGINT / SIGTERM / SIGHUP start a graceful shutdown (stop claiming, let running scans finish within
 * the grace period, release the rest back to the queue). A second signal exits at once; stale recovery then
 * requeues whatever was left running.
 */
import 'dotenv/config';
import { createWorker } from './runner';

const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

const worker = createWorker();

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) { process.exit(1); } // second signal: leave now; stale recovery requeues the jobs
  shuttingDown = true;
  console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'worker.signal', signal }));
  try { await worker.stop(); } catch (e) { console.error('[worker] shutdown error', e); process.exitCode = 1; }
  process.exit();
}
for (const s of SHUTDOWN_SIGNALS) process.on(s, () => void shutdown(s));
process.on('unhandledRejection', (e) => { console.error('[worker] unhandled rejection', e); });

/**
 * The worker owns the process lifecycle. Playwright (launched by the engine for every scan) installs
 * SIGINT/SIGTERM/SIGHUP handlers unless it is launched with handleSIGINT/handleSIGTERM/handleSIGHUP = false;
 * they close ALL browsers (killing the scans in progress) and, for SIGINT, call process.exit(130) before the
 * graceful shutdown above can finish. Signal handlers registered from inside playwright-core are therefore
 * ignored. Everything else (e.g. tsx's signal relay) is untouched, and so is Playwright's 'exit' handler, so
 * browsers are still killed when the process really exits.
 */
function shieldSignalsFromPlaywright(): void {
  const reserved = new Set<string | symbol>(SHUTDOWN_SIGNALS);
  let logged = false;
  for (const method of ['on', 'addListener', 'once', 'prependListener', 'prependOnceListener'] as const) {
    const original = process[method] as (...args: unknown[]) => NodeJS.Process;
    (process as unknown as Record<string, unknown>)[method] = function (this: NodeJS.Process, event: string | symbol, ...rest: unknown[]) {
      if (reserved.has(event) && /[\\/]playwright-core[\\/]/.test(new Error().stack ?? '')) {
        if (!logged) { logged = true; console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'worker.signal_handler_ignored', signal: String(event), from: 'playwright' })); }
        return this;
      }
      return original.call(this, event, ...rest);
    };
  }
}
shieldSignalsFromPlaywright();

worker.start();
