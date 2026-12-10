import 'server-only';
/**
 * Report loaders. Tenant data is read ONLY through the tenant helpers (RLS enforced):
 *   - share links:  resolveShareToken(token) -> withScanScope(org) (anonymous scope for free scans)
 *   - dashboard:    withOrg(orgId, userId)   (callers check the session with requireOrg first)
 * Unknown, expired and revoked tokens all return null: callers answer 404 without saying which.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { schema, type Tx } from '@/db/client';
import type { OrgBranding } from '@/db/schema';
import { resolveShareToken, withOrg, withScanScope } from '@/db/tenant';
import type { Evidence, Viewport } from '@/engine/types';
import type { PlanId } from '@/lib/plans';
import { capabilitiesFor, resolveBrand } from './brand';
import type { ArtifactInfo, ReportAccess, ReportCheck, ReportData, ReportFinding, ReportOrg, ReportPage, ReportScan } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

async function loadScan(tx: Tx, scanId: string, orgId: string | null): Promise<ReportScan | null> {
  const s = schema.scans;
  const [row] = await tx.select({
    id: s.id, status: s.status, origin: s.origin, kind: s.kind, targetUrl: s.targetUrl, hostname: s.hostname, score: s.score,
    breakdown: s.scoreBreakdown, stats: s.stats, progress: s.progress, limits: s.limits, error: s.error, engineVersion: s.engineVersion,
    queuedAt: s.queuedAt, startedAt: s.startedAt, finishedAt: s.finishedAt, shareExpiresAt: s.shareExpiresAt,
  }).from(s).where(and(eq(s.id, scanId), orgId ? eq(s.orgId, orgId) : isNull(s.orgId))).limit(1);
  if (!row) return null;
  return {
    id: row.id, status: row.status, origin: row.origin, kind: row.kind, targetUrl: row.targetUrl, hostname: row.hostname,
    score: row.score, breakdown: row.breakdown ?? null, stats: row.stats ?? {}, progress: row.progress ?? {}, limits: row.limits ?? {},
    error: row.error, engineVersion: row.engineVersion, queuedAt: row.queuedAt.toISOString(), startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt), shareExpiresAt: iso(row.shareExpiresAt),
  };
}

async function loadOrg(tx: Tx, orgId: string): Promise<{ org: ReportOrg; branding: OrgBranding } | null> {
  const o = schema.organizations;
  const [row] = await tx.select({ id: o.id, name: o.name, plan: o.plan, isDemo: o.isDemo, branding: o.branding }).from(o).where(eq(o.id, orgId)).limit(1);
  if (!row) return null;
  return { org: { id: row.id, name: row.name, plan: row.plan as PlanId, isDemo: row.isDemo }, branding: row.branding ?? {} };
}

async function loadResults(tx: Tx, scanId: string): Promise<Pick<ReportData, 'pages' | 'checks' | 'findings' | 'artifacts'>> {
  const [artifactRows, pageRows, checkRows, findingRows] = await Promise.all([
    tx.select({ id: schema.artifacts.id, kind: schema.artifacts.kind, width: schema.artifacts.width, height: schema.artifacts.height })
      .from(schema.artifacts).where(eq(schema.artifacts.scanId, scanId)),
    tx.select().from(schema.scanPages).where(eq(schema.scanPages.scanId, scanId)).orderBy(asc(schema.scanPages.depth), asc(schema.scanPages.createdAt)),
    tx.select().from(schema.checks).where(eq(schema.checks.scanId, scanId)),
    tx.select().from(schema.findings).where(eq(schema.findings.scanId, scanId)).orderBy(asc(schema.findings.rank)),
  ]);
  const artifacts: Record<string, ArtifactInfo> = {};
  for (const a of artifactRows) artifacts[a.id] = { id: a.id, kind: a.kind, width: a.width, height: a.height };

  const pages: ReportPage[] = pageRows.map((p) => {
    const screenshots: ReportPage['screenshots'] = {};
    const timings: ReportPage['timings'] = {};
    for (const vp of ['desktop', 'mobile'] as Viewport[]) {
      const id = p.screenshots?.[vp];
      if (id && artifacts[id]) screenshots[vp] = artifacts[id];
      const m = (p.metrics as Record<string, Record<string, unknown> | undefined>)[vp];
      if (m) timings[vp] = { lcpMs: num(m.lcpMs), loadMs: num(m.loadMs), ttfbMs: num(m.ttfbMs) };
    }
    return {
      id: p.id, url: p.url, finalUrl: p.finalUrl, statusCode: p.statusCode, title: p.title, depth: p.depth, pageType: p.pageType,
      error: p.error, screenshots, timings,
    };
  });

  const checks: ReportCheck[] = checkRows.map((c) => ({ key: c.checkKey, category: c.category, status: c.status, title: c.title, summary: c.summary, weight: c.weight }));

  const findings: ReportFinding[] = findingRows.map((f, i) => ({
    id: f.id, position: i + 1, checkKey: f.checkKey, category: f.category, severity: f.severity, confidence: f.confidence, title: f.title,
    explanation: f.explanation, impact: f.impact, recommendation: f.recommendation, difficulty: f.difficulty, pageUrl: f.pageUrl,
    viewport: f.viewport === 'desktop' || f.viewport === 'mobile' || f.viewport === 'both' ? f.viewport : null,
    // Screenshot evidence must point at an artifact of THIS scan (the persist step guarantees it; re-checked here).
    evidence: (Array.isArray(f.evidence) ? f.evidence : []).filter((e: Evidence) => e && typeof e === 'object' && (e.kind !== 'screenshot' || !!artifacts[e.artifactId])),
    reproSteps: Array.isArray(f.reproSteps) ? f.reproSteps.filter((s): s is string => typeof s === 'string') : [],
    affectedCount: f.affectedCount, issueId: f.issueId,
  }));
  return { pages, checks, findings, artifacts };
}

async function assemble(tx: Tx, scanId: string, orgId: string | null): Promise<ReportData | null> {
  const scan = await loadScan(tx, scanId, orgId);
  if (!scan) return null;
  const o = orgId ? await loadOrg(tx, orgId) : null;
  const org = o?.org ?? null;
  const results = scan.status === 'completed' ? await loadResults(tx, scanId) : { pages: [], checks: [], findings: [], artifacts: {} };
  return { scan, org, brand: resolveBrand(org, o?.branding ?? null), capabilities: capabilitiesFor(org), ...results };
}

/** Public report behind a share token (free scans, and org scans with a share link). */
export async function loadReportByToken(token: string): Promise<{ data: ReportData; access: ReportAccess } | null> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) return null;
  const resolved = await resolveShareToken(token);
  if (!resolved) return null;
  const data = await withScanScope(resolved.orgId, (tx) => assemble(tx, resolved.scanId, resolved.orgId));
  if (!data) return null;
  return { data, access: { token } };
}

/** Dashboard report for a member of the scan's organisation (call requireOrg('viewer') first). */
export async function loadReportForOrg(input: { orgId: string; userId: string; scanId: string }): Promise<ReportData | null> {
  if (!UUID.test(input.scanId)) return null;
  return withOrg(input.orgId, input.userId, (tx) => assemble(tx, input.scanId, input.orgId));
}
