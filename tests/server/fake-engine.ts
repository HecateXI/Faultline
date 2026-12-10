/**
 * TEST DOUBLE for the detection engine. Used ONLY by tests/server: it produces a structurally valid
 * SiteSnapshot + AnalysisResult (per src/engine/types.ts) from a small spec, without a browser or network.
 * It is never imported by the worker, the app or the seeds, and nothing it produces is ever shown as a real result.
 */
import { createHash } from 'node:crypto';
import type {
  AnalysisResult, Category, CategoryScore, CheckResult, CheckStatus, Evidence, ExtractedFacts, PageSnapshot, RankedFinding, ScanHooks,
  ScanLimits, ScanTarget, Severity, SiteSnapshot,
} from '@/engine/types';
import { CATEGORY_LABELS, ENGINE_VERSION } from '@/engine/types';

/** A real, minimal 1x1 PNG so stored artifacts are valid images. */
export const TINY_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export const fingerprintOf = (parts: string[]) => createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 32);

export interface FakeFinding {
  key: string; checkKey: string; path?: string | null; severity?: Severity; category?: Category; title?: string; withScreenshot?: boolean;
  /** Adds HTTP evidence for this destination path (e.g. the broken link's target), like the links detector does. */
  linkTo?: string;
}
/** A link on a visited page, and what the link checker did with its destination this time. */
export interface FakeLink { from: string; to: string; check: 'ok' | 'broken' | 'inconclusive' | 'unchecked' }
export interface FakeSpec {
  /** Paths visited, e.g. ['/', '/contact']. */
  pages?: Array<string | { path: string; status?: number | null; navError?: string | null }>;
  findings?: FakeFinding[];
  /** Check statuses by key. Checks referenced by findings default to 'failed'. */
  checks?: Record<string, CheckStatus>;
  blocked?: SiteSnapshot['blocked'];
  score?: number | null;
  links?: FakeLink[];
}

const emptyFacts = (): ExtractedFacts => ({ phones: [], emails: [], addresses: [], openingHours: [], prices: [], copyrightYears: [], socialLinks: [], businessNames: [] });

export function fakeSnapshot(target: ScanTarget, spec: FakeSpec, shots: Record<string, string> = {}): SiteSnapshot {
  const origin = new URL(target.url).origin;
  const pages: PageSnapshot[] = (spec.blocked ? [] : spec.pages ?? ['/']).map((p, i) => {
    const o = typeof p === 'string' ? { path: p } : p;
    const url = origin + o.path;
    return {
      url, finalUrl: url, depth: i === 0 ? 0 : 1, discoveredFrom: i === 0 ? null : origin + '/', status: o.status === undefined ? 200 : o.status,
      navError: o.navError ?? null, redirectChain: [], contentType: 'text/html', title: `Page ${o.path}`, lang: 'en', metaDescription: null,
      pageType: o.path === '/' ? 'home' : 'other', text: 'Fake page text',
      links: (spec.links ?? []).filter((l) => l.from === o.path).map((l, j) => ({
        rawHref: l.to, href: origin + l.to, kind: 'http' as const, text: `Link ${l.to}`, internal: true, inNav: false, selector: `main a:nth-of-type(${j + 1})`, nofollow: false,
      })),
      images: [], forms: [], jsonLd: [], facts: emptyFacts(),
      views: {
        desktop: {
          viewport: 'desktop', width: 1366, height: 800, screenshot: shots[url] ? { id: shots[url], width: 1, height: 1 } : undefined,
          timings: { ttfbMs: 80, domContentLoadedMs: 300, loadMs: 600, lcpMs: 700, cls: 0, transferBytes: 12345, requestCount: 7 },
          consoleErrors: [], pageErrors: [], failedRequests: [], horizontalOverflowPx: 0, overflowCulprits: [], interactive: [], visibleErrorTexts: [], a11y: null,
        },
      },
    };
  });
  const now = new Date().toISOString();
  return {
    target, origin, startedAt: now, finishedAt: now, engineVersion: `${ENGINE_VERSION}-fake`,
    robots: { fetched: true, startAllowed: !spec.blocked, disallowedSkipped: 0, crawlDelayMs: null },
    blocked: spec.blocked ?? null, pages, documents: [], skipped: [],
    linkChecks: spec.blocked ? [] : (spec.links ?? []).filter((l) => l.check !== 'unchecked').map((l) => ({
      url: origin + l.to, kind: 'page' as const, internal: true, status: l.check === 'ok' ? 200 : l.check === 'broken' ? 404 : 429, ok: l.check === 'ok',
      error: null, finalUrl: origin + l.to, method: 'HEAD' as const, inconclusive: l.check === 'inconclusive', sources: [{ pageUrl: origin + l.from, text: `Link ${l.to}`, selector: 'main a' }],
    })),
    limitsHit: (spec.links ?? []).some((l) => l.check === 'unchecked') ? ['maxLinkChecks'] : [],
  };
}

export function fakeAnalysis(target: ScanTarget, spec: FakeSpec, snapshot: SiteSnapshot, shots: Record<string, string> = {}): AnalysisResult {
  const origin = new URL(target.url).origin;
  const statuses: Record<string, CheckStatus> = {};
  for (const f of spec.findings ?? []) statuses[f.checkKey] = 'failed';
  Object.assign(statuses, spec.checks ?? {});
  const checks: CheckResult[] = Object.entries(statuses).map(([key, status]) => ({
    key, category: (key.split('.')[0] === 'links' ? 'navigation' : 'errors') as Category, title: `Check ${key}`, status, summary: `Fake check ${key} is ${status}.`, weight: 2,
  }));
  const findings: RankedFinding[] = (spec.findings ?? []).map((f, rank) => {
    const pageUrl = f.path === null ? undefined : origin + (f.path ?? '/');
    const evidence: Evidence[] = [{ kind: 'text', label: 'Observed', value: `fake evidence for ${f.key}`, sourceUrl: pageUrl }];
    if (f.linkTo) evidence.unshift({ kind: 'http', url: origin + f.linkTo, method: 'HEAD', status: 404, foundOn: pageUrl, linkText: `Link ${f.linkTo}` });
    if (f.withScreenshot && pageUrl && shots[pageUrl]) evidence.push({ kind: 'screenshot', artifactId: shots[pageUrl], caption: 'Fake screenshot', viewport: 'desktop', pageUrl });
    const parts = [f.checkKey, f.key];
    return {
      checkKey: f.checkKey, category: f.category ?? 'navigation', fingerprintParts: parts, fingerprint: fingerprintOf(parts), rank,
      severity: f.severity ?? 'medium', confidence: 'confirmed', title: f.title ?? `Problem ${f.key}`, explanation: 'Fake explanation.',
      impact: 'Visitors may be affected.', recommendation: 'Fix it.', difficulty: 'easy', pageUrl, viewport: 'desktop', evidence,
      reproSteps: ['Open the page'], affectedCount: 1,
    };
  });
  const count = (s: CheckStatus) => checks.filter((c) => c.status === s).length;
  const counts = { passed: count('passed'), failed: count('failed'), suspected: count('suspected'), untested: count('untested'), not_applicable: count('not_applicable') };
  const score = spec.blocked ? null : spec.score === undefined ? Math.max(0, 100 - findings.length * 10) : spec.score;
  const categories: CategoryScore[] = [{ category: 'navigation', label: CATEGORY_LABELS.navigation, score, weight: 1, counts, deductions: [] }];
  const sev = (s: Severity) => findings.filter((f) => f.severity === s).length;
  return {
    checks, findings,
    score: { score, categories, testedChecks: counts.passed + counts.failed + counts.suspected, untestedChecks: counts.untested, method: 'Fake score for tests.' },
    stats: {
      pagesVisited: snapshot.pages.length, linksChecked: 0, checksRun: checks.length, checksPassed: counts.passed, checksFailed: counts.failed,
      checksSuspected: counts.suspected, checksUntested: counts.untested, findings: findings.length, critical: sev('critical'), high: sev('high'),
      medium: sev('medium'), low: sev('low'), durationMs: 5,
    },
  };
}

export interface FakeEngineOptions {
  spec?: FakeSpec | ((target: ScanTarget, call: number) => FakeSpec);
  delayMs?: number;
  /** Throw on the first N calls. */
  failTimes?: number;
  /** Never resolve (ignores the abort signal) - simulates a hung engine. */
  hang?: boolean;
  /** Resolve only when the abort signal fires (rejects with the abort reason). */
  untilAborted?: boolean;
  screenshots?: boolean;
}

/** Build a runScan-compatible function. `calls` records every invocation. */
export function makeFakeEngine(opts: FakeEngineOptions = {}) {
  const calls: Array<{ target: ScanTarget; limits: ScanLimits }> = [];
  const runScan = async (target: ScanTarget, limits: ScanLimits, hooks: ScanHooks) => {
    calls.push({ target, limits });
    const n = calls.length;
    const spec = typeof opts.spec === 'function' ? opts.spec(target, n) : opts.spec ?? {};
    await hooks.onProgress?.({ phase: 'crawling', message: 'Visiting pages', percent: 20, pagesVisited: 0, pagesPlanned: 1, events: [{ at: new Date().toISOString(), kind: 'info', text: 'started' }] });
    if (opts.hang) await new Promise<never>(() => {});
    if (opts.untilAborted) await new Promise<never>((_, reject) => hooks.signal?.addEventListener('abort', () => reject(hooks.signal!.reason ?? new Error('aborted')), { once: true }));
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
    if (opts.failTimes && n <= opts.failTimes) throw new Error(`fake engine failure #${n} at /secret/internal/path.ts:42`);
    const shots: Record<string, string> = {};
    if (opts.screenshots !== false && !spec.blocked) {
      const origin = new URL(target.url).origin;
      for (const p of spec.pages ?? ['/']) {
        const path = typeof p === 'string' ? p : p.path;
        const ref = await hooks.artifacts.put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG, width: 1, height: 1 });
        shots[origin + path] = ref.id;
      }
    }
    const snapshot = fakeSnapshot(target, spec, shots);
    const analysis = fakeAnalysis(target, spec, snapshot, shots);
    await hooks.onProgress?.({ phase: 'analyzing', message: 'Analyzing', percent: 90, pagesVisited: snapshot.pages.length, pagesPlanned: snapshot.pages.length, events: [] });
    return { snapshot, analysis };
  };
  return { runScan, calls };
}
