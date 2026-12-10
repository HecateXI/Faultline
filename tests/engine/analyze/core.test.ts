import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckResult, FindingDraft, SiteSnapshot } from '@/engine/types';
import {
  analyzeSite, CATEGORY_WEIGHTS, CHECK_CATALOG, CHECK_KEYS, checkDeduction, computeScore, DETECTORS, fingerprint, rankFindings,
} from '@/engine/analyze';
import { sha256Hex } from '@/engine/analyze/util';
import { cleanSite, clone, control, link, linkCheck, page, pageAt, site, url } from './factory';
import { analyze, check, findingsOf, only } from './helpers';

const TASK_KEYS = `availability.site_reachable availability.pages_load availability.https
links.internal_broken links.external_broken links.dead_controls links.anchor_missing links.contact_links_valid images.broken
journeys.contact_reachable journeys.contact_method_present journeys.primary_cta_works journeys.forms_submission journeys.form_integrity
mobile.viewport_meta mobile.horizontal_overflow mobile.cta_obstructed layout.cta_obstructed mobile.tap_targets mobile.text_size
performance.page_load performance.server_response performance.page_weight
consistency.phone consistency.email consistency.address consistency.opening_hours consistency.prices consistency.copyright_year consistency.placeholder_content
a11y.images_alt a11y.contrast a11y.form_labels a11y.document a11y.other
errors.visible_error_text errors.console_errors errors.failed_requests errors.mixed_content`.split(/\s+/);

describe('check catalogue', () => {
  it('covers exactly the shared check-key vocabulary', () => {
    expect([...CHECK_KEYS].sort()).toEqual([...TASK_KEYS].sort());
  });
  it.each(TASK_KEYS)('%s has a plain-language description, method and limitations', (key) => {
    const e = CHECK_CATALOG[key as keyof typeof CHECK_CATALOG];
    expect(e.title.length).toBeGreaterThan(5);
    expect(e.description.length).toBeGreaterThan(20);
    expect(e.howTested.length).toBeGreaterThan(20);
    expect(e.limitations.length).toBeGreaterThan(10);
    expect(e.weight).toBeGreaterThanOrEqual(1);
    expect(e.weight).toBeLessThanOrEqual(5);
    expect(Object.keys(CATEGORY_WEIGHTS)).toContain(e.category);
  });
  it('category weights sum to 100', () => {
    expect(Object.values(CATEGORY_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('exports one detector per area', () => {
    expect(DETECTORS.map((d) => d.id)).toEqual(['availability', 'links', 'images', 'journeys', 'mobile', 'performance', 'consistency', 'accessibility', 'errors']);
  });
});

describe('fingerprint', () => {
  it('pure-JS sha256 matches node:crypto', () => {
    for (const s of ['', 'abc', 'links.internal_broken\u001f/menu', 'ünïcødé ✓ 𝄞', 'x'.repeat(1000)]) {
      expect(sha256Hex(s)).toBe(createHash('sha256').update(s, 'utf8').digest('hex'));
    }
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('is the first 24 hex chars of sha256 over normalized parts', () => {
    const fp = fingerprint(['links.internal_broken', '/Menu ']);
    expect(fp).toBe(createHash('sha256').update('links.internal_broken\u001f/menu').digest('hex').slice(0, 24));
    expect(fingerprint(['LINKS.internal_broken', '  /menu'])).toBe(fp);
    expect(fingerprint(['links.internal_broken', '/menu2'])).not.toBe(fp);
    expect(fingerprint(['a b', 'c'])).not.toBe(fingerprint(['a', 'b c']));
  });
});

describe('clean site (false-positive control)', () => {
  it('passes every applicable check with zero findings', () => {
    const r = analyze(cleanSite());
    expect(r.findings).toEqual([]);
    const notPassed = r.checks.filter((c) => c.status !== 'passed').map((c) => `${c.key}:${c.status}`);
    expect(notPassed).toEqual(['links.anchor_missing:not_applicable', 'journeys.forms_submission:untested']);
    expect(r.score.score).toBe(100);
    expect(r.score.categories.every((c) => c.score === 100)).toBe(true);
    expect(r.stats).toMatchObject({ pagesVisited: 4, findings: 0, checksFailed: 0, checksUntested: 1, durationMs: 90_000 });
  });
  it('is deterministic: same snapshot twice gives deep-equal results', () => {
    const s = cleanSite();
    expect(analyzeSite(s)).toEqual(analyzeSite(s));
    const broken = brokenSite();
    expect(analyzeSite(broken)).toEqual(analyzeSite(clone(broken)));
    expect(JSON.stringify(analyzeSite(broken))).toBe(JSON.stringify(analyzeSite(broken)));
  });
  afterEach(() => vi.restoreAllMocks());
  it('never reads the clock or randomness', () => {
    vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('clock used'); });
    vi.spyOn(Math, 'random').mockImplementation(() => { throw new Error('random used'); });
    expect(() => analyzeSite(brokenSite())).not.toThrow();
    expect(analyzeSite(brokenSite()).findings.length).toBeGreaterThan(0);
  });
  it('forms are never reported as tested: forms_submission is always untested', () => {
    const r = analyze(cleanSite());
    const c = check(r, 'journeys.forms_submission');
    expect(c.status).toBe('untested');
    expect(c.summary).toMatch(/1 form found/);
    expect(c.summary).toMatch(/authorized journey tests/);
  });
});

/** A site with one confirmed critical problem (CTA to a 404) and a few smaller ones. */
function brokenSite(): SiteSnapshot {
  const s = cleanSite();
  const home = pageAt(s, '/');
  home.links.push(link('/old-team', { text: 'Our team', selector: 'main a.team' }));
  for (const v of Object.values(home.views)) {
    v!.interactive.push(control({ text: 'Book a tasting', selector: 'a.book', href: url('/book-tasting'), purpose: 'booking', isPrimaryCta: true }));
  }
  s.linkChecks.push(linkCheck('/old-team', { status: 404, ok: false }), linkCheck('/book-tasting', { status: 404, ok: false }));
  return s;
}

describe('blocked snapshots', () => {
  it.each(['robots_disallowed', 'opted_out', 'bot_protection', 'forbidden_target'] as const)('%s: one untested check, zero findings, no score', (reason) => {
    const s = site([], { blocked: { reason, detail: 'blocked for a test' } });
    const r = analyze(s);
    expect(r.checks).toHaveLength(1);
    expect(r.checks[0]).toMatchObject({ key: 'availability.site_reachable', status: 'untested' });
    expect(r.checks[0]!.details).toMatchObject({ blockedReason: reason });
    expect(r.findings).toEqual([]);
    expect(r.score.score).toBeNull();
    expect(r.score.categories.every((c) => c.score === null)).toBe(true);
    expect(r.stats).toMatchObject({ findings: 0, checksRun: 1, checksUntested: 1 });
  });
  it('unreachable: site_reachable failed with one critical confirmed finding backed by http evidence', () => {
    const s = site([], { blocked: { reason: 'unreachable', detail: 'getaddrinfo ENOTFOUND clean-bakery.test' } });
    const r = analyze(s);
    expect(r.checks).toHaveLength(1);
    expect(r.checks[0]).toMatchObject({ key: 'availability.site_reachable', status: 'failed' });
    const f = only(r, 'availability.site_reachable');
    expect(f).toMatchObject({ severity: 'critical', confidence: 'confirmed', rank: 0 });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', url: url('/'), status: null, error: expect.stringContaining('ENOTFOUND') });
    expect(r.score.score).toBeNull();
  });
});

describe('untested semantics', () => {
  it('no mobile view: every mobile check is untested and the mobile category has no score', () => {
    const s = cleanSite();
    for (const p of s.pages) delete p.views.mobile;
    const r = analyze(s);
    for (const k of ['mobile.viewport_meta', 'mobile.horizontal_overflow', 'mobile.cta_obstructed', 'mobile.tap_targets', 'mobile.text_size']) {
      expect(check(r, k).status, k).toBe('untested');
    }
    const mobile = r.score.categories.find((c) => c.category === 'mobile')!;
    expect(mobile.score).toBeNull();
    expect(mobile.counts.untested).toBe(5);
    expect(r.score.score).toBe(100); // untested never counts against the site
    expect(r.score.untestedChecks).toBe(6);
  });
  it('accessibility not run: all a11y checks untested, category excluded', () => {
    const s = cleanSite();
    for (const p of s.pages) for (const v of Object.values(p.views)) v!.a11y = null;
    const r = analyze(s);
    expect(r.checks.filter((c) => c.key.startsWith('a11y.')).map((c) => c.status)).toEqual(Array(5).fill('untested'));
    expect(r.score.categories.find((c) => c.category === 'accessibility')!.score).toBeNull();
  });
  it('no rendered views at all: view-based checks untested, never passed', () => {
    const s = cleanSite();
    for (const p of s.pages) p.views = {};
    const r = analyze(s);
    for (const k of ['layout.cta_obstructed', 'errors.visible_error_text', 'errors.console_errors', 'errors.failed_requests', 'performance.page_load', 'links.dead_controls', 'journeys.primary_cta_works']) {
      expect(check(r, k).status, k).toBe('untested');
    }
  });
  it('a start page that cannot be opened (without a blocked flag) fails reachability and leaves the score empty', () => {
    const s = site([page('/', { status: null, navError: 'net::ERR_NAME_NOT_RESOLVED', views: {} })]);
    const r = analyze(s);
    expect(check(r, 'availability.site_reachable').status).toBe('failed');
    expect(only(r, 'availability.site_reachable').severity).toBe('critical');
    expect(r.score.score).toBeNull();
    expect(r.findings).toHaveLength(1);
  });
});

const chk = (key: string, status: CheckResult['status'], weight = 3, category: CheckResult['category'] = 'navigation'): CheckResult =>
  ({ key, category, title: key, status, summary: '', weight });
const draft = (o: Partial<FindingDraft>): FindingDraft => ({
  checkKey: 'links.internal_broken', category: 'navigation', fingerprintParts: ['x', o.title ?? 't'], severity: 'medium', confidence: 'confirmed', title: 't',
  explanation: 'e', impact: 'i', recommendation: 'r', difficulty: 'easy', evidence: [{ kind: 'text', label: 'l', value: 'v' }], reproSteps: ['s'], affectedCount: 1, ...o,
});

describe('scoring', () => {
  it.each([
    ['failed', 3, 'critical', 40], ['failed', 3, 'high', 25], ['failed', 3, 'medium', 12], ['failed', 3, 'low', 5],
    ['suspected', 3, 'high', 13], ['failed', 5, 'critical', 50], ['failed', 5, 'high', 42], ['failed', 1, 'low', 2], ['passed', 5, 'critical', 0], ['untested', 5, 'critical', 0],
  ] as const)('%s check, weight %i, worst %s deducts %i', (status, weight, sev, points) => {
    expect(checkDeduction({ status, weight }, sev)).toBe(points);
  });
  it('category score = 100 - deductions, floored at 0, with every deduction traceable', () => {
    const checks = [chk('links.internal_broken', 'failed', 4), chk('links.external_broken', 'suspected', 2), chk('images.broken', 'passed', 3), chk('links.anchor_missing', 'untested', 1)];
    const findings = [draft({ checkKey: 'links.internal_broken', severity: 'high' }), draft({ checkKey: 'links.external_broken', severity: 'low', confidence: 'suspected' })];
    const nav = computeScore(checks, findings).categories.find((c) => c.category === 'navigation')!;
    expect(nav.deductions).toEqual([
      { checkKey: 'links.internal_broken', title: 'links.internal_broken', points: 33, status: 'failed' },
      { checkKey: 'links.external_broken', title: 'links.external_broken', points: 2, status: 'suspected' },
    ]);
    expect(nav.score).toBe(65);
    expect(nav.counts).toEqual({ passed: 1, failed: 1, suspected: 1, untested: 1, not_applicable: 0 });
    const many = Array.from({ length: 5 }, (_, i) => chk(`k${i}`, 'failed', 5));
    expect(computeScore(many, many.map((c) => draft({ checkKey: c.key, severity: 'critical' }))).categories.find((c) => c.category === 'navigation')!.score).toBe(0);
  });
  it('categories with nothing tested are null and excluded from the weighted mean', () => {
    const checks = [
      chk('a', 'passed', 3, 'availability'), chk('b', 'passed', 3, 'availability'), chk('c', 'failed', 3, 'journeys'), chk('d', 'passed', 3, 'journeys'),
      chk('e', 'passed', 3, 'errors'), chk('f', 'passed', 3, 'errors'), chk('g', 'untested', 3, 'mobile'), chk('h', 'not_applicable', 3, 'performance'),
    ];
    const s = computeScore(checks, [draft({ checkKey: 'c', category: 'journeys', severity: 'medium', confidence: 'suspected' })]);
    expect(s.categories.find((c) => c.category === 'mobile')!.score).toBeNull();
    expect(s.categories.find((c) => c.category === 'performance')!.score).toBeNull();
    expect(s.categories.find((c) => c.category === 'journeys')!.score).toBe(88);
    expect(s.score).toBe(Math.round((100 * 18 + 88 * 22 + 100 * 10) / 50));
    expect(s.testedChecks).toBe(6);
    expect(s.untestedChecks).toBe(1);
    expect(s.method).toMatch(/capped at 59/);
  });
  it('no overall score with fewer than 3 categories or fewer than 6 tested checks', () => {
    expect(computeScore([chk('a', 'passed', 3, 'availability'), chk('b', 'passed', 3, 'journeys'), chk('c', 'passed', 3, 'errors')]).score).toBeNull();
    const twoCats = Array.from({ length: 8 }, (_, i) => chk(`k${i}`, 'passed', 3, i % 2 ? 'availability' : 'journeys'));
    expect(computeScore(twoCats).score).toBeNull();
  });
  it('caps the overall score at 59 for a confirmed critical and 79 for a confirmed high, not for suspected ones', () => {
    const checks = [...Array.from({ length: 6 }, (_, i) => chk(`p${i}`, 'passed', 3, (['availability', 'journeys', 'errors'] as const)[i % 3])), chk('x', 'failed', 1, 'accessibility')];
    const base = (sev: FindingDraft['severity'], confidence: FindingDraft['confidence']) => computeScore(checks, [draft({ checkKey: 'x', category: 'accessibility', severity: sev, confidence })]).score;
    expect(base('low', 'confirmed')).toBeGreaterThan(79);
    expect(base('critical', 'confirmed')).toBe(59);
    expect(base('high', 'confirmed')).toBe(79);
    expect(base('critical', 'suspected')).toBeGreaterThan(79);
  });
  it('a stored report can be re-scored from its checks alone (worst severities live in check details)', () => {
    for (const s of [cleanSite(), brokenSite()]) {
      const r = analyzeSite(s);
      expect(computeScore(r.checks)).toEqual(r.score);
    }
    const r = analyzeSite(brokenSite());
    expect(check(r, 'journeys.primary_cta_works').details).toMatchObject({ worstSeverity: 'critical', worstConfirmedSeverity: 'critical' });
    // Forged prototype keys in details are ignored, never treated as a severity.
    const forged = r.checks.map((c) => (c.key === 'journeys.primary_cta_works' ? { ...c, details: { worstSeverity: 'toString', worstConfirmedSeverity: '__proto__' } } : c));
    expect(computeScore(forged).score).toBeGreaterThan(59);
  });
  it('real analysis: a CTA leading to a 404 caps the score at 59', () => {
    const r = analyze(brokenSite());
    expect(r.findings[0]).toMatchObject({ checkKey: 'journeys.primary_cta_works', severity: 'critical', confidence: 'confirmed' });
    expect(r.score.score).toBeLessThanOrEqual(59);
    const nav = r.score.categories.find((c) => c.category === 'navigation')!;
    expect(nav.deductions.map((d) => d.checkKey)).toContain('links.internal_broken');
  });
});

describe('ranking', () => {
  it('orders by severity, confidence, category weight, page importance, affected count, then easy fixes', () => {
    const d = [
      draft({ title: 'low', severity: 'low' }),
      draft({ title: 'high-suspected', severity: 'high', confidence: 'suspected' }),
      draft({ title: 'high-navigation', severity: 'high' }),
      draft({ title: 'high-journeys', severity: 'high', checkKey: 'journeys.primary_cta_works', category: 'journeys' }),
      draft({ title: 'critical', severity: 'critical', confidence: 'suspected' }),
      draft({ title: 'medium-other-page', pageUrl: url('/gallery') }),
      draft({ title: 'medium-home', pageUrl: url('/') }),
      draft({ title: 'medium-home-many', pageUrl: url('/'), affectedCount: 5 }),
      draft({ title: 'medium-home-many-hard', pageUrl: url('/'), affectedCount: 5, difficulty: 'hard' }),
    ];
    const ranked = rankFindings(d);
    expect(ranked.map((f) => f.title)).toEqual([
      'critical', 'high-journeys', 'high-navigation', 'high-suspected', 'medium-home-many', 'medium-home-many-hard', 'medium-home', 'medium-other-page', 'low',
    ]);
    expect(ranked.map((f) => f.rank)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(rankFindings([...d].reverse()).map((f) => f.title)).toEqual(ranked.map((f) => f.title));
  });
  it('uses the crawled page type when provided (contact page outranks a gallery page)', () => {
    const d = [draft({ title: 'gallery', pageUrl: url('/p/2') }), draft({ title: 'contact', pageUrl: url('/p/1') })];
    const types: Record<string, 'contact' | 'other'> = { [url('/p/1')]: 'contact', [url('/p/2')]: 'other' };
    expect(rankFindings(d, { pageType: (u) => types[u] ?? null }).map((f) => f.title)).toEqual(['contact', 'gallery']);
  });
});

describe('fingerprint stability across scans', () => {
  it('ignores timestamps, artifact ids, timings, counts and page order', () => {
    const a = brokenSite();
    const b = clone(a);
    b.startedAt = '2027-03-01T08:00:00.000Z';
    b.finishedAt = '2027-03-01T08:03:00.000Z';
    b.pages.reverse();
    for (const p of b.pages) {
      for (const v of Object.values(p.views)) {
        v!.screenshot = { id: `other-${p.url}`, width: 1, height: 1 };
        v!.timings.ttfbMs = 150;
        for (const c of v!.interactive) if (c.elementScreenshot) c.elementScreenshot = { id: `el-${c.selector}-2`, width: 1, height: 1 };
      }
    }
    // The same broken link now also appears on a second page: affectedCount changes, identity does not.
    pageAt(b, '/about').links.push(link('/old-team', { text: 'Meet the team', selector: 'main a.team2' }));
    const fa = analyzeSite(a).findings, fb = analyzeSite(b).findings;
    expect(fb.map((f) => f.fingerprint).sort()).toEqual(fa.map((f) => f.fingerprint).sort());
    const team = (r: ReturnType<typeof analyzeSite>) => findingsOf(r, 'links.internal_broken').find((f) => f.fingerprintParts[1] === '/old-team')!;
    const brokenA = team(analyzeSite(a));
    const brokenB = team(analyzeSite(b));
    expect(brokenB.affectedCount).toBe(2);
    expect(brokenA.affectedCount).toBe(1);
    expect(brokenB.fingerprint).toBe(brokenA.fingerprint);
  });
  it('http -> https moves do not change link fingerprints (path identity)', () => {
    const a = brokenSite();
    const fps = findingsOf(analyzeSite(a), 'links.internal_broken').map((f) => f.fingerprint);
    expect(fps).toContain(fingerprint(['links.internal_broken', '/old-team']));
    // The CTA destination is also a broken link (cross-referenced in its explanation).
    expect(fps).toContain(fingerprint(['links.internal_broken', '/book-tasting']));
    const http = clone(a);
    for (const p of http.pages) { p.url = p.url.replace('https:', 'http:'); p.finalUrl = p.finalUrl.replace('https:', 'http:'); }
    for (const l of http.linkChecks) l.url = l.url.replace('https:', 'http:');
    for (const p of http.pages) for (const l of p.links) l.href = l.href.replace('https://clean', 'http://clean');
    for (const p of http.pages) for (const v of Object.values(p.views)) for (const c of v!.interactive) c.href = c.href?.replace('https://clean', 'http://clean') ?? null;
    http.origin = 'http://clean-bakery.test';
    expect(findingsOf(analyzeSite(http), 'links.internal_broken').map((f) => f.fingerprint).sort()).toEqual([...fps].sort());
  });
});
