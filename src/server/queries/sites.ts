import 'server-only';
/**
 * Read models for /app/sites and /app/sites/[id]: list with health and trend, and one site's history, score
 * explanation (from the stored score_breakdown), crawled pages with their issues (the site map), open issues
 * and scans. Unknown ids and ids of another organization both return null (callers answer 404).
 */
import { sql } from 'drizzle-orm';
import type { ScanProgress, ScanStats, ScoreBreakdown, Severity } from '@/engine/types';
import { emptyCounts, inOrg, int, intOrNull, iso, isoReq, isUuid, rows, type Ctx, type SeverityCounts } from './common';
import type { HistoryPoint } from './overview';

export interface SiteListItem {
  id: string; name: string; url: string; hostname: string; clientName: string | null;
  schedule: 'manual' | 'weekly' | 'daily'; nextScanAt: string | null; verifiedAt: string | null; archivedAt: string | null;
  lastScore: number | null; createdAt: string;
  lastScan: { id: string; status: string; at: string; origin: string } | null;
  trend: Array<number | null>;
  open: SeverityCounts;
  runningScanId: string | null;
}

export async function listSites(ctx: Ctx, opts: { archived?: boolean } = {}): Promise<SiteListItem[]> {
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const siteRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT s.id, s.name, s.url, s.hostname, s.client_name, s.schedule, s.next_scan_at, s.verified_at, s.archived_at, s.last_score, s.created_at,
             ls.id AS last_id, ls.status AS last_status, ls.origin AS last_origin, coalesce(ls.finished_at, ls.created_at) AS last_at,
             rs.id AS running_id
      FROM sites s
      LEFT JOIN LATERAL (SELECT id, status, origin, finished_at, created_at FROM scans WHERE site_id = s.id ORDER BY created_at DESC LIMIT 1) ls ON true
      LEFT JOIN LATERAL (SELECT id FROM scans WHERE site_id = s.id AND status IN ('queued','running') LIMIT 1) rs ON true
      WHERE s.org_id = ${org} AND ${opts.archived ? sql`s.archived_at IS NOT NULL` : sql`s.archived_at IS NULL`}
      ORDER BY lower(coalesce(s.client_name, '')), lower(s.name)`));
    const trendRows = rows<{ site_id: string; score: number | null; status: string }>(await tx.execute(sql`
      SELECT site_id, score, status FROM (
        SELECT site_id, score, status, created_at, row_number() OVER (PARTITION BY site_id ORDER BY created_at DESC) AS rn
        FROM scans WHERE org_id = ${org} AND site_id IS NOT NULL AND status IN ('completed','failed','blocked')
      ) x WHERE rn <= 12 ORDER BY created_at`));
    const openRows = rows<{ site_id: string; severity: Severity; n: number }>(await tx.execute(sql`
      SELECT site_id, severity, count(*)::int AS n FROM issues WHERE org_id = ${org} AND status = 'open' GROUP BY 1, 2`));
    const trend = new Map<string, Array<number | null>>();
    for (const t of trendRows) { const l = trend.get(t.site_id) ?? []; l.push(intOrNull(t.score)); trend.set(t.site_id, l); }
    const open = new Map<string, SeverityCounts>();
    for (const o of openRows) { const c = open.get(o.site_id) ?? emptyCounts(); c[o.severity] += int(o.n); open.set(o.site_id, c); }
    return siteRows.map((s) => ({
      id: String(s.id), name: String(s.name), url: String(s.url), hostname: String(s.hostname), clientName: (s.client_name as string | null) ?? null,
      schedule: s.schedule as SiteListItem['schedule'], nextScanAt: iso(s.next_scan_at), verifiedAt: iso(s.verified_at), archivedAt: iso(s.archived_at),
      lastScore: intOrNull(s.last_score), createdAt: isoReq(s.created_at),
      lastScan: s.last_id ? { id: String(s.last_id), status: String(s.last_status), at: isoReq(s.last_at), origin: String(s.last_origin) } : null,
      trend: trend.get(String(s.id)) ?? [], open: open.get(String(s.id)) ?? emptyCounts(),
      runningScanId: (s.running_id as string | null) ?? null,
    }));
  });
}

export interface SiteRecord {
  id: string; name: string; url: string; hostname: string; clientName: string | null;
  schedule: 'manual' | 'weekly' | 'daily'; nextScanAt: string | null;
  verifiedAt: string | null; verificationMethod: string | null; verificationToken: string;
  archivedAt: string | null; lastScore: number | null; createdAt: string;
}
export interface SitePage {
  id: string; url: string; finalUrl: string | null; statusCode: number | null; title: string | null; depth: number;
  pageType: string | null; error: string | null; issues: SeverityCounts;
}
export interface SiteIssueRow {
  id: string; title: string; severity: Severity; confidence: 'confirmed' | 'suspected'; category: string; status: 'open' | 'resolved' | 'ignored';
  recurrences: number; firstDetectedAt: string; lastSeenAt: string; pageUrl: string | null; impact: string | null;
}
export interface SiteScanRow {
  id: string; status: string; origin: string; score: number | null; createdAt: string; finishedAt: string | null;
  findings: number | null; pagesVisited: number | null; progress: Partial<ScanProgress>; shared: boolean; error: string | null;
}
export interface SiteDetail {
  site: SiteRecord;
  history: HistoryPoint[];
  latest: { id: string; score: number | null; breakdown: ScoreBreakdown | null; stats: Partial<ScanStats>; finishedAt: string | null; shareToken: string | null; shareExpiresAt: string | null } | null;
  /** Previous completed scan's score (for "since last scan"). */
  previousScore: number | null;
  pages: SitePage[];
  issues: SiteIssueRow[];
  openCounts: SeverityCounts;
  scans: SiteScanRow[];
  changes: { newSinceLast: number; resolvedSinceLast: number } | null;
}

const normPath = (u: string) => { try { const x = new URL(u); return `${x.host}${x.pathname.replace(/\/+$/, '') || '/'}`; } catch { return u; } };

export async function getSiteDetail(ctx: Ctx, siteId: string): Promise<SiteDetail | null> {
  if (!isUuid(siteId)) return null;
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const s = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT id, name, url, hostname, client_name, schedule, next_scan_at, verified_at, verification_method, verification_token,
             archived_at, last_score, created_at FROM sites WHERE id = ${siteId} AND org_id = ${org} LIMIT 1`))[0];
    if (!s) return null;
    const site: SiteRecord = {
      id: String(s.id), name: String(s.name), url: String(s.url), hostname: String(s.hostname), clientName: (s.client_name as string | null) ?? null,
      schedule: s.schedule as SiteRecord['schedule'], nextScanAt: iso(s.next_scan_at), verifiedAt: iso(s.verified_at),
      verificationMethod: (s.verification_method as string | null) ?? null, verificationToken: String(s.verification_token),
      archivedAt: iso(s.archived_at), lastScore: intOrNull(s.last_score), createdAt: isoReq(s.created_at),
    };

    const scanRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT id, status, origin, score, created_at, finished_at, stats, progress, share_token, share_expires_at, error, score_breakdown
      FROM scans WHERE site_id = ${siteId} AND org_id = ${org} ORDER BY created_at DESC LIMIT 120`));
    const history: HistoryPoint[] = scanRows
      .filter((r) => ['completed', 'failed', 'blocked'].includes(String(r.status)))
      .map((r) => ({ scanId: String(r.id), at: isoReq(r.finished_at ?? r.created_at), score: intOrNull(r.score), status: r.status as HistoryPoint['status'] }))
      .reverse();
    const completed = scanRows.filter((r) => r.status === 'completed');
    const l = completed[0];
    const now = Date.now();
    const latest = l ? {
      id: String(l.id), score: intOrNull(l.score), breakdown: (l.score_breakdown as ScoreBreakdown | null) ?? null, stats: (l.stats as Partial<ScanStats>) ?? {},
      finishedAt: iso(l.finished_at),
      shareToken: l.share_token && (!l.share_expires_at || Date.parse(isoReq(l.share_expires_at)) > now) ? String(l.share_token) : null,
      shareExpiresAt: iso(l.share_expires_at),
    } : null;
    const previousScore = completed[1] ? intOrNull(completed[1].score) : null;

    let pages: SitePage[] = [];
    let changes: SiteDetail['changes'] = null;
    if (latest) {
      const pageRows = rows<Record<string, unknown>>(await tx.execute(sql`
        SELECT id, url, final_url, status_code, title, depth, page_type, error FROM scan_pages
        WHERE scan_id = ${latest.id} AND org_id = ${org} ORDER BY depth, url`));
      const findingRows = rows<{ page_url: string | null; severity: Severity }>(await tx.execute(sql`
        SELECT page_url, severity FROM findings WHERE scan_id = ${latest.id} AND org_id = ${org}`));
      const byPage = new Map<string, SeverityCounts>();
      for (const f of findingRows) {
        if (!f.page_url) continue;
        const k = normPath(f.page_url);
        const c = byPage.get(k) ?? emptyCounts(); c[f.severity]++; byPage.set(k, c);
      }
      pages = pageRows.map((p) => ({
        id: String(p.id), url: String(p.url), finalUrl: (p.final_url as string | null) ?? null, statusCode: intOrNull(p.status_code),
        title: (p.title as string | null) ?? null, depth: int(p.depth), pageType: (p.page_type as string | null) ?? null, error: (p.error as string | null) ?? null,
        issues: byPage.get(normPath(String(p.url))) ?? (p.final_url ? byPage.get(normPath(String(p.final_url))) : undefined) ?? emptyCounts(),
      }));
      if (completed[1]) {
        const prevFinished = completed[1].finished_at ?? completed[1].created_at;
        const c = rows<{ n_new: number; n_res: number }>(await tx.execute(sql`
          SELECT count(*) FILTER (WHERE first_scan_id = ${latest.id})::int AS n_new,
                 count(*) FILTER (WHERE status = 'resolved' AND resolved_at > ${isoReq(prevFinished)}::timestamptz)::int AS n_res
          FROM issues WHERE site_id = ${siteId} AND org_id = ${org}`))[0];
        changes = { newSinceLast: int(c?.n_new), resolvedSinceLast: int(c?.n_res) };
      }
    }

    const issueRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.title, i.severity, i.confidence, i.category, i.status, i.recurrences, i.first_detected_at, i.last_seen_at, f.page_url, f.impact
      FROM issues i LEFT JOIN findings f ON f.id = i.latest_finding_id
      WHERE i.site_id = ${siteId} AND i.org_id = ${org} AND i.status = 'open'
      ORDER BY CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
               (i.confidence = 'confirmed') DESC, i.recurrences DESC, f.rank ASC NULLS LAST, i.last_seen_at DESC
      LIMIT 200`));
    const issues: SiteIssueRow[] = issueRows.map((r) => ({
      id: String(r.id), title: String(r.title), severity: r.severity as Severity, confidence: r.confidence as SiteIssueRow['confidence'], category: String(r.category),
      status: r.status as SiteIssueRow['status'], recurrences: int(r.recurrences), firstDetectedAt: isoReq(r.first_detected_at), lastSeenAt: isoReq(r.last_seen_at),
      pageUrl: (r.page_url as string | null) ?? null, impact: (r.impact as string | null) ?? null,
    }));
    const openCounts = emptyCounts();
    for (const i of issues) openCounts[i.severity]++;

    const scans: SiteScanRow[] = scanRows.slice(0, 30).map((r) => {
      const stats = (r.stats as Partial<ScanStats>) ?? {};
      return {
        id: String(r.id), status: String(r.status), origin: String(r.origin), score: intOrNull(r.score), createdAt: isoReq(r.created_at), finishedAt: iso(r.finished_at),
        findings: typeof stats.findings === 'number' ? stats.findings : null, pagesVisited: typeof stats.pagesVisited === 'number' ? stats.pagesVisited : null,
        progress: (r.progress as Partial<ScanProgress>) ?? {}, shared: !!r.share_token && (!r.share_expires_at || Date.parse(isoReq(r.share_expires_at)) > now),
        error: (r.error as string | null) ?? null,
      };
    });
    return { site, history, latest, previousScore, pages, issues, openCounts, scans, changes };
  });
}

/** Light lookup for headers and actions (name + archived state), scoped to the org. */
export async function getSiteName(ctx: Ctx, siteId: string): Promise<{ id: string; name: string; hostname: string; archived: boolean } | null> {
  if (!isUuid(siteId)) return null;
  return inOrg(ctx, async (tx) => {
    const r = rows<Record<string, unknown>>(await tx.execute(sql`SELECT id, name, hostname, archived_at FROM sites WHERE id = ${siteId} AND org_id = ${ctx.orgId} LIMIT 1`))[0];
    return r ? { id: String(r.id), name: String(r.name), hostname: String(r.hostname), archived: r.archived_at != null } : null;
  });
}

/** Onboarding: how far the organization got (sites, and whether the chosen site has been scanned). */
export async function getOnboardingState(ctx: Ctx, siteId?: string | null): Promise<{ siteCount: number; site: { id: string; name: string; url: string; hostname: string; scans: number } | null }> {
  return inOrg(ctx, async (tx) => {
    const n = rows<{ n: number }>(await tx.execute(sql`SELECT count(*)::int AS n FROM sites WHERE org_id = ${ctx.orgId} AND archived_at IS NULL`))[0];
    const pick = siteId && isUuid(siteId) ? sql`AND s.id = ${siteId}` : sql``;
    const s = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT s.id, s.name, s.url, s.hostname, (SELECT count(*)::int FROM scans sc WHERE sc.site_id = s.id) AS scans
      FROM sites s WHERE s.org_id = ${ctx.orgId} AND s.archived_at IS NULL ${pick} ORDER BY s.created_at LIMIT 1`))[0];
    return { siteCount: int(n?.n), site: s ? { id: String(s.id), name: String(s.name), url: String(s.url), hostname: String(s.hostname), scans: int(s.scans) } : null };
  });
}
