import { sql } from 'drizzle-orm';
import { ownerDb } from '@/db/client';

export interface RateResult { ok: boolean; remaining: number; retryAfterSec: number }

/**
 * Fixed-window rate limiter backed by Postgres (no Redis needed at this scale).
 * Atomically increments and returns whether the caller is still within `limit`.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<RateResult> {
  const rows = (await ownerDb().execute(sql`
    INSERT INTO rate_limits (key, window_start, count)
    VALUES (${key}, to_timestamp(floor(extract(epoch from now()) / ${windowSec}) * ${windowSec}), 1)
    ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
    RETURNING count, extract(epoch from (window_start + make_interval(secs => ${windowSec}) - now()))::int AS retry
  `)) as unknown as Array<{ count: number; retry: number }>;
  const { count, retry } = rows[0];
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfterSec: Math.max(1, retry) };
}

/** Read the current count without incrementing. */
export async function rateCount(key: string, windowSec: number): Promise<number> {
  const rows = (await ownerDb().execute(sql`
    SELECT count FROM rate_limits WHERE key = ${key}
      AND window_start = to_timestamp(floor(extract(epoch from now()) / ${windowSec}) * ${windowSec})
  `)) as unknown as Array<{ count: number }>;
  return rows[0]?.count ?? 0;
}

export async function pruneRateLimits(): Promise<void> {
  await ownerDb().execute(sql`DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`);
}
