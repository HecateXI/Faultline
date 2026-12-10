import 'server-only';
/**
 * Read models for the issue workspace (/app/issues, /app/issues/[id]).
 * An issue is the long-lived record of one problem on one site (matched across scans by fingerprint); each scan
 * that observed it stored a finding with the evidence of that visit. The detail view shows the latest finding's
 * evidence and a presence timeline over the site's completed scans since the issue was first detected.
 */
import { sql } from 'drizzle-orm';
import type { Category, Difficulty, Evidence, Severity, Viewport } from '@/engine/types';
import type { ArtifactInfo, ReportPage } from '@/server/report/types';
import { inOrg, int, intOrNull, iso, isoReq, isUuid, rows, type Ctx } from './common';

export type IssueStatus = 'open' | 'resolved' | 'ignored';
export interface IssueFilters { status?: IssueStatus | 'all'; severity?: Severity; siteId?: string; category?: Category; q?: string; confidence?: 'confirmed' | 'suspected'; /** Exact page address of the latest observation (trailing slash ignored). */ page?: string }

export interface IssueListItem {
  id: string; title: string; severity: Severity; confidence: 'confirmed' | 'suspected'; category: string; status: IssueStatus;
  siteId: string; siteName: string; hostname: string; recurrences: number; seen: number;
  firstDetectedAt: string; lastSeenAt: string; resolvedAt: string | null; ignoredReason: string | null;
  pageUrl: string | null; impact: string | null; recommendation: string | null; difficulty: Difficulty | null; affectedCount: number;
  viewport: string | null;
}

const SEV = sql`CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`;
const SEVERITY_VALUES = ['critical', 'high', 'medium', 'low'];
const CATEGORY_VALUES = ['availability', 'navigation', 'journeys', 'mobile', 'performance', 'consistency', 'accessibility', 'errors'];

export async function listIssues(ctx: Ctx, filters: IssueFilters = {}, limit = 300): Promise<{ items: IssueListItem[]; counts: Record<IssueStatus, number>; truncated: boolean }> {
  const org = ctx.orgId;
  const status = filters.status ?? 'open';
  const conds = [sql`i.org_id = ${org}`];
  if (status !== 'all') conds.push(sql`i.status = ${status}`);
  if (filters.severity && SEVERITY_VALUES.includes(filters.severity)) conds.push(sql`i.severity = ${filters.severity}`);
  if (filters.siteId && isUuid(filters.siteId)) conds.push(sql`i.site_id = ${filters.siteId}`);
  if (filters.category && CATEGORY_VALUES.includes(filters.category)) conds.push(sql`i.category = ${filters.category}`);
  if (filters.confidence === 'confirmed' || filters.confidence === 'suspected') conds.push(sql`i.confidence = ${filters.confidence}`);
  const page = filters.page?.trim().slice(0, 2048);
  if (page) conds.push(sql`rtrim(f.page_url, '/') = rtrim(${page}, '/')`);
  const q = filters.q?.trim().slice(0, 100);
  if (q) conds.push(sql`(i.title ILIKE ${'%' + q.replace(/[\\%_]/g, (m) => '\\' + m) + '%'} OR f.page_url ILIKE ${'%' + q.replace(/[\\%_]/g, (m) => '\\' + m) + '%'})`);
  const where = sql.join(conds, sql` AND `);

  return inOrg(ctx, async (tx) => {
    const r = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.title, i.severity, i.confidence, i.category, i.status, i.site_id, s.name AS site_name, s.hostname,
             i.recurrences, i.first_detected_at, i.last_seen_at, i.resolved_at, i.ignored_reason,
             f.page_url, f.impact, f.recommendation, f.difficulty, f.affected_count, f.viewport,
             (SELECT count(*)::int FROM findings f2 WHERE f2.issue_id = i.id) AS seen
      FROM issues i JOIN sites s ON s.id = i.site_id LEFT JOIN findings f ON f.id = i.latest_finding_id
      WHERE ${where}
      ORDER BY (i.status = 'open') DESC, ${SEV} DESC, (i.confidence = 'confirmed') DESC, i.recurrences DESC,
               f.affected_count DESC NULLS LAST, i.last_seen_at DESC
      LIMIT ${limit + 1}`));
    const countRows = rows<{ status: IssueStatus; n: number }>(await tx.execute(sql`
      SELECT status, count(*)::int AS n FROM issues WHERE org_id = ${org}
        ${filters.siteId && isUuid(filters.siteId) ? sql`AND site_id = ${filters.siteId}` : sql``}
      GROUP BY 1`));
    const counts: Record<IssueStatus, number> = { open: 0, resolved: 0, ignored: 0 };
    for (const c of countRows) counts[c.status] = int(c.n);
    const items: IssueListItem[] = r.slice(0, limit).map((x) => ({
      id: String(x.id), title: String(x.title), severity: x.severity as Severity, confidence: x.confidence as IssueListItem['confidence'], category: String(x.category),
      status: x.status as IssueStatus, siteId: String(x.site_id), siteName: String(x.site_name), hostname: String(x.hostname),
      recurrences: int(x.recurrences), seen: int(x.seen), firstDetectedAt: isoReq(x.first_detected_at), lastSeenAt: isoReq(x.last_seen_at),
      resolvedAt: iso(x.resolved_at), ignoredReason: (x.ignored_reason as string | null) ?? null,
      pageUrl: (x.page_url as string | null) ?? null, impact: (x.impact as string | null) ?? null, recommendation: (x.recommendation as string | null) ?? null,
      difficulty: (x.difficulty as Difficulty | null) ?? null, affectedCount: int(x.affected_count ?? 1), viewport: (x.viewport as string | null) ?? null,
    }));
    return { items, counts, truncated: r.length > limit };
  });
}

export interface IssueFinding {
  id: string; scanId: string; title: string; explanation: string; impact: string; recommendation: string; difficulty: Difficulty;
  pageUrl: string | null; viewport: Viewport | 'both' | null; evidence: Evidence[]; reproSteps: string[]; affectedCount: number;
  severity: Severity; confidence: 'confirmed' | 'suspected';
}
export interface PresencePoint { scanId: string; at: string; seen: boolean; origin: string }
export interface IssueEvent { at: string; kind: 'detected' | 'resolved_by_scan' | 'manual'; action?: string; who?: string | null; reason?: string | null }
export interface IssueDetail {
  issue: {
    id: string; title: string; severity: Severity; confidence: 'confirmed' | 'suspected'; category: string; checkKey: string; status: IssueStatus;
    recurrences: number; firstDetectedAt: string; lastSeenAt: string; resolvedAt: string | null; ignoredReason: string | null; firstScanId: string | null;
  };
  site: { id: string; name: string; hostname: string; url: string; archived: boolean };
  finding: IssueFinding | null;
  presence: PresencePoint[];
  events: IssueEvent[];
  pages: ReportPage[];
  artifacts: Record<string, ArtifactInfo>;
  /** A scan of the site is queued or running right now. */
  runningScanId: string | null;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export async function getIssueDetail(ctx: Ctx, issueId: string): Promise<IssueDetail | null> {
  if (!isUuid(issueId)) return null;
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const i = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.*, s.name AS site_name, s.hostname, s.url AS site_url, s.archived_at AS site_archived
      FROM issues i JOIN sites s ON s.id = i.site_id WHERE i.id = ${issueId} AND i.org_id = ${org} LIMIT 1`))[0];
    if (!i) return null;
    const siteId = String(i.site_id);

    const fr = i.latest_finding_id ? rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT * FROM findings WHERE id = ${String(i.latest_finding_id)} AND org_id = ${org} LIMIT 1`))[0] : undefined;

    let pages: ReportPage[] = [];
    const artifacts: Record<string, ArtifactInfo> = {};
    let finding: IssueFinding | null = null;
    if (fr) {
      const scanId = String(fr.scan_id);
      const artRows = rows<Record<string, unknown>>(await tx.execute(sql`SELECT id, kind, width, height FROM artifacts WHERE scan_id = ${scanId} AND org_id = ${org}`));
      for (const a of artRows) artifacts[String(a.id)] = { id: String(a.id), kind: String(a.kind), width: intOrNull(a.width), height: intOrNull(a.height) };
      const pageRows = rows<Record<string, unknown>>(await tx.execute(sql`SELECT * FROM scan_pages WHERE scan_id = ${scanId} AND org_id = ${org} ORDER BY depth, created_at`));
      pages = pageRows.map((p) => {
        const shots = (p.screenshots as Partial<Record<Viewport, string>>) ?? {};
        const metrics = (p.metrics as Record<string, Record<string, unknown> | undefined>) ?? {};
        const screenshots: ReportPage['screenshots'] = {};
        const timings: ReportPage['timings'] = {};
        for (const vp of ['desktop', 'mobile'] as Viewport[]) {
          const id = shots[vp];
          if (id && artifacts[id]) screenshots[vp] = artifacts[id];
          const m = metrics[vp];
          if (m) timings[vp] = { lcpMs: num(m.lcpMs), loadMs: num(m.loadMs), ttfbMs: num(m.ttfbMs) };
        }
        return {
          id: String(p.id), url: String(p.url), finalUrl: (p.final_url as string | null) ?? null, statusCode: intOrNull(p.status_code), title: (p.title as string | null) ?? null,
          depth: int(p.depth), pageType: (p.page_type as string | null) ?? null, error: (p.error as string | null) ?? null, screenshots, timings,
        };
      });
      const evidence = (Array.isArray(fr.evidence) ? (fr.evidence as Evidence[]) : [])
        .filter((e) => e && typeof e === 'object' && (e.kind !== 'screenshot' || !!artifacts[e.artifactId]));
      const vp = fr.viewport;
      finding = {
        id: String(fr.id), scanId, title: String(fr.title), explanation: String(fr.explanation), impact: String(fr.impact), recommendation: String(fr.recommendation),
        difficulty: fr.difficulty as Difficulty, pageUrl: (fr.page_url as string | null) ?? null,
        viewport: vp === 'desktop' || vp === 'mobile' || vp === 'both' ? vp : null, evidence,
        reproSteps: Array.isArray(fr.repro_steps) ? (fr.repro_steps as unknown[]).filter((s): s is string => typeof s === 'string') : [],
        affectedCount: int(fr.affected_count ?? 1), severity: fr.severity as Severity, confidence: fr.confidence as IssueFinding['confidence'],
      };
    }

    // Presence: every completed scan of the site since the scan that first detected the issue.
    const presRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT sc.id, coalesce(sc.finished_at, sc.created_at) AS at, sc.origin,
             EXISTS (SELECT 1 FROM findings f WHERE f.scan_id = sc.id AND f.issue_id = ${issueId}) AS seen
      FROM scans sc
      WHERE sc.site_id = ${siteId} AND sc.org_id = ${org} AND sc.status = 'completed'
        AND sc.created_at >= coalesce((SELECT created_at FROM scans WHERE id = ${i.first_scan_id ? String(i.first_scan_id) : null}::uuid), ${isoReq(i.first_detected_at)}::timestamptz - interval '1 minute')
      ORDER BY sc.created_at LIMIT 60`));
    const presence: PresencePoint[] = presRows.map((p) => ({ scanId: String(p.id), at: isoReq(p.at), seen: p.seen === true || p.seen === 't', origin: String(p.origin) }));

    const auditRows = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT a.action, a.created_at, a.meta, u.name AS who FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.org_id = ${org} AND a.target_type = 'issue' AND a.target_id = ${issueId} ORDER BY a.created_at`));
    const events: IssueEvent[] = [{ at: isoReq(i.first_detected_at), kind: 'detected' }];
    for (const a of auditRows) {
      const meta = (a.meta as Record<string, unknown>) ?? {};
      events.push({ at: isoReq(a.created_at), kind: 'manual', action: String(a.action), who: (a.who as string | null) ?? null, reason: typeof meta.reason === 'string' ? meta.reason : null });
    }
    // A resolution with no manual audit entry at that moment was made by a scan that no longer saw the problem.
    const resolvedAt = iso(i.resolved_at);
    if (i.status === 'resolved' && resolvedAt && !auditRows.some((a) => a.action === 'issue.resolved' && Math.abs(Date.parse(isoReq(a.created_at)) - Date.parse(resolvedAt)) < 5000)) {
      events.push({ at: resolvedAt, kind: 'resolved_by_scan' });
    }
    events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));

    const running = rows<{ id: string }>(await tx.execute(sql`SELECT id FROM scans WHERE site_id = ${siteId} AND org_id = ${org} AND status IN ('queued','running') LIMIT 1`))[0];

    return {
      issue: {
        id: String(i.id), title: String(i.title), severity: i.severity as Severity, confidence: i.confidence as 'confirmed' | 'suspected', category: String(i.category),
        checkKey: String(i.check_key), status: i.status as IssueStatus, recurrences: int(i.recurrences), firstDetectedAt: isoReq(i.first_detected_at),
        lastSeenAt: isoReq(i.last_seen_at), resolvedAt, ignoredReason: (i.ignored_reason as string | null) ?? null, firstScanId: (i.first_scan_id as string | null) ?? null,
      },
      site: { id: siteId, name: String(i.site_name), hostname: String(i.hostname), url: String(i.site_url), archived: i.site_archived != null },
      finding, presence, events, pages, artifacts, runningScanId: running?.id ?? null,
    };
  });
}
