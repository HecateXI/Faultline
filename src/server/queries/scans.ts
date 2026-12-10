import 'server-only';
/** Read models for /app/scans and the header of /app/scans/[id]. */
import { sql } from 'drizzle-orm';
import type { ScanLimits, ScanProgress, ScanStats } from '@/engine/types';
import { inOrg, int, intOrNull, iso, isoReq, isUuid, rows, type Ctx } from './common';

export type ScanStatus = 'queued' | 'running' | 'completed' | 'failed' | 'blocked' | 'canceled';
export interface ScanListItem {
  id: string; status: ScanStatus; origin: string; score: number | null; siteId: string | null; siteName: string | null; hostname: string;
  createdAt: string; startedAt: string | null; finishedAt: string | null; stats: Partial<ScanStats>; progress: Partial<ScanProgress>;
  error: string | null; createdByName: string | null; shared: boolean;
}

export async function listScans(ctx: Ctx, opts: { siteId?: string; status?: 'active' | 'done' | 'all'; limit?: number } = {}): Promise<ScanListItem[]> {
  const org = ctx.orgId;
  const conds = [sql`sc.org_id = ${org}`];
  if (opts.siteId && isUuid(opts.siteId)) conds.push(sql`sc.site_id = ${opts.siteId}`);
  if (opts.status === 'active') conds.push(sql`sc.status IN ('queued','running')`);
  if (opts.status === 'done') conds.push(sql`sc.status NOT IN ('queued','running')`);
  return inOrg(ctx, async (tx) => {
    const r = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT sc.id, sc.status, sc.origin, sc.score, sc.site_id, s.name AS site_name, sc.hostname, sc.created_at, sc.started_at, sc.finished_at,
             sc.stats, sc.progress, sc.error, u.name AS created_by_name, sc.share_token, sc.share_expires_at
      FROM scans sc LEFT JOIN sites s ON s.id = sc.site_id LEFT JOIN users u ON u.id = sc.created_by
      WHERE ${sql.join(conds, sql` AND `)}
      ORDER BY (sc.status IN ('queued','running')) DESC, sc.created_at DESC
      LIMIT ${Math.min(500, opts.limit ?? 200)}`));
    const now = Date.now();
    return r.map((x) => ({
      id: String(x.id), status: x.status as ScanStatus, origin: String(x.origin), score: intOrNull(x.score), siteId: (x.site_id as string | null) ?? null,
      siteName: (x.site_name as string | null) ?? null, hostname: String(x.hostname), createdAt: isoReq(x.created_at), startedAt: iso(x.started_at),
      finishedAt: iso(x.finished_at), stats: (x.stats as Partial<ScanStats>) ?? {}, progress: (x.progress as Partial<ScanProgress>) ?? {},
      error: (x.error as string | null) ?? null, createdByName: (x.created_by_name as string | null) ?? null,
      shared: !!x.share_token && (!x.share_expires_at || Date.parse(isoReq(x.share_expires_at)) > now),
    }));
  });
}

export interface ScanHeader {
  id: string; status: ScanStatus; origin: string; score: number | null; siteId: string | null; siteName: string | null; siteArchived: boolean;
  hostname: string; targetUrl: string; createdAt: string; queuedAt: string; startedAt: string | null; finishedAt: string | null;
  progress: Partial<ScanProgress>; stats: Partial<ScanStats>; limits: Partial<ScanLimits>; error: string | null;
  shareToken: string | null; shareExpiresAt: string | null; createdByName: string | null;
  /** Completed scans of the same site before this one (0 = first scan). */
  previousCompleted: number;
  previousScanId: string | null; previousScore: number | null;
}

export async function getScanHeader(ctx: Ctx, scanId: string): Promise<ScanHeader | null> {
  if (!isUuid(scanId)) return null;
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const x = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT sc.*, s.name AS site_name, s.archived_at AS site_archived, u.name AS created_by_name
      FROM scans sc LEFT JOIN sites s ON s.id = sc.site_id LEFT JOIN users u ON u.id = sc.created_by
      WHERE sc.id = ${scanId} AND sc.org_id = ${org} LIMIT 1`))[0];
    if (!x) return null;
    let previousCompleted = 0, previousScanId: string | null = null, previousScore: number | null = null;
    if (x.site_id) {
      const p = rows<Record<string, unknown>>(await tx.execute(sql`
        SELECT id, score, count(*) OVER ()::int AS n FROM scans
        WHERE site_id = ${String(x.site_id)} AND org_id = ${org} AND status = 'completed' AND created_at < ${isoReq(x.created_at)}::timestamptz
        ORDER BY created_at DESC LIMIT 1`))[0];
      if (p) { previousCompleted = int(p.n); previousScanId = String(p.id); previousScore = intOrNull(p.score); }
    }
    const expires = iso(x.share_expires_at);
    const shareValid = !!x.share_token && (!expires || Date.parse(expires) > Date.now());
    return {
      id: String(x.id), status: x.status as ScanStatus, origin: String(x.origin), score: intOrNull(x.score), siteId: (x.site_id as string | null) ?? null,
      siteName: (x.site_name as string | null) ?? null, siteArchived: x.site_archived != null, hostname: String(x.hostname), targetUrl: String(x.target_url),
      createdAt: isoReq(x.created_at), queuedAt: isoReq(x.queued_at), startedAt: iso(x.started_at), finishedAt: iso(x.finished_at),
      progress: (x.progress as Partial<ScanProgress>) ?? {}, stats: (x.stats as Partial<ScanStats>) ?? {}, limits: (x.limits as Partial<ScanLimits>) ?? {},
      error: (x.error as string | null) ?? null, shareToken: shareValid ? String(x.share_token) : null, shareExpiresAt: shareValid ? expires : null,
      createdByName: (x.created_by_name as string | null) ?? null, previousCompleted, previousScanId, previousScore,
    };
  });
}
