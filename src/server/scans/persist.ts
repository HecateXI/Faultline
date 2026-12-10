/**
 * Persist a finished scan in ONE transaction: pages, checks, findings, the scan row, and (for site scans)
 * reconciliation of the long-lived issues of that site by (site_id, fingerprint).
 *
 * Reconciliation rules:
 *   - fingerprint never seen for this site         -> insert issue 'open'
 *   - existing 'open' issue seen again             -> update last_seen / latest_finding
 *   - existing 'resolved' issue seen again         -> reopen, recurrences += 1
 *   - existing 'ignored' issue seen again          -> stays ignored, last_seen updated
 *   - 'open' issue NOT seen in this scan           -> 'resolved' ONLY when its check was actually evaluated in
 *       this scan (check status passed/failed/suspected) AND the page it concerned was visited successfully
 *       AND the addresses it was about were re-tested (see addressRecheck). If the check is untested /
 *       not_applicable / absent, the page was not crawled this time, a broken link is still on the page but was
 *       not requested again (limits, inconclusive), or the scan was blocked, the issue stays open: missing data
 *       is not a pass.
 */
import { and, eq, inArray } from 'drizzle-orm';
import { schema, type Db, type Tx } from '@/db/client';
import type { Scan } from '@/db/schema';
import type { AnalysisResult, CheckStatus, Evidence, SiteSnapshot, Viewport } from '@/engine/types';

export class ScanNotActiveError extends Error {
  constructor(scanId: string, detail: string) { super(`scan ${scanId} is not active: ${detail}`); this.name = 'ScanNotActiveError'; }
}

export interface PersistSummary {
  status: 'completed' | 'blocked';
  score: number | null;
  pages: number;
  checks: number;
  findings: number;
  issues: { created: number; reopened: number; stillOpen: number; resolved: number; ignoredSeen: number; leftOpenUntested: number };
}

const BLOCKED_MESSAGES: Record<NonNullable<SiteSnapshot['blocked']>['reason'], string> = {
  unreachable: 'We could not reach this website. It may be offline, or the address may be wrong.',
  robots_disallowed: 'This website asks automated visitors not to crawl it (robots.txt), so we did not scan it.',
  forbidden_target: 'This address cannot be scanned.',
  opted_out: 'The owner of this website has asked us not to scan it, so we did not.',
  bot_protection: 'This website blocks automated visitors, so we could not check it.',
};
export const blockedMessage = (reason: NonNullable<SiteSnapshot['blocked']>['reason']): string => BLOCKED_MESSAGES[reason] ?? 'This website could not be scanned.';

const EVALUATED: ReadonlySet<CheckStatus> = new Set<CheckStatus>(['passed', 'failed', 'suspected']);

/** Postgres text/jsonb cannot hold NUL; scanned content is untrusted, so strip it everywhere. */
function clean<T>(v: T): T {
  if (typeof v === 'string') return v.replace(/\u0000/g, '') as T;
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) if (val !== undefined) out[k] = clean(val);
    return out as T;
  }
  if (typeof v === 'number' && !Number.isFinite(v)) return null as T;
  return v;
}
const cut = (s: string | null | undefined, max: number): string | null => (s == null ? null : clean(s).slice(0, max));

/** Comparable form of a page URL: no fragment, no trailing slash (except the root). */
export function normalizePageUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : '/';
    return `${u.protocol}//${u.host.toLowerCase()}${path || '/'}${u.search}`;
  } catch { return raw.trim(); }
}

/**
 * For an issue that was not observed this time: were the specific addresses it was about (the URLs in its
 * last finding's HTTP evidence, e.g. a broken link's destination) really looked at again?
 * An address counts as re-tested when this scan requested it (a conclusive link check, or a page it visited or
 * tried to visit), or when no visited page links to it any more (the link was removed, which is a fix).
 * An address that is still linked but was NOT requested this time (link-check limit reached, or the check was
 * inconclusive: 429, bot protection, guard) means the problem may still be there: the issue stays open.
 */
export function addressRecheck(snapshot: SiteSnapshot): (evidence: Evidence[]) => boolean {
  const requested = new Set<string>();
  for (const lc of snapshot.linkChecks) {
    if (lc.inconclusive) continue;
    requested.add(normalizePageUrl(lc.url));
    if (lc.finalUrl) requested.add(normalizePageUrl(lc.finalUrl));
  }
  for (const p of snapshot.pages) {
    if (p.status === null && !p.navError) continue;
    requested.add(normalizePageUrl(p.url));
  }
  let linked: Set<string> | null = null;
  const stillLinked = (u: string): boolean => {
    if (!linked) {
      linked = new Set<string>();
      for (const p of snapshot.pages) {
        if (p.navError || p.status === null || p.status >= 400) continue;
        for (const l of p.links) if (l.kind === 'http' && l.href) linked.add(normalizePageUrl(l.href));
        for (const v of Object.values(p.views)) for (const c of v?.interactive ?? []) if (c.href && /^https?:/i.test(c.href)) linked.add(normalizePageUrl(c.href));
      }
    }
    return linked.has(u);
  };
  return (evidence) => {
    const urls = new Set<string>();
    for (const e of evidence) if (e && e.kind === 'http' && typeof e.url === 'string' && /^https?:/i.test(e.url)) urls.add(normalizePageUrl(e.url));
    for (const u of urls) if (!requested.has(u) && stillLinked(u)) return false;
    return true;
  };
}

async function insertChunked<R>(rows: R[], insert: (chunk: R[]) => Promise<unknown>, size = 200): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}

/**
 * @param db     privileged connection (the worker's ownerDb)
 * @param scan   the scan row as claimed by the worker (id, orgId, siteId are used)
 * @param opts.lockedBy  when given, the write only happens if the scan is still locked by this worker
 * @throws ScanNotActiveError when the scan is no longer queued/running (e.g. canceled, or recovered by another worker)
 */
export async function persistScanResult(
  db: Db,
  scan: Pick<Scan, 'id' | 'orgId' | 'siteId'>,
  snapshot: SiteSnapshot,
  analysis: AnalysisResult,
  opts: { lockedBy?: string } = {},
): Promise<PersistSummary> {
  return db.transaction(async (tx: Tx) => {
    const [current] = await tx.select({ id: schema.scans.id, status: schema.scans.status, lockedBy: schema.scans.lockedBy, orgId: schema.scans.orgId, siteId: schema.scans.siteId, origin: schema.scans.origin })
      .from(schema.scans).where(eq(schema.scans.id, scan.id)).for('update').limit(1);
    if (!current) throw new ScanNotActiveError(scan.id, 'row no longer exists');
    if (current.status !== 'running' && current.status !== 'queued') throw new ScanNotActiveError(scan.id, `status is ${current.status}`);
    if (opts.lockedBy !== undefined && current.lockedBy !== opts.lockedBy) throw new ScanNotActiveError(scan.id, 'locked by another worker');
    const orgId = current.orgId;
    const siteId = current.siteId;
    const now = new Date();

    // Idempotent: a retried job replaces whatever a previous attempt wrote.
    await tx.delete(schema.findings).where(eq(schema.findings.scanId, scan.id));
    await tx.delete(schema.checks).where(eq(schema.checks.scanId, scan.id));
    await tx.delete(schema.scanPages).where(eq(schema.scanPages.scanId, scan.id));

    // Only artifacts that really exist for this scan may be referenced.
    const artifactIds = new Set((await tx.select({ id: schema.artifacts.id }).from(schema.artifacts).where(eq(schema.artifacts.scanId, scan.id))).map((a) => a.id));
    const shot = (id: string | undefined) => (id && artifactIds.has(id) ? id : undefined);

    /* pages */
    const pageRows = snapshot.pages.map((p) => {
      const metrics: Record<string, unknown> = {};
      const screenshots: { desktop?: string; mobile?: string } = {};
      for (const vp of Object.keys(p.views) as Viewport[]) {
        const v = p.views[vp];
        if (!v) continue;
        metrics[vp] = {
          ...v.timings, horizontalOverflowPx: v.horizontalOverflowPx, consoleErrors: v.consoleErrors.length,
          pageErrors: v.pageErrors.length, failedRequests: v.failedRequests.length,
        };
        const s = shot(v.screenshot?.id);
        if (s) screenshots[vp] = s;
      }
      return {
        scanId: scan.id, orgId, url: cut(p.url, 2048)!, finalUrl: cut(p.finalUrl, 2048), statusCode: p.status,
        title: cut(p.title, 500), depth: Math.max(0, Math.round(p.depth) || 0), pageType: p.pageType, metrics: clean(metrics), screenshots,
        error: cut(p.navError, 500),
      };
    });
    await insertChunked(pageRows, (c) => tx.insert(schema.scanPages).values(c));

    /* lead scans only (growth area): addresses and page text the scanner already extracted, see lead_scan_facts (0030) */
    if (current.origin === 'lead') {
      await tx.delete(schema.leadScanFacts).where(eq(schema.leadScanFacts.scanId, scan.id));
      const factRows = snapshot.pages.map((p) => {
        const jsonLd = Array.isArray(p.jsonLd) ? p.jsonLd.slice(0, 10) : [];
        return {
          scanId: scan.id, pageUrl: cut(p.url, 2048)!, finalUrl: cut(p.finalUrl, 2048), pageType: p.pageType, lang: cut(p.lang, 20), title: cut(p.title, 500),
          emails: clean((p.facts?.emails ?? []).slice(0, 50)), jsonLd: JSON.stringify(jsonLd).length <= 50_000 ? clean(jsonLd) : [],
          text: cut(p.text ?? '', 20_000) ?? '',
        };
      });
      await insertChunked(factRows, (c) => tx.insert(schema.leadScanFacts).values(c), 50);
    }

    /* checks */
    const checkRows = analysis.checks.map((c) => ({
      scanId: scan.id, orgId, checkKey: c.key, category: c.category, status: c.status, title: cut(c.title, 300)!,
      summary: cut(c.summary, 2000)!, weight: Math.max(1, Math.round(c.weight) || 1), details: clean(c.details ?? {}),
    }));
    await insertChunked(checkRows, (c) => tx.insert(schema.checks).values(c));

    /* findings (+ issues for site scans) */
    const ordered = [...analysis.findings].sort((a, b) => a.rank - b.rank);
    const findingRows = ordered.map((f) => {
      const evidence = clean(f.evidence).filter((e: Evidence) => {
        if (e.kind !== 'screenshot') return true;
        if (artifactIds.has(e.artifactId)) return true;
        console.warn(JSON.stringify({ level: 'warn', event: 'persist.evidence_dropped', scanId: scan.id, reason: 'screenshot evidence references an artifact that was not stored for this scan' }));
        return false;
      });
      return {
        id: crypto.randomUUID(), scanId: scan.id, orgId, issueId: null as string | null, fingerprint: f.fingerprint, checkKey: f.checkKey,
        category: f.category, severity: f.severity, confidence: f.confidence, title: cut(f.title, 300)!, explanation: cut(f.explanation, 4000)!,
        impact: cut(f.impact, 2000)!, recommendation: cut(f.recommendation, 4000)!, difficulty: f.difficulty,
        pageUrl: cut(f.pageUrl, 2048), viewport: f.viewport ?? null, evidence, reproSteps: clean(f.reproSteps ?? []),
        affectedCount: Math.max(1, Math.round(f.affectedCount) || 1), rank: f.rank,
      };
    });

    const issues: PersistSummary['issues'] = { created: 0, reopened: 0, stillOpen: 0, resolved: 0, ignoredSeen: 0, leftOpenUntested: 0 };
    if (siteId && orgId) {
      // Serialize reconciliation per site.
      await tx.select({ id: schema.sites.id }).from(schema.sites).where(eq(schema.sites.id, siteId)).for('update');
      const existing = await tx.select().from(schema.issues).where(eq(schema.issues.siteId, siteId));
      const byFingerprint = new Map(existing.map((i) => [i.fingerprint, i]));
      const seen = new Map<string, string>(); // fingerprint -> issue id

      for (const f of findingRows) {
        const already = seen.get(f.fingerprint);
        if (already) { f.issueId = already; continue; } // same problem reported twice in one scan: first (highest priority) wins
        const issue = byFingerprint.get(f.fingerprint);
        const observed = { checkKey: f.checkKey, category: f.category, severity: f.severity, confidence: f.confidence, title: f.title, lastSeenScanId: scan.id, latestFindingId: f.id, lastSeenAt: now };
        if (!issue) {
          const issueId = crypto.randomUUID();
          await tx.insert(schema.issues).values({ id: issueId, orgId, siteId, fingerprint: f.fingerprint, status: 'open', firstScanId: scan.id, firstDetectedAt: now, ...observed });
          f.issueId = issueId; issues.created++;
        } else if (issue.status === 'resolved') {
          await tx.update(schema.issues).set({ ...observed, status: 'open', resolvedAt: null, recurrences: issue.recurrences + 1 }).where(eq(schema.issues.id, issue.id));
          f.issueId = issue.id; issues.reopened++;
        } else {
          // 'open' stays open; 'ignored' stays ignored. Both record that the problem is still there.
          await tx.update(schema.issues).set(observed).where(eq(schema.issues.id, issue.id));
          f.issueId = issue.id;
          if (issue.status === 'ignored') issues.ignoredSeen++; else issues.stillOpen++;
        }
        seen.set(f.fingerprint, f.issueId!);
      }

      // Open issues that were not observed this time.
      const unseenOpen = existing.filter((i) => i.status === 'open' && !seen.has(i.fingerprint));
      if (unseenOpen.length) {
        const evaluatedKeys = new Set(analysis.checks.filter((c) => EVALUATED.has(c.status)).map((c) => c.key));
        const visited = new Set<string>();
        for (const p of snapshot.pages) {
          if (p.navError || p.status === null || p.status >= 400) continue; // not successfully visited: cannot prove anything about it
          visited.add(normalizePageUrl(p.url));
          if (p.finalUrl) visited.add(normalizePageUrl(p.finalUrl));
        }
        const latestIds = unseenOpen.map((i) => i.latestFindingId).filter((v): v is string => !!v);
        const latest = latestIds.length
          ? await tx.select({ id: schema.findings.id, pageUrl: schema.findings.pageUrl, evidence: schema.findings.evidence }).from(schema.findings).where(inArray(schema.findings.id, latestIds))
          : [];
        const latestById = new Map(latest.map((l) => [l.id, l]));
        const recheck = addressRecheck(snapshot);
        const toResolve: string[] = [];
        for (const issue of unseenOpen) {
          const last = issue.latestFindingId ? latestById.get(issue.latestFindingId) : undefined;
          const pageKnown = last !== undefined;                       // the last observation must still exist to know which page it concerned
          const pageOk = pageKnown && (last.pageUrl === null || visited.has(normalizePageUrl(last.pageUrl)));
          const addressesOk = pageKnown && recheck(last.evidence ?? []);
          if (!snapshot.blocked && evaluatedKeys.has(issue.checkKey) && pageOk && addressesOk) toResolve.push(issue.id);
          else issues.leftOpenUntested++;
        }
        if (toResolve.length) {
          await tx.update(schema.issues).set({ status: 'resolved', resolvedAt: now })
            .where(and(inArray(schema.issues.id, toResolve), eq(schema.issues.status, 'open')));
          issues.resolved = toResolve.length;
        }
      }
    }
    await insertChunked(findingRows, (c) => tx.insert(schema.findings).values(c));

    /* scan row */
    const status: 'completed' | 'blocked' = snapshot.blocked ? 'blocked' : 'completed';
    const score = snapshot.blocked || analysis.score.score === null || !Number.isFinite(analysis.score.score)
      ? null : Math.max(0, Math.min(100, Math.round(analysis.score.score)));
    await tx.update(schema.scans).set({
      status, score, scoreBreakdown: clean(analysis.score), stats: clean(analysis.stats), finishedAt: now,
      engineVersion: cut(snapshot.engineVersion, 40), error: snapshot.blocked ? blockedMessage(snapshot.blocked.reason) : null,
      lockedBy: null, heartbeatAt: null,
      progress: {
        phase: 'done', percent: 100, pagesVisited: snapshot.pages.length, pagesPlanned: snapshot.pages.length,
        message: snapshot.blocked ? 'Scan stopped' : 'Scan complete', events: [],
      },
    }).where(eq(schema.scans.id, scan.id));

    if (siteId) await tx.update(schema.sites).set({ lastScanId: scan.id, lastScore: score }).where(eq(schema.sites.id, siteId));

    return { status, score, pages: pageRows.length, checks: checkRows.length, findings: findingRows.length, issues };
  });
}
