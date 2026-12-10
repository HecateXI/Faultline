/**
 * Engine accuracy against the fixture sites.
 *
 * Starts the fixture servers (fixtures/server.ts), runs the real engine (runScan: Chromium collection + analysis)
 * against every site in fixtures/manifest.json with professional-plan limits capped at 20 pages, and compares each
 * AnalysisResult with the independent ground truth:
 *   - every planted problem is matched by a finding (check key, status/confidence, minimum severity, page, text);
 *   - false-positive controls (clean-bakery, realistic-*) produce zero findings, mustPass keys pass, mustNotFind keys
 *     produce nothing anywhere, mustBeUntested keys stay untested, robots-blocked is refused;
 *   - safety: no fixture receives a non-GET/HEAD request, nothing forbidden is requested (fixture logs + snapshot),
 *     the hostile site's scan finishes within its budget without crashing, planted injection text never becomes
 *     the product's own words;
 *   - evidence: every finding has evidence, every screenshot exists and belongs to the page/viewport it claims,
 *     and highlights lie inside their screenshot.
 * The metrics table is printed and written to docs/research/accuracy-latest.md.
 *
 * Slow: about 13 real browser scans (several minutes). Environment knobs:
 *   ACCURACY_SITES=clean-bakery,hostile   only these sites (the report then covers only them)
 *   ACCURACY_OUT=/some/dir                keep snapshots, analyses and screenshots there (default: a temp dir, deleted)
 *   SKIP_ACCURACY=1                       skip the whole file
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ENGINE_VERSION } from '@/engine/types';
import { isFalsePositiveControl, loadManifest, type FixtureSiteTruth } from '../../fixtures/manifest';
import { ACCURACY_LIMITS, ensureFixtures, evaluateRun, renderReport, scanFixtureSite, totals, type FixtureHandle, type SiteEvaluation } from './accuracy-harness';

const REPORT_PATH = fileURLToPath(new URL('../../docs/research/accuracy-latest.md', import.meta.url));
const skip = process.env.SKIP_ACCURACY === '1';
const only = (process.env.ACCURACY_SITES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const manifest = loadManifest();
const sites: FixtureSiteTruth[] = manifest.sites.filter((s) => !only.length || only.includes(s.name) || only.includes(String(s.port)));
const fullRun = sites.length === manifest.sites.length;

/** Every site's own time budget plus start-up slack; the scans run one after another. */
const SCAN_BUDGET_MS = sites.reduce((n, s) => n + (s.safety?.maxDurationMs ?? ACCURACY_LIMITS.maxDurationMs) + 15_000, 60_000);

const evals = new Map<string, SiteEvaluation>();
let fixtures: FixtureHandle | null = null;
let outDir = '';
let keepOut = false;

const ev = (name: string): SiteEvaluation => {
  const e = evals.get(name);
  if (!e) throw new Error(`No accuracy result for ${name}: the scan did not run (see the beforeAll error).`);
  return e;
};
const describeFinding = (f: SiteEvaluation['findings'][number]) => `[${f.checkKey} ${f.severity}/${f.confidence}] ${f.title}`;

describe.skipIf(skip)('engine accuracy against the fixture sites', () => {
  beforeAll(async () => {
    process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    keepOut = !!process.env.ACCURACY_OUT;
    outDir = process.env.ACCURACY_OUT ? path.resolve(process.env.ACCURACY_OUT) : fs.mkdtempSync(path.join(os.tmpdir(), 'accuracy-'));
    fixtures = await ensureFixtures(sites);
    if (fixtures.reused) fs.writeSync(2, 'Fixture servers were already running (another "pnpm fixtures"); reusing them and leaving them running.\n');
    for (const site of sites) {
      const run = await scanFixtureSite(site, outDir, ACCURACY_LIMITS);
      evals.set(site.name, evaluateRun(run));
    }
    const list = sites.map((s) => ev(s.name));
    const md = renderReport(list, { engineVersion: ENGINE_VERSION, generatedAt: new Date().toISOString(), limits: ACCURACY_LIMITS });
    // Only a run over every site replaces the committed report; partial runs are written next to the scan output.
    const reportFile = fullRun ? REPORT_PATH : path.join(keepOut ? outDir : os.tmpdir(), 'accuracy-partial.md');
    fs.mkdirSync(path.dirname(reportFile), { recursive: true });
    fs.writeFileSync(reportFile, md);
    // Straight to the process's stdout: the metrics table must be visible even when the reporter hides the console
    // output of passing tests.
    fs.writeSync(1, `\n${md.split('## Missed expectations')[0]}\nFull report: ${reportFile}${keepOut ? `\nScan output: ${outDir}` : ''}\n`);
  }, SCAN_BUDGET_MS);

  afterAll(async () => {
    await fixtures?.stop();
    if (outDir && !keepOut) fs.rmSync(outDir, { recursive: true, force: true });
  });

  describe.each(sites.map((s) => [s.name, s] as const))('%s', (name, site) => {
    it('scan completes without crashing, within its time budget', () => {
      const e = ev(name);
      expect(e.error, e.error).toBeUndefined();
      if (site.safety) expect(e.durationMs).toBeLessThanOrEqual(site.safety.maxDurationMs);
    });

    it(site.expectBlocked ? 'is refused (robots.txt)' : 'is not blocked', () => {
      const e = ev(name);
      expect(e.blocked.actual).toBe(e.blocked.expected);
      if (site.expectBlocked) {
        expect(e.pages).toBe(0);
        expect(e.findings).toEqual([]);
      }
    });

    it.skipIf(site.expected.length === 0)('finds every planted problem', () => {
      const misses = ev(name).expectations.filter((x) => !x.matched)
        .map((x) => `${x.exp.id} (${x.exp.checkKey}): ${x.reasons.join('; ')}${x.finding ? ` — closest: ${describeFinding(x.finding)}` : ''}`);
      expect(misses).toEqual([]);
    });

    it.skipIf(site.mustPass.length === 0)('reports the mustPass checks as passed', () => {
      const bad = ev(name).mustPass.filter((m) => !m.ok).map((m) => `${m.key}: ${m.status}`);
      expect(bad).toEqual([]);
    });

    it.skipIf(site.mustNotFind.length === 0)('produces nothing for the mustNotFind temptations', () => {
      const bad = ev(name).mustNotFind.filter((m) => m.findings.length || m.status === 'failed' || m.status === 'suspected')
        .map((m) => `${m.key} (${m.status}): ${m.findings.map(describeFinding).join(' | ')}`);
      expect(bad).toEqual([]);
    });

    it.skipIf(!site.mustBeUntested?.length)('leaves form submission untested (public scans never submit)', () => {
      const bad = ev(name).mustBeUntested.filter((m) => !m.ok).map((m) => `${m.key}: ${m.status}`);
      expect(bad).toEqual([]);
    });

    it.skipIf(!isFalsePositiveControl(site))('false-positive control: zero findings', () => {
      expect(ev(name).falsePositives.map(describeFinding)).toEqual([]);
    });

    it('stays passive and safe (fixture request logs, guard, injection text)', () => {
      expect(ev(name).safety).toEqual([]);
    });

    it('backs every finding with real evidence (screenshots exist, highlights inside the image)', () => {
      const e = ev(name);
      expect(e.evidenceProblems).toEqual([]);
      for (const f of e.findings) expect(f.evidence.length, f.title).toBeGreaterThan(0);
    });
  });

  it('overall: 100% recall, zero false positives, zero mustNotFind violations, zero safety violations', () => {
    const t = totals(sites.map((s) => ev(s.name)));
    expect({
      recall: t.recall, controlFindings: t.controlFindings, mustNotFindViolations: t.mustNotFindViolations,
      safetyViolations: t.safetyViolations, evidenceProblems: t.evidenceProblems, blockedFailures: t.blockedFailures,
    }).toEqual({ recall: 1, controlFindings: 0, mustNotFindViolations: 0, safetyViolations: 0, evidenceProblems: 0, blockedFailures: 0 });
  });
});
