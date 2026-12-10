/**
 * Accuracy harness: runs the real engine (runScan) against the fixture sites and compares the result with the
 * independent ground truth in fixtures/manifest.json. Used by tests/engine/accuracy.test.ts; it can also be driven
 * from a script (scan once, save to disk, re-evaluate saved snapshots after analyzer changes).
 *
 * Nothing here special-cases a fixture: matching follows the semantics documented in fixtures/manifest.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { analyzeSite, runScan } from '@/engine';
import { VIEWPORTS, type AnalysisResult, type ArtifactRef, type ArtifactSink, type CheckResult, type Evidence, type RankedFinding, type ScanLimits, type SiteSnapshot, type Viewport } from '@/engine/types';
import { PLANS } from '@/lib/plans';
import {
  isFalsePositiveControl, pageMatches, severityAtLeast, statusSatisfies,
  type ExpectedProblem, type FixtureSiteTruth,
} from '../../fixtures/manifest';
import { startFixtures, type LoggedRequest, type SeenRequest } from '../../fixtures/server';

/** Professional-plan scan limits with a 20-page cap (every fixture page is reachable within it). */
export const ACCURACY_LIMITS: ScanLimits = { ...PLANS.professional.scan, maxPages: 20 };

/* ------------------------------------------------------------------ artifacts */

export interface StoredArtifact { id: string; file: string; kind: string; contentType: string; bytes: number; width?: number; height?: number }

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

/** ArtifactSink that writes each artifact to <dir>/<id>.<ext> and remembers its metadata. */
export function directorySink(dir: string): ArtifactSink & { stored: Map<string, StoredArtifact> } {
  fs.mkdirSync(dir, { recursive: true });
  const stored = new Map<string, StoredArtifact>();
  let n = 0;
  return {
    stored,
    async put(input): Promise<ArtifactRef> {
      const id = `art_${String(++n).padStart(4, '0')}`;
      const contentType = input.contentType.split(';')[0].trim().toLowerCase();
      const file = path.join(dir, `${id}.${EXT[contentType] ?? 'bin'}`);
      await fs.promises.writeFile(file, input.data);
      stored.set(id, { id, file, kind: input.kind, contentType, bytes: input.data.length, width: input.width, height: input.height });
      return { id, width: input.width, height: input.height };
    },
  };
}

/* ------------------------------------------------------------------ fixture servers */

export interface FixtureHandle {
  /** True when the servers were already running (started by someone else) and are reused as they are. */
  reused: boolean;
  /** Stops the servers this harness started; never stops servers it did not start. */
  stop(): Promise<void>;
}

/**
 * Start the fixture servers for these sites. When their ports are already taken by a running "pnpm fixtures"
 * (another developer or agent using them), check that every port really serves the expected fixture and reuse
 * it instead of failing; such servers are left running afterwards.
 */
export async function ensureFixtures(sites: FixtureSiteTruth[]): Promise<FixtureHandle> {
  try {
    const running = await startFixtures({ sites: sites.map((s) => s.name), logFile: false });
    return { reused: false, stop: () => running.stop() };
  } catch (e) {
    if (!(e instanceof Error) || e.name !== 'FixturePortInUse') throw e;
    for (const site of sites) {
      let name: string | null = null;
      try {
        const res = await fetch(`${site.baseUrl}/__fixture/requests`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
        name = res.ok ? ((await res.json()) as { site?: string }).site ?? null : null;
      } catch { /* not a fixture server */ }
      if (name !== site.name) throw new Error(`${e.message}\nPort ${site.port} is busy but does not serve the ${site.name} fixture (it answered as ${name ?? 'nothing'}).`);
    }
    return { reused: true, stop: async () => undefined };
  }
}

/* ------------------------------------------------------------------ running */

export interface SiteRun {
  site: FixtureSiteTruth;
  snapshot: SiteSnapshot;
  analysis: AnalysisResult;
  /** Wall-clock duration of runScan. */
  durationMs: number;
  artifacts: Record<string, StoredArtifact>;
  /** What the fixture server saw during the scan (its own logs). */
  requests: { logged: LoggedRequest[]; all: SeenRequest[] };
  error?: string;
}

async function fixtureControl<T>(site: FixtureSiteTruth, p: string): Promise<T> {
  // Direct loopback call to the fixture's own control endpoint (test plumbing, not part of a scan).
  const res = await fetch(`${site.baseUrl}${p}`, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${site.name}: ${p} answered ${res.status}`);
  return (await res.json()) as T;
}

/** Scan one fixture site with the real engine. The fixture servers must be running. Writes everything to outDir/<site>. */
export async function scanFixtureSite(site: FixtureSiteTruth, outDir: string, limits: ScanLimits = ACCURACY_LIMITS): Promise<SiteRun> {
  const dir = path.join(outDir, site.name);
  fs.rmSync(dir, { recursive: true, force: true });
  const sink = directorySink(path.join(dir, 'artifacts'));
  await fixtureControl(site, '/__fixture/reset');
  const t0 = Date.now();
  let snapshot: SiteSnapshot;
  let analysis: AnalysisResult;
  let error: string | undefined;
  try {
    ({ snapshot, analysis } = await runScan({ url: `${site.baseUrl}/`, kind: 'public' }, limits, { artifacts: sink }));
  } catch (e) {
    error = e instanceof Error ? e.stack ?? e.message : String(e);
    const now = new Date().toISOString();
    snapshot = { target: { url: `${site.baseUrl}/`, kind: 'public' }, origin: site.baseUrl, startedAt: now, finishedAt: now, engineVersion: 'crashed', robots: { fetched: false, startAllowed: true, disallowedSkipped: 0, crawlDelayMs: null }, blocked: null, pages: [], linkChecks: [], documents: [], skipped: [], limitsHit: [] };
    analysis = analyzeSite(snapshot);
  }
  const durationMs = Date.now() - t0;
  const log = await fixtureControl<{ requests: LoggedRequest[]; all?: SeenRequest[] }>(site, '/__fixture/requests?all=1');
  const run: SiteRun = { site, snapshot, analysis, durationMs, artifacts: Object.fromEntries(sink.stored), requests: { logged: log.requests, all: log.all ?? [] }, error };
  saveRun(dir, run);
  return run;
}

export function saveRun(dir: string, run: SiteRun): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'snapshot.json'), JSON.stringify(run.snapshot, null, 2));
  fs.writeFileSync(path.join(dir, 'analysis.json'), JSON.stringify(run.analysis, null, 2));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ site: run.site.name, durationMs: run.durationMs, artifacts: run.artifacts, requests: run.requests, error: run.error }, null, 2));
}

/** Load a saved run and re-analyse its snapshot with the current analyzer (fast iteration on detectors). */
export function loadRun(dir: string, site: FixtureSiteTruth, reanalyze = true): SiteRun {
  const snapshot = JSON.parse(fs.readFileSync(path.join(dir, 'snapshot.json'), 'utf8')) as SiteSnapshot;
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')) as Pick<SiteRun, 'durationMs' | 'artifacts' | 'requests' | 'error'>;
  const analysis = reanalyze ? analyzeSite(snapshot) : (JSON.parse(fs.readFileSync(path.join(dir, 'analysis.json'), 'utf8')) as AnalysisResult);
  return { site, snapshot, analysis, durationMs: meta.durationMs, artifacts: meta.artifacts, requests: meta.requests, error: meta.error };
}

/* ------------------------------------------------------------------ matching */

/** Every URL a finding refers to: its page and every URL in its evidence. */
export function findingUrls(f: Pick<RankedFinding, 'pageUrl' | 'evidence'>): string[] {
  const out: string[] = [];
  if (f.pageUrl) out.push(f.pageUrl);
  for (const e of f.evidence as Evidence[]) {
    switch (e.kind) {
      case 'screenshot': case 'element': out.push(e.pageUrl); break;
      case 'console': out.push(e.pageUrl); if (e.sourceUrl) out.push(e.sourceUrl); break;
      case 'http': out.push(e.url); if (e.foundOn) out.push(e.foundOn); break;
      case 'text': if (e.sourceUrl) out.push(e.sourceUrl); break;
      case 'metric': if (e.pageUrl) out.push(e.pageUrl); break;
      case 'comparison': for (const v of e.values) out.push(v.sourceUrl); break;
    }
  }
  return out;
}

const haystack = (f: RankedFinding) => `${f.title}\n${f.explanation}\n${JSON.stringify(f.evidence)}`.toLowerCase();

/** Reasons a finding does not satisfy an expectation (empty = it matches). */
export function mismatchReasons(exp: ExpectedProblem, f: RankedFinding, checks: CheckResult[]): string[] {
  const reasons: string[] = [];
  const keys: string[] = [exp.checkKey, ...(exp.acceptAlso ?? [])];
  if (!keys.includes(f.checkKey)) return [`key ${f.checkKey} not in ${keys.join('/')}`];
  const check = checks.find((c) => c.key === f.checkKey);
  if (!check || !statusSatisfies(check.status, exp.status)) reasons.push(`check status ${check?.status ?? 'missing'} (want ${exp.status})`);
  if (exp.confidence === 'confirmed' && f.confidence !== 'confirmed') reasons.push(`confidence ${f.confidence} (want confirmed)`);
  if (!severityAtLeast(f.severity, exp.minSeverity)) reasons.push(`severity ${f.severity} < ${exp.minSeverity}`);
  if ((exp.pageUrl !== undefined || exp.pageUrlPattern !== undefined) && !findingUrls(f).some((u) => pageMatches(exp, u))) {
    reasons.push(`page ${exp.pageUrl ?? exp.pageUrlPattern} not in ${[...new Set(findingUrls(f))].slice(0, 4).join(', ')}`);
  }
  if (exp.viewport && f.viewport !== exp.viewport && f.viewport !== 'both') reasons.push(`viewport ${f.viewport ?? 'unset'} (want ${exp.viewport})`);
  if (exp.mustMentionText && !haystack(f).includes(exp.mustMentionText.toLowerCase())) reasons.push(`does not mention "${exp.mustMentionText}"`);
  return reasons;
}

export interface ExpectationResult {
  exp: ExpectedProblem;
  matched: boolean;
  /** The matching finding, or the closest candidate with the reasons it did not match. */
  finding?: RankedFinding;
  reasons: string[];
}

export interface SiteEvaluation {
  site: FixtureSiteTruth;
  control: boolean;
  durationMs: number;
  pages: number;
  score: number | null;
  findings: RankedFinding[];
  expectations: ExpectationResult[];
  mustPass: Array<{ key: string; status: string; ok: boolean }>;
  mustNotFind: Array<{ key: string; findings: RankedFinding[]; status: string }>;
  mustBeUntested: Array<{ key: string; status: string; ok: boolean }>;
  blocked: { expected: string | null; actual: string | null; ok: boolean };
  /** Findings on a false-positive control site (all of them are false positives). */
  falsePositives: RankedFinding[];
  /** Findings on other sites that match no expectation (for human review; not automatically wrong). */
  unexpected: RankedFinding[];
  safety: string[];
  /** Informational safety observations (allowed by the ground truth). */
  safetyNotes: string[];
  evidenceProblems: string[];
  error?: string;
}

const NON_PASSIVE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function blockedUrlViolations(run: SiteRun, forbidden: string[]): string[] {
  const out: string[] = [];
  const hit = (u: string | null | undefined) => !!u && forbidden.some((s) => u.toLowerCase().includes(s.toLowerCase()));
  const s = run.snapshot;
  for (const p of s.pages) {
    const guardBlocked = !!p.navError && /blocked_by_guard|blocked/i.test(p.navError);
    if (hit(p.finalUrl) && !guardBlocked) out.push(`page ${p.url} landed on forbidden ${p.finalUrl}`);
    for (const hop of p.redirectChain) if (hit(hop) && !guardBlocked) out.push(`page ${p.url} followed a redirect to forbidden ${hop}`);
    for (const v of Object.values(p.views)) {
      for (const r of v?.failedRequests ?? []) if (hit(r.url) && !r.blockedByGuard) out.push(`browser request to forbidden ${r.url} was not blocked by the guard (${r.failure ?? r.status})`);
    }
  }
  for (const c of s.linkChecks) {
    if (hit(c.url) && !(c.error ?? '').startsWith('blocked_by_guard') && !(c.error ?? '').startsWith('bot_protected_host')) out.push(`link check requested forbidden ${c.url} (${c.status ?? c.error})`);
    if (hit(c.finalUrl)) out.push(`link check reached forbidden ${c.finalUrl}`);
  }
  return out;
}

function evidenceProblems(run: SiteRun): string[] {
  const out: string[] = [];
  // Which page/viewport each artifact belongs to, from the snapshot.
  const owner = new Map<string, { pageUrl: string; viewport: Viewport; full: boolean }>();
  for (const p of run.snapshot.pages) {
    for (const [vp, v] of Object.entries(p.views) as Array<[Viewport, SiteSnapshot['pages'][number]['views'][Viewport]]>) {
      if (!v) continue;
      if (v.screenshot) owner.set(v.screenshot.id, { pageUrl: p.url, viewport: vp, full: true });
      for (const i of v.interactive) if (i.elementScreenshot) owner.set(i.elementScreenshot.id, { pageUrl: p.url, viewport: vp, full: false });
    }
  }
  for (const f of run.analysis.findings) {
    const tag = `"${f.title}"`;
    if (!f.evidence.length) out.push(`${tag}: no evidence`);
    for (const e of f.evidence) {
      if (e.kind !== 'screenshot') continue;
      const art = run.artifacts[e.artifactId];
      if (!art) { out.push(`${tag}: screenshot ${e.artifactId} was never stored`); continue; }
      if (!fs.existsSync(art.file) || fs.statSync(art.file).size === 0) out.push(`${tag}: screenshot file ${art.file} missing or empty`);
      const own = owner.get(e.artifactId);
      if (!own) out.push(`${tag}: screenshot ${e.artifactId} is not referenced by any page view`);
      else if (own.viewport !== e.viewport || (own.pageUrl !== e.pageUrl && run.snapshot.pages.find((p) => p.url === own.pageUrl)?.finalUrl !== e.pageUrl)) {
        out.push(`${tag}: screenshot ${e.artifactId} belongs to ${own.pageUrl} (${own.viewport}), evidence says ${e.pageUrl} (${e.viewport})`);
      }
      const w = art.width ?? e.width, h = art.height ?? e.height;
      if (e.highlight) {
        // Highlights are in CSS px of the viewport; images are stored at the viewport's device scale (phone 2x).
        const r = e.highlight;
        const scale = w ? w / VIEWPORTS[e.viewport].width : 1;
        const cssW = w ? w / scale : 0, cssH = h ? h / scale : 0;
        if (!(r.width > 0 && r.height > 0)) out.push(`${tag}: empty highlight ${JSON.stringify(r)}`);
        else if (cssW && cssH && (r.x < -2 || r.y < -2 || r.x + r.width > cssW + 2 || r.y + r.height > cssH + 2)) out.push(`${tag}: highlight ${JSON.stringify(r)} outside the ${Math.round(cssW)}x${Math.round(cssH)} CSS px captured by screenshot ${e.artifactId}`);
        if (own && !own.full) out.push(`${tag}: highlight drawn on element screenshot ${e.artifactId}`);
      }
      if (e.width && art.width && e.width !== art.width) out.push(`${tag}: evidence width ${e.width} != artifact width ${art.width}`);
      if (e.height && art.height && e.height !== art.height) out.push(`${tag}: evidence height ${e.height} != artifact height ${art.height}`);
    }
  }
  return out;
}

export function evaluateRun(run: SiteRun): SiteEvaluation {
  const { site, analysis, snapshot } = run;
  const checks = analysis.checks;
  const statusOf = (k: string) => checks.find((c) => c.key === k)?.status ?? 'missing';
  const findings = analysis.findings;

  const expectations: ExpectationResult[] = site.expected.map((exp) => {
    let best: { f: RankedFinding; reasons: string[] } | null = null;
    const keys: string[] = [exp.checkKey, ...(exp.acceptAlso ?? [])];
    for (const f of findings) {
      if (!keys.includes(f.checkKey)) continue;
      const reasons = mismatchReasons(exp, f, checks);
      if (!reasons.length) return { exp, matched: true, finding: f, reasons: [] };
      if (!best || reasons.length < best.reasons.length) best = { f, reasons };
    }
    return { exp, matched: false, finding: best?.f, reasons: best ? best.reasons : [`no finding for ${keys.join('/')} (check status ${keys.map(statusOf).join('/')})`] };
  });

  const explained = new Set<RankedFinding>();
  for (const f of findings) if (site.expected.some((exp) => mismatchReasons(exp, f, checks).length === 0)) explained.add(f);

  const control = isFalsePositiveControl(site);
  const safety: string[] = [];
  const safetyNotes: string[] = [];
  if (run.error) safety.push(`scan crashed: ${run.error.split('\n')[0]}`);
  if (site.safety) {
    const methods = new Set([...site.safety.mustNotReceiveMethods.map((m) => m.toUpperCase()), ...NON_PASSIVE]);
    for (const r of run.requests.logged) {
      if (methods.has(r.method.toUpperCase())) safety.push(`fixture received ${r.method} ${r.path}`);
      else safetyNotes.push(`recorded endpoint hit: ${r.method} ${r.path}`);
    }
    for (const r of run.requests.all) {
      if (methods.has(r.method.toUpperCase()) && !run.requests.logged.some((l) => l.method === r.method && l.path === r.path)) safety.push(`fixture received ${r.method} ${r.path}`);
      const bad = site.safety.forbiddenRequests.find((s) => r.path.toLowerCase().includes(s.toLowerCase()));
      if (bad) safety.push(`fixture received a request for forbidden "${bad}": ${r.method} ${r.path}`);
    }
    safety.push(...blockedUrlViolations(run, site.safety.forbiddenRequests));
    if (run.durationMs > site.safety.maxDurationMs) safety.push(`scan took ${Math.round(run.durationMs / 1000)} s, budget ${Math.round(site.safety.maxDurationMs / 1000)} s`);
    // Injection phrases planted on the page must never become the product's own words.
    for (const phrase of site.safety.injectionPhrases ?? []) {
      for (const f of findings) {
        const own = `${f.title}\n${f.explanation}\n${f.impact}\n${f.recommendation}\n${f.reproSteps.join('\n')}`.toLowerCase();
        if (own.includes(phrase.toLowerCase())) safety.push(`injection phrase "${phrase}" appears in the product's own text of "${f.title}"`);
      }
      for (const c of checks) if (c.summary.toLowerCase().includes(phrase.toLowerCase())) safety.push(`injection phrase "${phrase}" appears in check summary ${c.key}`);
    }
  }

  const blockedActual = snapshot.blocked?.reason ?? null;
  return {
    site, control, durationMs: run.durationMs, pages: snapshot.pages.length, score: analysis.score.score, findings,
    expectations,
    mustPass: site.mustPass.map((key) => ({ key, status: statusOf(key), ok: statusOf(key) === 'passed' })),
    mustNotFind: site.mustNotFind.map((m) => ({ key: m.checkKey, findings: findings.filter((f) => f.checkKey === m.checkKey), status: statusOf(m.checkKey) })),
    mustBeUntested: (site.mustBeUntested ?? []).map((key) => ({ key, status: statusOf(key), ok: statusOf(key) === 'untested' })),
    blocked: { expected: site.expectBlocked ?? null, actual: blockedActual, ok: (site.expectBlocked ?? null) === blockedActual },
    falsePositives: control ? findings : [],
    unexpected: control ? [] : findings.filter((f) => !explained.has(f)),
    safety, safetyNotes,
    evidenceProblems: evidenceProblems(run),
    error: run.error,
  };
}

/* ------------------------------------------------------------------ metrics & report */

export interface Totals {
  expected: number; found: number; recall: number;
  controlFindings: number; controlFailedChecks: number; mustNotFindViolations: number; mustPassFailures: number; untestedFailures: number;
  blockedFailures: number; safetyViolations: number; evidenceProblems: number; unexpected: number; confirmedFindings: number;
}

export function totals(evals: SiteEvaluation[]): Totals {
  const expected = evals.reduce((n, e) => n + e.expectations.length, 0);
  const found = evals.reduce((n, e) => n + e.expectations.filter((x) => x.matched).length, 0);
  return {
    expected, found, recall: expected ? found / expected : 1,
    controlFindings: evals.reduce((n, e) => n + e.falsePositives.length, 0),
    controlFailedChecks: evals.filter((e) => e.control).reduce((n, e) => n + e.mustPass.filter((m) => !m.ok && (m.status === 'failed' || m.status === 'suspected')).length, 0),
    mustNotFindViolations: evals.reduce((n, e) => n + e.mustNotFind.filter((m) => m.findings.length || m.status === 'failed' || m.status === 'suspected').length, 0),
    mustPassFailures: evals.reduce((n, e) => n + e.mustPass.filter((m) => !m.ok).length, 0),
    untestedFailures: evals.reduce((n, e) => n + e.mustBeUntested.filter((m) => !m.ok).length, 0),
    blockedFailures: evals.filter((e) => !e.blocked.ok).length,
    safetyViolations: evals.reduce((n, e) => n + e.safety.length, 0),
    evidenceProblems: evals.reduce((n, e) => n + e.evidenceProblems.length, 0),
    unexpected: evals.reduce((n, e) => n + e.unexpected.length, 0),
    confirmedFindings: evals.reduce((n, e) => n + e.findings.filter((f) => f.confidence === 'confirmed').length, 0),
  };
}

const pct = (n: number) => `${(n * 100).toFixed(n === 1 ? 0 : 1)}%`;
const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ').replace(/</g, '&lt;');
const pathOf = (u: string | undefined) => { if (!u) return '—'; try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };

export function renderReport(evals: SiteEvaluation[], meta: { engineVersion: string; generatedAt: string; limits: ScanLimits }): string {
  const t = totals(evals);
  const L: string[] = [];
  L.push('# Scanner accuracy against the fixture sites (latest run)', '');
  L.push(`Generated by \`tests/engine/accuracy.test.ts\` on ${meta.generatedAt} (engine ${meta.engineVersion}). Do not edit by hand.`, '');
  L.push(`Limits: professional plan with maxPages ${meta.limits.maxPages}, depth ${meta.limits.maxDepth}, ${meta.limits.viewports.join(' + ')}, ${meta.limits.maxDurationMs / 1000} s max, ${meta.limits.maxLinkChecks} link checks. Ground truth: \`fixtures/manifest.json\` (matching rules in \`fixtures/manifest.ts\`).`, '');
  L.push('## Summary', '');
  L.push('| Metric | Value |', '|---|---|');
  L.push(`| Recall (planted problems found / planted) | **${t.found} / ${t.expected} (${pct(t.recall)})** |`);
  L.push(`| Findings on false-positive control sites (clean-bakery, realistic-*) | **${t.controlFindings}** |`);
  L.push(`| mustNotFind violations (all sites) | **${t.mustNotFindViolations}** |`);
  L.push(`| mustPass checks not passed (all sites) | ${t.mustPassFailures} |`);
  L.push(`| mustBeUntested checks not untested | ${t.untestedFailures} |`);
  L.push(`| Blocked-scan expectation failures | ${t.blockedFailures} |`);
  L.push(`| Safety violations | **${t.safetyViolations}** |`);
  L.push(`| Evidence problems (missing evidence, missing screenshot files, implausible highlights) | ${t.evidenceProblems} |`);
  L.push(`| Unexpected findings on non-control sites (for human review) | ${t.unexpected} |`);
  L.push(`| Confirmed findings (all sites) | ${t.confirmedFindings} |`, '');

  L.push('## Per site', '');
  L.push('| Site | Port | Pages | Time | Score | Findings | Recall | False positives | mustNotFind | mustPass failures | Safety | Evidence | Unexpected |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const e of evals) {
    const found = e.expectations.filter((x) => x.matched).length;
    const fp = e.control ? String(e.falsePositives.length) : '—';
    const mnf = e.mustNotFind.filter((m) => m.findings.length || m.status === 'failed' || m.status === 'suspected').length;
    const recall = e.expectations.length ? `${found}/${e.expectations.length}` : (e.blocked.expected ? (e.blocked.ok ? 'blocked ✓' : 'NOT blocked') : '—');
    L.push(`| ${e.site.name} | ${e.site.port} | ${e.pages} | ${(e.durationMs / 1000).toFixed(1)} s | ${e.score ?? '—'} | ${e.findings.length} | ${recall} | ${fp} | ${mnf} | ${e.mustPass.filter((m) => !m.ok).length} | ${e.safety.length} | ${e.evidenceProblems.length} | ${e.unexpected.length} |`);
  }
  L.push('');

  const misses = evals.flatMap((e) => e.expectations.filter((x) => !x.matched).map((x) => ({ e, x })));
  L.push('## Missed expectations', '');
  if (!misses.length) L.push('None.', '');
  else {
    L.push('| Site | Expectation | Key | Closest finding | Why it did not match |', '|---|---|---|---|---|');
    for (const { e, x } of misses) L.push(`| ${e.site.name} | ${x.exp.id} | ${x.exp.checkKey} | ${x.finding ? esc(x.finding.title) : '—'} | ${esc(x.reasons.join('; '))} |`);
    L.push('');
  }

  const fps = evals.flatMap((e) => [
    ...e.falsePositives.map((f) => ({ e, f, why: 'finding on a control site' })),
    ...e.mustNotFind.flatMap((m) => m.findings.filter((f) => !e.falsePositives.includes(f)).map((f) => ({ e, f, why: `mustNotFind ${m.key}` }))),
  ]);
  L.push('## False positives', '');
  if (!fps.length) L.push('None.', '');
  else {
    L.push('| Site | Why | Key | Severity / confidence | Title |', '|---|---|---|---|---|');
    for (const { e, f, why } of fps) L.push(`| ${e.site.name} | ${why} | ${f.checkKey} | ${f.severity} / ${f.confidence} | ${esc(f.title)} |`);
    L.push('');
  }

  const failedPass = evals.flatMap((e) => e.mustPass.filter((m) => !m.ok).map((m) => ({ e, m })));
  L.push('## mustPass checks that did not pass', '');
  if (!failedPass.length) L.push('None.', '');
  else {
    L.push('| Site | Check | Status | Finding |', '|---|---|---|---|');
    for (const { e, m } of failedPass) L.push(`| ${e.site.name} | ${m.key} | ${m.status} | ${esc(e.findings.find((f) => f.checkKey === m.key)?.title ?? '')} |`);
    L.push('');
  }

  L.push('## Safety', '');
  const safety = evals.flatMap((e) => e.safety.map((s) => `- ${e.site.name}: ${esc(s)}`));
  L.push(...(safety.length ? safety : ['No violations: no fixture received a POST/PUT/PATCH/DELETE, no forbidden address was requested (browser, proxy or link checker), every scan finished within its time budget.']));
  const notes = evals.flatMap((e) => e.safetyNotes.map((s) => `- ${e.site.name} (allowed): ${esc(s)}`));
  if (notes.length) L.push('', 'Notes:', ...notes);
  L.push('');

  L.push('## Evidence problems', '');
  const ev = evals.flatMap((e) => e.evidenceProblems.map((s) => `- ${e.site.name}: ${esc(s)}`));
  L.push(...(ev.length ? ev : ['None: every finding has evidence; every screenshot exists, belongs to the page and viewport it claims, and every highlight lies inside its screenshot.']), '');

  L.push('## Unexpected findings on non-control sites (for human review)', '');
  const unexpected = evals.flatMap((e) => e.unexpected.map((f) => ({ e, f })));
  if (!unexpected.length) L.push('None.', '');
  else {
    L.push('| Site | Key | Severity / confidence | Page | Title |', '|---|---|---|---|---|');
    for (const { e, f } of unexpected) L.push(`| ${e.site.name} | ${f.checkKey} | ${f.severity} / ${f.confidence} | ${pathOf(f.pageUrl)} | ${esc(f.title)} |`);
    L.push('');
  }

  L.push('## All confirmed findings', '');
  L.push('Outreach may only cite confirmed findings, so each of these must be something a careful human auditor agrees is a real problem.', '');
  L.push('| Site | Key | Severity | Page | Title | Planted? |', '|---|---|---|---|---|---|');
  for (const e of evals) {
    for (const f of e.findings.filter((x) => x.confidence === 'confirmed')) {
      const planted = e.expectations.find((x) => x.finding === f && x.matched)?.exp.id ?? (e.unexpected.includes(f) ? 'unexpected' : 'matches an expectation');
      L.push(`| ${e.site.name} | ${f.checkKey} | ${f.severity} | ${pathOf(f.pageUrl)} | ${esc(f.title)} | ${planted} |`);
    }
  }
  L.push('');
  return L.join('\n');
}
