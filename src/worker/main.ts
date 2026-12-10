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

// Playwright would install its own SIGINT/SIGTERM/SIGHUP handlers (closing every browser, i.e. every running
// scan, and exiting on SIGINT) unless told not to: the engine launches Chromium with handleSIGINT/handleSIGTERM/
// handleSIGHUP = false (src/engine/collect/browser.ts), so the graceful shutdown above stays in charge.

worker.start();
