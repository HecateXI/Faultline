/**
 * analyzeSite(snapshot) -> AnalysisResult.
 *
 * PURE and deterministic: no network, no browser, no clock, no randomness. The same snapshot always
 * produces deep-equal results; durations come from snapshot.startedAt / finishedAt.
 */
import type { AnalysisResult, CheckResult, Detector, Evidence, FindingDraft, ScanStats, SiteSnapshot } from '../types';
import { CHECK_CATALOG, CHECK_KEYS, type CheckKey } from './catalog';
import { accessibilityDetector } from './detectors/accessibility';
import { availabilityDetector, unreachableFinding } from './detectors/availability';
import { consistencyDetector } from './detectors/consistency';
import { errorsDetector } from './detectors/errors';
import { imagesDetector } from './detectors/images';
import { journeysDetector } from './detectors/journeys';
import { linksDetector } from './detectors/links';
import { mobileDetector } from './detectors/mobile';
import { performanceDetector } from './detectors/performance';
import { rankFindings } from './ranking';
import { computeScore } from './scoring';
import { clip, getCtx, mkCheck, uniq, worst } from './util';

export { CHECK_CATALOG, CHECK_KEYS, CATEGORY_WEIGHTS, CATEGORY_ORDER, type CheckKey, type CheckCatalogEntry } from './catalog';
export { computeScore, checkDeduction, SEVERITY_POINTS, SCORING, SCORE_METHOD } from './scoring';
export { rankFindings, guessPageType } from './ranking';
export { fingerprint } from './util';

/** All detectors, in report order. Each returns every check it evaluated, with a status, plus findings. */
export const DETECTORS: Detector[] = [
  availabilityDetector, linksDetector, imagesDetector, journeysDetector, mobileDetector,
  performanceDetector, consistencyDetector, accessibilityDetector, errorsDetector,
];

const BLOCKED_SUMMARY: Record<NonNullable<SiteSnapshot['blocked']>['reason'], string> = {
  unreachable: 'The website could not be reached, so nothing else could be checked.',
  robots_disallowed: "The site's robots.txt asks automated visitors not to visit this address, and we respect that. Nothing was checked.",
  forbidden_target: 'The address points to a private, local or otherwise restricted network location, which we never scan. Nothing was checked.',
  opted_out: 'The owner of this site has asked not to be scanned. Nothing was checked.',
  bot_protection: 'The site showed our scanner a bot-protection challenge instead of its pages, so we could not see it as visitors do. Nothing was checked.',
};

function emptyStats(snapshot: SiteSnapshot, checks: CheckResult[], findings: FindingDraft[]): ScanStats {
  const start = Date.parse(snapshot.startedAt), end = Date.parse(snapshot.finishedAt);
  const count = (s: CheckResult['status']) => checks.filter((c) => c.status === s).length;
  const sev = (s: FindingDraft['severity']) => findings.filter((f) => f.severity === s).length;
  return {
    pagesVisited: snapshot.pages.length, linksChecked: snapshot.linkChecks.length,
    checksRun: checks.length, checksPassed: count('passed'), checksFailed: count('failed'), checksSuspected: count('suspected'), checksUntested: count('untested'),
    findings: findings.length, critical: sev('critical'), high: sev('high'), medium: sev('medium'), low: sev('low'),
    durationMs: Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : 0,
  };
}

/** Blocked scans: one relevant check, no fabricated findings, no score. */
function blockedResult(snapshot: SiteSnapshot): AnalysisResult {
  const blocked = snapshot.blocked!;
  const details = { blockedReason: blocked.reason, detail: clip(blocked.detail, 300) };
  const findings: FindingDraft[] = [];
  let check: CheckResult;
  if (blocked.reason === 'unreachable') {
    const ctx = getCtx(snapshot);
    const page = ctx.start;
    const f = unreachableFinding(snapshot, page?.status ?? null, page?.navError ?? (clip(blocked.detail, 200) || 'no response'), page);
    findings.push(f);
    // A start page that timed out or was reset may be a temporary hiccup: suspected, not a confirmed outage.
    check = mkCheck('availability.site_reachable', f.confidence === 'confirmed' ? 'failed' : 'suspected',
      f.confidence === 'confirmed' ? BLOCKED_SUMMARY.unreachable : `The start page could not be opened when we visited (${clip(f.title, 120)}), so nothing else could be checked. This may be temporary or limited to the address we used, so it is not confirmed.`, details);
  } else {
    check = mkCheck('availability.site_reachable', 'untested', BLOCKED_SUMMARY[blocked.reason], details);
  }
  const checks = [check];
  const ranked = rankFindings(findings);
  const score = computeScore(checks, ranked);
  return { checks, findings: ranked, score: { ...score, score: null }, stats: emptyStats(snapshot, checks, ranked) };
}

/** Every page of the site a finding concerns (not the external targets it points to). */
function pagesOf(f: FindingDraft): string[] {
  const out: string[] = f.pageUrl ? [f.pageUrl] : [];
  for (const e of f.evidence as Evidence[]) {
    if (e.kind === 'screenshot' || e.kind === 'element' || e.kind === 'console') out.push(e.pageUrl);
    else if (e.kind === 'http' && e.foundOn) out.push(e.foundOn);
    else if (e.kind === 'metric' && e.pageUrl) out.push(e.pageUrl);
    else if (e.kind === 'text' && e.sourceUrl) out.push(e.sourceUrl);
    else if (e.kind === 'comparison') for (const v of e.values) out.push(v.sourceUrl);
  }
  return out;
}

export function analyzeSite(snapshot: SiteSnapshot): AnalysisResult {
  if (snapshot.blocked) return blockedResult(snapshot);

  const checks = new Map<string, CheckResult>();
  const drafts: FindingDraft[] = [];
  const failures: Array<{ detector: string; error: string }> = [];
  for (const d of DETECTORS) {
    let out: ReturnType<Detector['run']>;
    try {
      out = d.run(snapshot);
    } catch (err) {
      // A detector bug must not take the whole report down; its checks become "untested" below.
      failures.push({ detector: d.id, error: clip(err instanceof Error ? err.message : String(err), 200) });
      continue;
    }
    for (const c of out.checks) if (!checks.has(c.key) && c.key in CHECK_CATALOG) checks.set(c.key, c);
    drafts.push(...out.findings);
  }

  // Every catalogue key exactly once, in catalogue order. Missing data is never a pass or a fail.
  const ordered: CheckResult[] = CHECK_KEYS.map((key: CheckKey) => checks.get(key) ?? mkCheck(key, 'untested',
    failures.length ? 'This check could not be completed because of an internal analysis error; it does not count for or against the site.' : 'This check was not evaluated in this scan.',
    failures.length ? { analysisErrors: failures } : undefined));

  // Findings: catalogue category, at least one evidence item, attached to a check that reports a problem.
  const problemKeys = new Set(ordered.filter((c) => c.status === 'failed' || c.status === 'suspected').map((c) => c.key));
  const valid = drafts
    .filter((f) => f.checkKey in CHECK_CATALOG && f.evidence.length > 0 && problemKeys.has(f.checkKey))
    .map((f) => ({ ...f, category: CHECK_CATALOG[f.checkKey as CheckKey].category, affectedCount: Math.max(1, Math.round(f.affectedCount) || 1) }));

  const ctx = getCtx(snapshot);
  const findings = rankFindings(valid, { pageType: (url) => ctx.pageType(url) });

  // Site-level checks list the pages their findings concern, and the worst severity found, so the score can be
  // recomputed (and explained) from the stored checks alone.
  const withPages = ordered.map((c) => {
    const mine = findings.filter((f) => f.checkKey === c.key);
    if (!mine.length) return c;
    const affectedPages = uniq(mine.flatMap(pagesOf).filter((u) => ctx.isInternal(u))).sort().slice(0, 50);
    const confirmed = mine.filter((f) => f.confidence === 'confirmed');
    return {
      ...c,
      details: {
        ...(c.details ?? {}), affectedPages, findings: mine.length, worstSeverity: worst(mine.map((f) => f.severity)),
        ...(confirmed.length ? { worstConfirmedSeverity: worst(confirmed.map((f) => f.severity)) } : {}),
      },
    };
  });

  const score = computeScore(withPages, findings);
  return { checks: withPages, findings, score, stats: emptyStats(snapshot, withPages, findings) };
}
