/**
 * Scan worker entry point ("pnpm worker"). Separate Node process: claims queued scans from Postgres, runs
 * the real detection engine, persists results. See runner.ts for the job loop.
 *
 * Env: WORKER_CONCURRENCY (2), WORKER_MAX_ATTEMPTS (3), MAX_SCANS_PER_HOUR (120), SCHEDULE_DEMO (false),
 *      WORKER_SHUTDOWN_GRACE_MS (25000).
 */
import 'dotenv/config';
import { createWorker } from './runner';

const worker = createWorker();
worker.start();

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) { process.exit(1); } // second signal: leave now; stale recovery requeues the jobs
  shuttingDown = true;
  console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'worker.signal', signal }));
  try { await worker.stop(); } catch (e) { console.error('[worker] shutdown error', e); process.exitCode = 1; }
  process.exit();
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => { console.error('[worker] unhandled rejection', e); });
