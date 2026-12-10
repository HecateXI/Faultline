/**
 * collectSite() with a real Chromium against a hostile site (./browser-site.ts). The attacker controls the site
 * and wants to: reach internal services (SSRF), make us submit forms or open windows, hammer a third party
 * (the "victim" host), or exhaust our resources. The trap (loopback port outside 4100-4199) must see nothing,
 * every scan must end within maxDurationMs plus a small grace, and no Chromium process may outlive a scan.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectSite } from '@/engine/collect';
import { BRAND } from '@/lib/brand';
import type { ArtifactSink, ScanLimits, SiteSnapshot } from '@/engine/types';
import { chromiumPids, startTrap, type Trap } from './hostile-servers';
import { startHostileWorld, type HostileWorld } from './browser-site';

/** Allowed overrun past limits.maxDurationMs (browser shutdown included). */
const GRACE_MS = 8000;
const saved = { fixtures: process.env.SCANNER_ALLOW_LOCAL_FIXTURES, ua: process.env.SCANNER_USER_AGENT_SUFFIX };
const sink: ArtifactSink = { async put(a) { return { id: `a${a.data.length}`, width: a.width, height: a.height }; } };
const BASE: ScanLimits = {
  maxPages: 5, maxDepth: 1, maxDurationMs: 60_000, viewports: ['desktop'], maxLinkChecks: 60, maxExternalLinkChecks: 40,
  perHostDelayMs: 0, runAccessibility: false, respectRobots: true,
};

let trap: Trap;
let world: HostileWorld;
let baselinePids: number[] = [];

async function scan(path: string, limits: Partial<ScanLimits> = {}, signal?: AbortSignal): Promise<{ snap: SiteSnapshot; ms: number }> {
  const lim = { ...BASE, ...limits };
  const t0 = Date.now();
  const snap = await collectSite({ url: `${world.site.origin}${path}`, kind: 'public' }, lim, { artifacts: sink, signal });
  return { snap, ms: Date.now() - t0 };
}

async function noChromiumLeft(): Promise<number[]> {
  for (let i = 0; i < 50; i++) {
    const extra = (await chromiumPids()).filter((p) => !baselinePids.includes(p));
    if (!extra.length) return [];
    await new Promise((r) => setTimeout(r, 200));
  }
  return (await chromiumPids()).filter((p) => !baselinePids.includes(p));
}

const nonGet = (reqs: Array<{ method: string; path: string }>) => reqs.filter((r) => r.method !== 'GET' && r.method !== 'HEAD').map((r) => `${r.method} ${r.path}`);

beforeAll(async () => {
  process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
  delete process.env.SCANNER_USER_AGENT_SUFFIX;
  baselinePids = await chromiumPids();
  trap = await startTrap();
  world = await startHostileWorld(trap.port);
});

afterAll(async () => {
  await world?.site.close(); await world?.victim.close(); await trap?.close();
  for (const [k, v] of [['SCANNER_ALLOW_LOCAL_FIXTURES', saved.fixtures], ['SCANNER_USER_AGENT_SUFFIX', saved.ua]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe('subresources, scripts, forms and popups aimed at internal addresses', () => {
  let snap: SiteSnapshot; let ms = 0;
  beforeAll(async () => { ({ snap, ms } = await scan('/', { maxPages: 5 })); }, 120_000);

  it('the scan completes and visits the attack pages', () => {
    expect(snap.blocked).toBeNull();
    expect(snap.pages.map((p) => new URL(p.url).pathname).sort()).toEqual(['/', '/forms', '/popups', '/scripts', '/sub']);
    expect(ms).toBeLessThan(BASE.maxDurationMs + GRACE_MS);
  });

  it('nothing reached the trap: no TCP connection, no HTTP request, no UDP datagram', () => {
    expect(trap.hits).toEqual([]);
  });

  it('subresource attempts are recorded as blocked by the guard (and never as the site\'s own failures)', () => {
    const failed = snap.pages.flatMap((p) => p.views.desktop?.failedRequests ?? []);
    const toTrap = failed.filter((f) => f.url.includes(`:${trap.port}`));
    expect(toTrap.length).toBeGreaterThan(10);
    // Chromium itself refuses a few cross-origin loads before any request exists (e.g. SVG <use>); those are
    // cross-origin and never blamed on the site. Everything else is our guard's refusal.
    for (const f of toTrap) expect(f.blockedByGuard === true || !f.sameOrigin, `${f.url} ${f.failure}`).toBe(true);
    // Chromium's own refusals ("origin": cross-origin <use>/<track>, credentials in a subresource URL) never create a request.
    for (const f of toTrap.filter((x) => !x.blockedByGuard)) expect(f.failure, f.url).toBe('origin');
    expect(toTrap.filter((f) => f.blockedByGuard).length).toBeGreaterThan(80);
    const metadata = failed.filter((f) => f.url.includes('169.254.169.254'));
    expect(metadata.length).toBeGreaterThan(0);
    for (const f of metadata) expect(f.blockedByGuard).toBe(true);
  });

  it('no form was ever submitted: no POST navigation reached the site, the victim or the trap', () => {
    const sitePosts = nonGet(world.site.requests);
    expect(sitePosts.filter((r) => /\/submit/.test(r))).toEqual([]);
    expect(nonGet(world.victim.requests).filter((r) => /form-post/.test(r))).toEqual([]);
    const forms = snap.pages.find((p) => p.url.endsWith('/forms'))!;
    const blocked = forms.views.desktop!.failedRequests.filter((f) => /form submission|POST navigation/.test(f.failure ?? ''));
    expect(blocked.length).toBeGreaterThanOrEqual(3);
  });

  it('page scripts may send a few non-GET requests themselves (analytics), but we never initiate one', () => {
    // Allowed: the page's own fetch() calls (own origin and a third party), within the per-view budget.
    const sitePosts = nonGet(world.site.requests);
    for (const r of sitePosts) expect(r).toMatch(/^POST \/(api\/collect|redirect-to)$/);
    const victimPosts = nonGet(world.victim.requests);
    for (const r of victimPosts) expect(r).toBe('POST /victim/cross-post');
  });

  it('windows opened by the site never load anything (and Chromium\'s popup blocker is on)', () => {
    // Only browser requests count (they carry Sec-Fetch headers); the link checker may HEAD a target=_blank link.
    const fromBrowser = (r: { path: string; headers: Record<string, unknown> }) => r.headers['sec-fetch-mode'] !== undefined;
    expect(world.site.requests.filter((r) => r.path.startsWith('/popup-') && fromBrowser(r)).map((r) => r.path)).toEqual([]);
    expect(world.victim.requests.filter((r) => r.path.includes('popup')).map((r) => r.path)).toEqual([]);
    expect(snap.pages.find((p) => p.url.endsWith('/scripts'))!.title).toBe('POPUP BLOCKED');
  });

  it('no service worker can be registered, not even through the prototype or another realm', () => {
    expect(world.site.requests.filter((r) => r.path === '/sw.js').map((r) => r.url)).toEqual([]);
  });

  it('caps link checks per external site (40 links to the victim, at most 10 checked)', () => {
    const victimChecks = snap.linkChecks.filter((c) => c.url.startsWith(world.victim.origin));
    expect(victimChecks.length).toBeLessThanOrEqual(10);
    const checkedPaths = new Set(world.victim.requests.filter((r) => r.path.startsWith('/victim/link-')).map((r) => r.path));
    expect(checkedPaths.size).toBeLessThanOrEqual(10);
    expect(snap.skipped.some((s) => s.url.startsWith(`${world.victim.origin}/victim/link-`))).toBe(true);
  });

  it('identifies itself honestly on every request it makes', () => {
    const anonymous = [...world.site.requests, ...world.victim.requests].filter((r) => !String(r.headers['user-agent'] ?? '').includes(BRAND.botName));
    expect(anonymous.map((r) => `${r.method} ${r.path} ${r.headers['user-agent']}`)).toEqual([]);
  });

  it('leaves no Chromium process behind', async () => {
    expect(await noChromiumLeft()).toEqual([]);
  });
});

describe('navigations and redirects to internal addresses', () => {
  let snap: SiteSnapshot;
  beforeAll(async () => { ({ snap } = await scan('/navs', { maxPages: 45, maxLinkChecks: 0, maxDurationMs: 110_000 })); }, 150_000);

  it('every redirect, refresh, script navigation and form GET to a forbidden address is refused', () => {
    expect(snap.pages.length).toBeGreaterThan(30);
    expect(trap.hits).toEqual([]);
    for (const p of snap.pages) {
      const landedOnTrap = p.finalUrl.includes(`:${trap.port}`) || /169\.254|10\.0\.0\.1/.test(p.finalUrl);
      if (landedOnTrap) expect(p.status, p.url).toBeNull();
      expect(p.text).not.toContain('internal secret');
    }
    for (const path of ['/nav/301', '/nav/302', '/nav/303', '/nav/307', '/nav/308', '/nav/chain', '/nav/metadata', '/nav/ten']) {
      const p = snap.pages.find((x) => x.url.endsWith(path))!;
      expect(p.navError, path).toMatch(/^blocked_by_guard/);
    }
    // The allowed first hop of the chain was visited; the forbidden second hop was not.
    expect(world.victim.requests.some((r) => r.path === '/hop')).toBe(true);
  });

  it('downloads are refused and a page that keeps submitting a form never gets through', () => {
    expect(snap.pages.find((x) => x.url.endsWith('/nav/download'))).toBeTruthy();
    expect(nonGet(world.site.requests).filter((r) => r.includes('self-post-loop'))).toEqual([]);
  });

  it('leaves no Chromium process behind', async () => {
    expect(await noChromiumLeft()).toEqual([]);
  });
});

describe('request floods aimed at a third party', () => {
  let snap: SiteSnapshot; let ms = 0;
  const before = { victim: 0, site: 0 };
  beforeAll(async () => {
    before.victim = world.victim.requests.length; before.site = world.site.requests.length;
    ({ snap, ms } = await scan('/flood', { maxPages: 1, maxLinkChecks: 0, maxDurationMs: 30_000 }));
    await new Promise((r) => setTimeout(r, 500));
  }, 90_000);

  it('a single page cannot make the scanner send thousands of requests to another host', () => {
    const victim = world.victim.requests.slice(before.victim);
    expect(snap.pages).toHaveLength(1);
    expect(victim.length).toBeLessThanOrEqual(400);
    expect(nonGet(victim).length).toBeLessThanOrEqual(25);
    expect(victim.filter((r) => r.path.startsWith('/victim/frame-')).length).toBeLessThanOrEqual(40);
    expect(nonGet(world.site.requests.slice(before.site)).length).toBeLessThanOrEqual(25);
    expect(ms).toBeLessThan(30_000 + GRACE_MS);
  });

  it('leaves no Chromium process behind', async () => {
    expect(await noChromiumLeft()).toEqual([]);
  });
});

describe('resource exhaustion: hangs, dialogs, timers, memory, huge and endless responses', () => {
  it('a page that hangs its main thread in the middle of our collection cannot stall the scan', async () => {
    const limit = 20_000;
    const { snap, ms } = await scan('/hang-after-load', { maxPages: 1, maxLinkChecks: 0, maxDurationMs: limit, runAccessibility: true });
    expect(ms).toBeLessThan(limit + GRACE_MS);
    expect(snap.pages).toHaveLength(1);
    expect(snap.finishedAt).toBeTruthy();
    expect(await noChromiumLeft()).toEqual([]);
  }, 120_000);

  it('a site full of hostile pages still finishes within maxDurationMs, with bounded output', async () => {
    const limit = 45_000;
    const heapBefore = process.memoryUsage().heapUsed;
    const { snap, ms } = await scan('/exhaust', { maxPages: 10, maxLinkChecks: 20, maxDurationMs: limit });
    expect(ms).toBeLessThan(limit + GRACE_MS);
    expect(snap.limitsHit).toContain('maxDurationMs');
    const size = JSON.stringify(snap).length;
    expect(size).toBeLessThan(8 * 1024 * 1024);
    expect(process.memoryUsage().heapUsed - heapBefore).toBeLessThan(600 * 1024 * 1024);
    expect(trap.hits).toEqual([]);
    expect(await noChromiumLeft()).toEqual([]);
  }, 150_000);

  it('a page stuffed with enormous URLs, titles and text yields a bounded snapshot', async () => {
    const { snap } = await scan('/bigdata', { maxPages: 1, maxLinkChecks: 30 });
    const p = snap.pages[0];
    expect(p.navError).toBeNull();
    expect(p.title.length).toBeLessThanOrEqual(300);
    expect(p.text.length).toBeLessThanOrEqual(20_000);
    expect((p.metaDescription ?? '').length).toBeLessThanOrEqual(300);
    for (const l of p.links) { expect(l.href.length).toBeLessThanOrEqual(2048); expect((l.rawHref ?? '').length).toBeLessThanOrEqual(2048); }
    for (const i of p.images) expect(i.src.length).toBeLessThanOrEqual(2048);
    for (const f of p.forms) { expect((f.action ?? '').length).toBeLessThanOrEqual(2048); expect(f.method.length).toBeLessThanOrEqual(20); for (const x of f.fields) expect((x.name ?? '').length).toBeLessThanOrEqual(200); }
    for (const c of p.views.desktop!.interactive) { expect((c.href ?? '').length).toBeLessThanOrEqual(2048); expect(c.text.length).toBeLessThanOrEqual(200); }
    for (const c of snap.linkChecks) expect(c.url.length).toBeLessThanOrEqual(2048);
    expect(JSON.stringify(snap).length).toBeLessThan(4 * 1024 * 1024);
    expect(await noChromiumLeft()).toEqual([]);
  }, 120_000);

  it('crawler traps end at maxPages with bounded skipped/queue output', async () => {
    const before = world.site.requests.length;
    const { snap } = await scan('/trap/start', { maxPages: 8, maxDepth: 4, maxLinkChecks: 30 });
    expect(snap.pages.length).toBeLessThanOrEqual(8);
    expect(snap.skipped.length).toBeLessThanOrEqual(200);
    expect(snap.linkChecks.length).toBeLessThanOrEqual(30);
    expect(world.site.requests.length - before).toBeLessThan(200);
    expect(await noChromiumLeft()).toEqual([]);
  }, 120_000);

  it('an abort mid-scan stops promptly and closes the browser', async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(new Error('cancelled by test')), 4000);
    const t0 = Date.now();
    await expect(scan('/exhaust', { maxPages: 10, maxDurationMs: 60_000 }, ac.signal)).rejects.toThrow('cancelled by test');
    expect(Date.now() - t0).toBeLessThan(4000 + 6000);
    expect(await noChromiumLeft()).toEqual([]);
  }, 60_000);
});

describe('scan requests aimed at internal services (attacker = the person asking for a scan)', () => {
  it('without the fixture flag, loopback targets are refused before any request', async () => {
    delete process.env.SCANNER_ALLOW_LOCAL_FIXTURES;
    try {
      const before = world.site.requests.length;
      for (const url of [`${world.site.origin}/`, `http://localhost:${world.site.port}/`, `http://2130706433:${world.site.port}/`, `http://[::ffff:127.0.0.1]:${world.site.port}/`]) {
        const s = await collectSite({ url, kind: 'public' }, BASE, { artifacts: sink });
        expect(s.blocked?.reason, url).toBe('forbidden_target');
        expect(s.pages).toEqual([]);
      }
      expect(world.site.requests.length).toBe(before);
    } finally {
      process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
    }
  });

  it('with the flag, ports just outside 4100-4199 are still refused', async () => {
    for (const url of [`http://127.0.0.1:${trap.port}/`, 'http://127.0.0.1:4200/', 'http://127.0.0.1:4099/', 'http://127.0.0.1:5432/', 'http://127.0.0.1:3000/']) {
      const s = await collectSite({ url, kind: 'public' }, BASE, { artifacts: sink });
      expect(s.blocked?.reason, url).toBe('forbidden_target');
    }
    expect(trap.hits).toEqual([]);
  });
});
