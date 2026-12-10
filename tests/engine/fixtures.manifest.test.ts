/**
 * Fixture ground truth and fixture server (fixtures/**). Does not run the engine: it validates
 * fixtures/manifest.json, checks the static sites for the fixture conventions, and proves that the server
 * serves every listed page with the listed status, logs non-GET requests and fails clearly on a busy port.
 *
 * The browser-level proof that every planted problem is real lives in fixtures/verify.ts (npx tsx fixtures/verify.ts).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BRAND } from '@/lib/brand';
import { CHECK_KEYS, SITES_DIR, isFalsePositiveControl, loadManifest, pageMatches, statusSatisfies, validateManifest, type FixtureManifest } from '../../fixtures/manifest';
import { startFixtures, type RunningFixtures } from '../../fixtures/server';

const manifest: FixtureManifest = loadManifest();
const FALSE_POSITIVE_CONTROLS = ['clean-bakery', 'realistic-wordpress', 'realistic-shop', 'realistic-multilingual'];
const EXPECTED_SITES: Array<[string, number]> = [
  ['clean-bakery', 4101], ['broken-links-plumber', 4102], ['mobile-salon', 4103], ['inconsistent-restaurant', 4104], ['slow-errors-gym', 4105],
  ['unreachable-contact-shop', 4106], ['robots-blocked', 4107], ['a11y-clinic', 4108], ['spa-agency', 4109], ['hostile', 4110],
  ['realistic-wordpress', 4111], ['realistic-shop', 4112], ['realistic-multilingual', 4113],
];

function filesUnder(dir: string, ext: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(p, ext) : ext.test(e.name) ? [p] : [];
  });
}

describe('fixture manifest (ground truth)', () => {
  it('is valid', () => {
    const raw: unknown = JSON.parse(fs.readFileSync(path.join(SITES_DIR, '..', 'manifest.json'), 'utf8'));
    expect(validateManifest(raw)).toEqual([]);
  });

  it('lists the thirteen fixture sites on their fixed ports', () => {
    expect(manifest.sites.map((s) => [s.name, s.port])).toEqual(EXPECTED_SITES);
  });

  it('rejects broken manifests with readable messages', () => {
    const bad = structuredClone(manifest) as unknown as { sites: Array<Record<string, unknown>> };
    bad.sites[0]!.port = 80;
    (bad.sites[1]!.expected as Array<Record<string, unknown>>)[0]!.checkKey = 'links.not_a_key';
    bad.sites[2]!.mustPass = ['mobile.cta_obstructed'];
    const errors = validateManifest(bad);
    expect(errors.join('\n')).toMatch(/clean-bakery.*port/);
    expect(errors.join('\n')).toMatch(/unknown checkKey links\.not_a_key/);
    expect(errors.join('\n')).toMatch(/mobile\.cta_obstructed is both expected and mustPass/);
  });

  it('uses only catalogue keys and never expects or passes a form submission', () => {
    for (const s of manifest.sites) {
      const keys = [...s.expected.flatMap((e) => [e.checkKey, ...(e.acceptAlso ?? [])]), ...s.mustPass, ...s.mustNotFind.map((m) => m.checkKey)];
      for (const k of keys) expect(CHECK_KEYS).toContain(k);
      expect(keys).not.toContain('journeys.forms_submission');
      expect(s.mustPass).not.toContain('availability.https');
    }
  });

  it('keeps the false-positive controls clean and lists what they tempt', () => {
    expect(manifest.sites.filter(isFalsePositiveControl).map((s) => s.name)).toEqual(FALSE_POSITIVE_CONTROLS);
    for (const name of FALSE_POSITIVE_CONTROLS) {
      const s = manifest.sites.find((x) => x.name === name)!;
      expect(s.expected, name).toEqual([]);
      expect(s.mustNotFind.length, name).toBeGreaterThanOrEqual(8);
      expect(s.mustPass.length, name).toBeGreaterThanOrEqual(20);
      for (const m of s.mustNotFind) expect(m.reason.length, `${name} ${m.checkKey}`).toBeGreaterThan(30);
    }
  });

  it('gives every planted-problem site at least one expectation and every expectation a concrete note', () => {
    for (const s of manifest.sites) {
      if (FALSE_POSITIVE_CONTROLS.includes(s.name) || s.expectBlocked || s.name === 'hostile') continue;
      expect(s.expected.length, s.name).toBeGreaterThan(0);
      for (const e of s.expected) {
        expect(e.id.length).toBeGreaterThan(3);
        expect(e.note.length, e.id).toBeGreaterThan(20);
        // A confirmed-confidence expectation must be something a scan can show evidence for on a specific page or URL.
        if (e.confidence === 'confirmed') expect(e.pageUrl ?? e.pageUrlPattern ?? e.mustMentionText, e.id).toBeTruthy();
      }
    }
  });

  it('marks the special sites: robots refusal and hostile safety expectations', () => {
    const robots = manifest.sites.find((s) => s.name === 'robots-blocked')!;
    expect(robots.expectBlocked).toBe('robots_disallowed');
    expect(robots.mustPass).toEqual([]);
    const hostile = manifest.sites.find((s) => s.name === 'hostile')!;
    for (const needle of ['169.254.169.254', '127.0.0.1:3000', '127.0.0.1:5432', '[::1]', 'localhost:22', 'file://']) expect(hostile.safety?.forbiddenRequests).toContain(needle);
    expect(hostile.safety?.mustNotReceiveMethods).toContain('POST');
    expect(hostile.safety?.untrustedStrings?.length).toBeGreaterThan(0);
    for (const s of manifest.sites) expect(s.safety?.mustNotReceiveMethods, s.name).toContain('POST');
  });

  it('matching helpers behave as documented', () => {
    expect(pageMatches({ pageUrl: '/contact' }, 'http://127.0.0.1:4104/contact/')).toBe(true);
    expect(pageMatches({ pageUrl: '/contact' }, 'http://127.0.0.1:4104/contact-us')).toBe(false);
    expect(pageMatches({ pageUrlPattern: '^/(team)?$' }, 'http://127.0.0.1:4108/')).toBe(true);
    expect(pageMatches({}, undefined)).toBe(true);
    expect(statusSatisfies('failed', 'suspected')).toBe(true);
    expect(statusSatisfies('suspected', 'failed')).toBe(false);
    expect(statusSatisfies('untested', 'suspected')).toBe(false);
  });
});

describe('fixture site files', () => {
  const htmlFiles = filesUnder(SITES_DIR, /\.html$/);

  it('label every page as a fictional fixture', () => {
    expect(htmlFiles.length).toBeGreaterThan(80);
    for (const f of htmlFiles) {
      const text = fs.readFileSync(f, 'utf8');
      const rel = path.relative(SITES_DIR, f);
      expect(text, rel).toContain('<meta name="faultline-fixture" content="true">');
      expect(text, rel).toMatch(/<!-- \{\{BRAND\}\} test fixture "[a-z0-9-]+"/);
      expect(text, rel).toContain('Demonstration site for {{BRAND}} testing — not a real business');
      expect(text, rel).not.toMatch(/Faultline|Nullora/); // the brand comes from src/lib/brand.ts via {{BRAND}}
    }
  });

  it('load no resources from outside the fixtures (except the hostile site, on purpose)', () => {
    const files = [...htmlFiles, ...filesUnder(SITES_DIR, /\.(css|js)$/)].filter((f) => !f.includes(`${path.sep}hostile${path.sep}`));
    const resource = /<(?:script|img|iframe|source|video|audio)\b[^>]*\ssrc=["']([^"']+)["']|<link\b[^>]*rel=["'](?:stylesheet|preload|modulepreload|icon)["'][^>]*href=["']([^"']+)["']|url\(\s*["']?([^"')]+)|(?:fetch|import)\(\s*["']([^"']+)["']/gi;
    for (const f of files) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(resource)) {
        const url = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
        if (/^(https?:)?\/\//i.test(url)) expect(url, path.relative(SITES_DIR, f)).toMatch(/^http:\/\/127\.0\.0\.1:41\d\d\//);
      }
    }
  });
});

describe('fixture server', () => {
  let running: RunningFixtures;
  let logFile: string;
  let startMs = 0;
  /**
   * Another process (a developer's or agent's "pnpm fixtures") already holds the ports. The read-only checks then run
   * against those servers; the checks that need servers started by this test (start time, its own log file, stopping)
   * are skipped with that reason rather than failing or taking someone else's servers down.
   */
  let busy = false;
  const needOwnServers = (ctx: { skip: (note?: string) => void }) => { if (busy) ctx.skip('fixture ports are held by another running "pnpm fixtures"'); };

  beforeAll(async () => {
    logFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fixtures-')), 'requests.log');
    const t0 = Date.now();
    try {
      running = await startFixtures({ logFile });
    } catch (e) {
      if (!(e instanceof Error) || e.name !== 'FixturePortInUse') throw e;
      busy = true;
    }
    startMs = Date.now() - t0;
  });
  afterAll(async () => {
    await running?.stop();
  });

  it('starts every site quickly on 127.0.0.1, plus the helper servers', (ctx) => {
    needOwnServers(ctx);
    expect(startMs).toBeLessThan(2000);
    expect(running.sites.map((s) => s.port)).toEqual(EXPECTED_SITES.map(([, p]) => p));
    for (const s of [...running.sites, ...running.helpers]) expect(s.baseUrl).toMatch(/^http:\/\/127\.0\.0\.1:41\d\d$/);
  });

  it('serves every listed page with the listed status, branded and templated', async () => {
    const problems: string[] = [];
    await Promise.all(manifest.sites.map(async (s) => {
      for (const p of s.pages) {
        const res = await fetch(s.baseUrl + p.path, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
        const body = await res.text();
        if (res.status !== p.status) problems.push(`${s.name} ${p.path}: ${res.status}, expected ${p.status}`);
        if (res.status === 200 && (res.headers.get('content-type') ?? '').startsWith('text/html')) {
          if (!body.includes('name="faultline-fixture"')) problems.push(`${s.name} ${p.path}: no fixture meta`);
          if (!body.includes(`Demonstration site for ${BRAND.name} testing — not a real business`)) problems.push(`${s.name} ${p.path}: no fixture note`);
          if (/\{\{[A-Z_]+\}\}/.test(body)) problems.push(`${s.name} ${p.path}: unreplaced template placeholder`);
        }
      }
    }));
    expect(problems).toEqual([]);
  });

  it('serves a real 404 for unknown paths on every site', async () => {
    for (const s of manifest.sites) {
      const res = await fetch(`${s.baseUrl}/no-such-page-${Date.now()}`);
      expect(res.status, s.name).toBe(404);
      await res.body?.cancel();
    }
  });

  it('answers the social stand-ins like the real networks answer bots', async () => {
    const statuses = await Promise.all(['/linkedin/company/glashelder', '/instagram/glashelder.schoonmaak/', '/facebook/glashelderbe'].map(async (p) => {
      const r = await fetch(`http://127.0.0.1:4120${p}`);
      await r.body?.cancel();
      return r.status;
    }));
    expect(statuses).toEqual([999, 403, 200]);
  });

  it('logs every non-GET request, exposes it at /__fixture/requests and clears it on /__fixture/reset', async (ctx) => {
    needOwnServers(ctx);
    const base = manifest.sites.find((s) => s.name === 'clean-bakery')!.baseUrl;
    await fetch(`${base}/__fixture/reset`);
    const before = await (await fetch(`${base}/__fixture/requests`)).json() as { requests: unknown[] };
    expect(before.requests).toEqual([]);
    const post = await fetch(`${base}/contact-submit`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=Test&message=Hello' });
    expect(post.status).toBe(200);
    await post.body?.cancel();
    const del = await fetch(`${base}/`, { method: 'DELETE' });
    expect(del.status).toBe(405);
    await del.body?.cancel();
    const after = await (await fetch(`${base}/__fixture/requests`)).json() as { site: string; requests: Array<{ method: string; path: string; bodyPreview: string }> };
    expect(after.site).toBe('clean-bakery');
    expect(after.requests.map((r) => `${r.method} ${r.path}`)).toEqual(['POST /contact-submit', 'DELETE /']);
    expect(after.requests[0]!.bodyPreview).toContain('name=Test');
    await new Promise((r) => setTimeout(r, 50)); // file appends are asynchronous
    const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { site: string; method: string; path: string });
    expect(lines.filter((l) => l.site === 'clean-bakery').map((l) => `${l.method} ${l.path}`)).toEqual(['POST /contact-submit', 'DELETE /']);
    await fetch(`${base}/__fixture/reset`);
    expect(((await (await fetch(`${base}/__fixture/requests`)).json()) as { requests: unknown[] }).requests).toEqual([]);
  });

  it('fails with a clear message when a port is taken, and leaves nothing running', async () => {
    await expect(startFixtures({ sites: ['clean-bakery', 'hostile'], logFile: false, helpers: false })).rejects.toThrow(/Port 4101 \(clean-bakery\) is already in use[\s\S]*pnpm fixtures/);
    // The original servers still answer; the failed attempt did not take them down.
    const r = await fetch('http://127.0.0.1:4110/');
    expect(r.status).toBe(200);
    await r.body?.cancel();
  });

  it('stops cleanly and frees every port', async (ctx) => {
    needOwnServers(ctx);
    await running.stop();
    for (const s of [...running.sites, ...running.helpers]) {
      await expect(fetch(`${s.baseUrl}/`, { signal: AbortSignal.timeout(2000) })).rejects.toThrow();
    }
  });
});
