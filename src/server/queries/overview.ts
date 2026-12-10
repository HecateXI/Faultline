import 'server-only';
/**
 * Read model for /app (overview): health across sites, what to fix first, recent changes, scans running now and
 * usage against the plan. Everything is derived from stored scans and issues; nothing is estimated.
 */
import { sql } from 'drizzle-orm';
import type { ScanProgress, Severity } from '@/engine/types';
import { PLANS, type PlanId } from '@/lib/plans';
import { countScansThisMonth } from '@/server/scans/service';
import { emptyCounts, inOrg, int, intOrNull, iso, isoReq, rows, type Ctx, type SeverityCounts } from './common';

export interface HistoryPoint { scanId: string; at: string; score: number | null; status: 'completed' | 'failed' | 'blocked' }
export interface SiteHealth {
  id: string; name: string; hostname: string; url: string; clientName: string | null;
  schedule: 'manual' | 'weekly' | 'daily'; lastScore: number | null; verified: boolean;
  lastScan: { id: string; status: string; at: string } | null;
  history: HistoryPoint[];
  open: SeverityCounts;
  running: boolean;
}
export interface FixFirstItem {
  id: string; title: string; severity: Severity; confidence: 'confirmed' | 'suspected'; category: string;
  siteId: string; siteName: string; recurrences: number; seen: number; impact: string | null; pageUrl: string | null;
  affectedCount: number; firstDetectedAt: string; lastSeenAt: string;
}
export type ChangeItem =
  | { kind: 'baseline'; at: string; siteId: string; siteName: string; scanId: string | null; count: number }
  | { kind: 'new' | 'resolved' | 'returned'; at: string; siteId: string; siteName: string; issueId: string; title: string; severity: Severity };
export interface RunningScan {
  id: string; siteId: string | null; siteName: string | null; hostname: string; status: 'queued' | 'running';
  progress: Partial<ScanProgress>; queuedAt: string; startedAt: string | null;
}
export interface Usage { plan: PlanId; planName: string; scansThisMonth: number; scansPerMonth: number; activeSites: number; maxSites: number; archivedSites: number }
export interface OverviewData { sites: SiteHealth[]; open: SeverityCounts; fixFirst: FixFirstItem[]; changes: ChangeItem[]; running: RunningScan[]; usage: Usage }

const SEV_ORDER = sql`CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`;

export async function getOverview(ctx: Ctx, plan: PlanId): Promise<OverviewData> {
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const siteRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT s.id, s.name, s.hostname, s.url, s.client_name, s.schedule, s.last_score, s.verified_at,
             ls.id AS last_id, ls.status AS last_status, coalesce(ls.finished_at, ls.created_at) AS last_at
      FROM sites s
      LEFT JOIN LATERAL (SELECT id, status, finished_at, created_at FROM scans WHERE site_id = s.id ORDER BY created_at DESC LIMIT 1) ls ON true
      WHERE s.org_id = ${org} AND s.archived_at IS NULL
      ORDER BY lower(coalesce(s.client_name, '')), lower(s.name)`));

    const histRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT site_id, id, status, score, at FROM (
        SELECT site_id, id, status, score, coalesce(finished_at, created_at) AS at,
               row_number() OVER (PARTITION BY site_id ORDER BY created_at DESC) AS rn
        FROM scans WHERE org_id = ${org} AND site_id IS NOT NULL AND status IN ('completed','failed','blocked')
          AND created_at > now() - interval '120 days'
      ) x WHERE rn <= 30 ORDER BY at`));

    const openRows = rows<{ site_id: string; severity: Severity; n: number }>(await tx.execute(sql`
      SELECT i.site_id, i.severity, count(*)::int AS n FROM issues i JOIN sites s ON s.id = i.site_id
      WHERE i.org_id = ${org} AND i.status = 'open' AND s.archived_at IS NULL GROUP BY 1, 2`));

    const fixRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.title, i.severity, i.confidence, i.category, i.recurrences, i.first_detected_at, i.last_seen_at,
             i.site_id, s.name AS site_name, f.impact, f.page_url, f.affected_count,
             (SELECT count(*)::int FROM findings f2 WHERE f2.issue_id = i.id) AS seen
      FROM issues i JOIN sites s ON s.id = i.site_id LEFT JOIN findings f ON f.id = i.latest_finding_id
      WHERE i.org_id = ${org} AND i.status = 'open' AND s.archived_at IS NULL
      ORDER BY ${SEV_ORDER} DESC, (i.confidence = 'confirmed') DESC, i.recurrences DESC,
               f.affected_count DESC NULLS LAST, f.rank ASC NULLS LAST, i.last_seen_at DESC
      LIMIT 6`));

    const changeRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.title, i.severity, i.status, i.recurrences, i.first_scan_id, i.first_detected_at, i.resolved_at,
             i.last_seen_at, i.site_id, s.name AS site_name
      FROM issues i JOIN sites s ON s.id = i.site_id
      WHERE i.org_id = ${org} AND (
        i.first_detected_at > now() - interval '30 days'
        OR (i.status = 'resolved' AND i.resolved_at > now() - interval '30 days')
        OR (i.status = 'open' AND i.recurrences > 0 AND i.last_seen_at > now() - interval '30 days'))
      ORDER BY greatest(i.first_detected_at, coalesce(i.resolved_at, i.first_detected_at), i.last_seen_at) DESC
      LIMIT 400`));
    const baselineRows = rows<{ site_id: string; id: string }>(await tx.execute(sql`
      SELECT DISTINCT ON (site_id) site_id, id FROM scans
      WHERE org_id = ${org} AND site_id IS NOT NULL AND status = 'completed' ORDER BY site_id, created_at`));

    const runRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT sc.id, sc.site_id, s.name AS site_name, sc.hostname, sc.status, sc.progress, sc.queued_at, sc.started_at
      FROM scans sc LEFT JOIN sites s ON s.id = sc.site_id
      WHERE sc.org_id = ${org} AND sc.status IN ('queued','running') ORDER BY sc.created_at LIMIT 20`));

    const scansThisMonth = await countScansThisMonth(tx, org);
    const siteCounts = rows<{ active: number; archived: number }>(await tx.execute(sql`
      SELECT count(*) FILTER (WHERE archived_at IS NULL)::int AS active, count(*) FILTER (WHERE archived_at IS NOT NULL)::int AS archived
      FROM sites WHERE org_id = ${org}`))[0];

    /* ---- assemble ---- */
    const running = new Set(runRows.map((r) => String(r.site_id)));
    const history = new Map<string, HistoryPoint[]>();
    for (const h of histRows) {
      const list = history.get(String(h.site_id)) ?? [];
      list.push({ scanId: String(h.id), at: isoReq(h.at), score: intOrNull(h.score), status: h.status as HistoryPoint['status'] });
      history.set(String(h.site_id), list);
    }
    const openBySite = new Map<string, SeverityCounts>();
    const open = emptyCounts();
    for (const o of openRows) {
      const c = openBySite.get(o.site_id) ?? emptyCounts();
      c[o.severity] += int(o.n); open[o.severity] += int(o.n);
      openBySite.set(o.site_id, c);
    }
    const sites: SiteHealth[] = siteRows.map((s) => ({
      id: String(s.id), name: String(s.name), hostname: String(s.hostname), url: String(s.url), clientName: (s.client_name as string | null) ?? null,
      schedule: s.schedule as SiteHealth['schedule'], lastScore: intOrNull(s.last_score), verified: s.verified_at != null,
      lastScan: s.last_id ? { id: String(s.last_id), status: String(s.last_status), at: isoReq(s.last_at) } : null,
      history: history.get(String(s.id)) ?? [],
      open: openBySite.get(String(s.id)) ?? emptyCounts(),
      running: running.has(String(s.id)),
    }));

    const fixFirst: FixFirstItem[] = fixRows.map((r) => ({
      id: String(r.id), title: String(r.title), severity: r.severity as Severity, confidence: r.confidence as FixFirstItem['confidence'],
      category: String(r.category), siteId: String(r.site_id), siteName: String(r.site_name), recurrences: int(r.recurrences), seen: int(r.seen),
      impact: (r.impact as string | null) ?? null, pageUrl: (r.page_url as string | null) ?? null, affectedCount: int(r.affected_count ?? 1),
      firstDetectedAt: isoReq(r.first_detected_at), lastSeenAt: isoReq(r.last_seen_at),
    }));

    // Recent changes. Issues recorded by a site's FIRST completed scan are its baseline, not "new": they collapse
    // into one entry per site so the first scan does not flood the list.
    const baseline = new Map(baselineRows.map((b) => [b.site_id, b.id]));
    const changes: ChangeItem[] = [];
    const baselineAgg = new Map<string, Extract<ChangeItem, { kind: 'baseline' }>>();
    const monthAgo = Date.now() - 30 * 864e5;
    for (const r of changeRows) {
      const siteId = String(r.site_id), siteName = String(r.site_name);
      const base = { siteId, siteName, issueId: String(r.id), title: String(r.title), severity: r.severity as Severity };
      const first = iso(r.first_detected_at);
      if (first && Date.parse(first) > monthAgo) {
        if (r.first_scan_id && baseline.get(siteId) === r.first_scan_id) {
          const key = `${siteId}:${r.first_scan_id}`;
          const agg = baselineAgg.get(key) ?? { kind: 'baseline', at: first, siteId, siteName, scanId: String(r.first_scan_id), count: 0 };
          agg.count++; if (first < agg.at) agg.at = first;
          baselineAgg.set(key, agg);
        } else changes.push({ kind: 'new', at: first, ...base });
      }
      const resolved = iso(r.resolved_at);
      if (r.status === 'resolved' && resolved && Date.parse(resolved) > monthAgo) changes.push({ kind: 'resolved', at: resolved, ...base });
      if (r.status === 'open' && int(r.recurrences) > 0) changes.push({ kind: 'returned', at: isoReq(r.last_seen_at), ...base });
    }
    changes.push(...baselineAgg.values());
    changes.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

    const runningScans: RunningScan[] = runRows.map((r) => ({
      id: String(r.id), siteId: (r.site_id as string | null) ?? null, siteName: (r.site_name as string | null) ?? null, hostname: String(r.hostname),
      status: r.status as RunningScan['status'], progress: (r.progress as Partial<ScanProgress>) ?? {}, queuedAt: isoReq(r.queued_at), startedAt: iso(r.started_at),
    }));

    const p = PLANS[plan];
    return {
      sites, open, fixFirst, changes: changes.slice(0, 8), running: runningScans,
      usage: { plan, planName: p.name, scansThisMonth, scansPerMonth: p.scansPerMonth, activeSites: int(siteCounts?.active), maxSites: p.maxSites, archivedSites: int(siteCounts?.archived) },
    };
  });
}
