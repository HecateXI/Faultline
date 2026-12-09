import { sql } from 'drizzle-orm';
import { ownerDb } from '@/db/client';

export const dynamic = 'force-dynamic';

/** GET /api/health -> liveness of the database, the scan queue and the worker. System counts only: no tenant data, no secrets. */
export async function GET(): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const db = ownerDb();
    const [q] = (await db.execute(sql`
      SELECT count(*) FILTER (WHERE status = 'queued')::int AS queued,
             count(*) FILTER (WHERE status = 'running')::int AS running,
             coalesce(greatest(0, extract(epoch FROM now() - min(queued_at) FILTER (WHERE status = 'queued')))::int, 0) AS oldest
      FROM scans WHERE status IN ('queued','running')`)) as unknown as Array<{ queued: number; running: number; oldest: number }>;
    const [w] = (await db.execute(sql`SELECT extract(epoch FROM now() - max(last_seen_at))::int AS sec FROM worker_heartbeats`)) as unknown as Array<{ sec: number | null }>;
    return Response.json({
      ok: true, db: true,
      queue: { queued: q.queued, running: q.running, oldestQueuedSec: q.oldest },
      worker: { lastHeartbeatSec: w?.sec ?? null },
    }, { headers });
  } catch (e) {
    console.error('[api] GET /api/health failed', e);
    return Response.json({ ok: false, db: false, queue: { queued: 0, running: 0, oldestQueuedSec: 0 }, worker: { lastHeartbeatSec: null } }, { status: 503, headers });
  }
}
