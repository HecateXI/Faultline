/**
 * collectSite() end to end with a real Chromium against throwaway local servers (see ./site-server.ts).
 * Independent of fixtures/**. Verifies safety (SSRF guard, redirect hops, no escape to a loopback port outside
 * the fixture range), passivity (no form ever submitted), robots.txt, and the snapshot contents the analyzers use.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectSite } from '@/engine/collect';
import { VIEWPORTS, type ArtifactSink, type PageSnapshot, type ScanLimits, type ScanProgress, type SiteSnapshot, type ViewSnapshot } from '@/engine/types';
import { freeFixturePort, startTestSite, startTrapServer, type TestServer } from './site-server';

const UA_SUFFIX = 'FaultlineBot/0.1 (+https://example.test/bot)';
const saved = { fixtures: process.env.SCANNER_ALLOW_LOCAL_FIXTURES, ua: process.env.SCANNER_USER_AGENT_SUFFIX };

interface Stored { id: string; kind: string; contentType: string; bytes: number; width?: number; height?: number }
function memorySink(store: Stored[]): ArtifactSink {
  return { async put(a) { const id = `art_${store.length + 1}`; store.push({ id, kind: a.kind, contentType: a.contentType, bytes: a.data.length, width: a.width, height: a.height }); return { id, width: a.width, height: a.height }; } };
}

const LIMITS: ScanLimits = {
  maxPages: 10, maxDepth: 1, maxDurationMs: 120_000, viewports: ['mobile', 'desktop'], maxLinkChecks: 40, maxExternalLinkChecks: 5,
  perHostDelayMs: 50, runAccessibility: true, respectRobots: true,
};

let trap: TestServer;
let site: TestServer;
let snap: SiteSnapshot;
const artifacts: Stored[] = [];
const progress: Array<ScanProgress & { t: number }> = [];
let durationMs = 0;

const page = (path: string): PageSnapshot => {
  const p = snap.pages.find((x) => new URL(x.url).pathname === path);
  if (!p) throw new Error(`page ${path} not collected; have ${snap.pages.map((x) => x.url).join(', ')}`);
  return p;
};
const view = (path: string, vp: 'desktop' | 'mobile'): ViewSnapshot => {
  const v = page(path).views[vp];
  if (!v) throw new Error(`no ${vp} view for ${path}`);
  return v;
};

beforeAll(async () => {
  process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
  process.env.SCANNER_USER_AGENT_SUFFIX = UA_SUFFIX;
  trap = await startTrapServer();
  site = await startTestSite({ trapPort: trap.port });
  const t0 = Date.now();
  snap = await collectSite({ url: `${site.origin}/`, kind: 'public' }, LIMITS, {
    artifacts: memorySink(artifacts),
    onProgress: (p) => { progress.push({ ...p, t: Date.now() - t0 }); },
  });
  durationMs = Date.now() - t0;
}, 180_000);

afterAll(async () => {
  await site?.close();
  await trap?.close();
  for (const [k, v] of [['SCANNER_ALLOW_LOCAL_FIXTURES', saved.fixtures], ['SCANNER_USER_AGENT_SUFFIX', saved.ua]] as const) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

describe('collectSite: full scan of the test site', () => {
  it('completes without being blocked, within its limits', () => {
    expect(snap.blocked).toBeNull();
    expect(snap.origin).toBe(site.origin);
    expect(snap.engineVersion).toBeTruthy();
    expect(Date.parse(snap.finishedAt)).toBeGreaterThanOrEqual(Date.parse(snap.startedAt));
    expect(durationMs).toBeLessThan(LIMITS.maxDurationMs);
    expect(snap.limitsHit).toContain('maxDepth'); // links on depth-1 pages were checked, not crawled
    expect(snap.pages.length).toBeLessThanOrEqual(LIMITS.maxPages);
  });

  it('crawls breadth-first, customer pages first, deduped, and records status and redirects', () => {
    const paths = snap.pages.map((p) => new URL(p.url).pathname);
    expect(paths[0]).toBe('/');
    expect(paths.indexOf('/contact')).toBeLessThan(paths.indexOf('/old-page'));
    expect(paths.indexOf('/booking')).toBeLessThan(paths.indexOf('/old-page'));
    expect(new Set(snap.pages.map((p) => p.url)).size).toBe(snap.pages.length);
    expect(paths.filter((p) => p === '/services')).toHaveLength(1); // ?utm_source=nav#top deduped
    expect(page('/')).toMatchObject({ depth: 0, discoveredFrom: null, status: 200, pageType: 'home', title: 'Test Bakery', lang: 'en' });
    expect(page('/contact')).toMatchObject({ depth: 1, discoveredFrom: `${site.origin}/`, status: 200, pageType: 'contact', lang: 'nl-BE' });
    expect(page('/booking').pageType).toBe('booking');
    expect(page('/old-page')).toMatchObject({ status: 404, navError: null });
    expect(page('/moved')).toMatchObject({ status: 200, finalUrl: `${site.origin}/services`, redirectChain: [`${site.origin}/moved`] });
    expect(page('/').contentType).toMatch(/text\/html/);
  });

  it('fills both viewports for every loaded page, desktop first', () => {
    for (const p of snap.pages.filter((x) => !x.navError)) {
      expect(Object.keys(p.views)).toEqual(['desktop', 'mobile']);
      for (const vp of ['desktop', 'mobile'] as const) {
        const v = p.views[vp]!;
        expect(v).toMatchObject({ viewport: vp, width: VIEWPORTS[vp].width, height: VIEWPORTS[vp].height });
        expect(v.screenshot?.id).toMatch(/^art_/);
        expect(v.screenshot?.width).toBe(VIEWPORTS[vp].width * VIEWPORTS[vp].deviceScaleFactor);
        expect(v.screenshot!.height!).toBeLessThanOrEqual(6000 * VIEWPORTS[vp].deviceScaleFactor);
        expect(v.timings.ttfbMs).not.toBeNull();
        expect(v.timings.loadMs).not.toBeNull();
        expect(v.timings.requestCount).toBeGreaterThan(0);
        expect(v.timings.transferBytes).toBeGreaterThan(0);
        expect(v.hasViewportMeta).toBe(true);
      }
      expect(p.views.desktop!.a11y).toEqual(expect.any(Array)); // axe ran on desktop only
      expect(p.views.mobile!.a11y).toBeNull();
      expect(p.views.mobile!.smallTextRatio).toEqual(expect.any(Number));
    }
    const shots = artifacts.filter((a) => a.kind === 'screenshot');
    expect(shots.every((a) => a.contentType === 'image/jpeg')).toBe(true);
  });

  it('identifies itself honestly in the User-Agent', () => {
    const uas = new Set(site.requests.map((r) => r.userAgent));
    for (const ua of uas) {
      expect(ua).toMatch(/Chrome\/\d+/);
      expect(ua.endsWith(UA_SUFFIX)).toBe(true);
    }
    expect([...uas].some((ua) => /Mobile/.test(ua))).toBe(true);
  });

  it('never submits a form or sends anything but GET/HEAD, even when the page script tries to', () => {
    expect(site.requests.filter((r) => r.method !== 'GET' && r.method !== 'HEAD')).toEqual([]);
    expect(site.requests.some((r) => r.url.startsWith('/submit'))).toBe(false);
    expect(site.requests.filter((r) => r.url.startsWith('/popup-'))).toEqual([]); // window.open never fetches
    const blockedPost = view('/', 'desktop').failedRequests.find((f) => f.url.endsWith('/submit'));
    expect(blockedPost).toMatchObject({ resourceType: 'document', blockedByGuard: true, sameOrigin: true });
    expect(blockedPost!.failure).toMatch(/POST navigation/);
    const form = page('/').forms.find((f) => f.selector === '#contact-form')!;
    expect(form).toMatchObject({ method: 'post', purpose: 'contact', hasSubmitControl: true, submitText: 'Send message', action: `${site.origin}/submit` });
    expect(form.fields).toEqual([
      { name: 'name', type: 'text', label: 'Name', required: true },
      { name: 'email', type: 'email', label: 'Email', required: false },
      { name: 'message', type: 'textarea', label: 'Message', required: false },
    ]);
  });

  it('SSRF guard: nothing ever reaches a loopback port outside the fixture range or the metadata address', () => {
    expect(trap.requests).toEqual([]);
    expect(page('/leak')).toMatchObject({ status: null, finalUrl: 'http://169.254.169.254/latest/meta-data/', redirectChain: [`${site.origin}/leak`] });
    expect(page('/leak').navError).toMatch(/^blocked_by_guard/);
    expect(page('/leak-local').navError).toMatch(/^blocked_by_guard/);
    expect(page('/leak').views).toEqual({});
    for (const vp of ['desktop', 'mobile'] as const) {
      const failed = view('/', vp).failedRequests;
      const blocked = (suffix: string) => failed.find((f) => f.url.endsWith(suffix));
      expect(blocked('/frame')).toMatchObject({ resourceType: 'document', blockedByGuard: true, sameOrigin: false }); // iframe
      expect(blocked('/xhr')).toMatchObject({ resourceType: 'fetch', blockedByGuard: true });                       // fetch()
      expect(blocked('/ws')).toMatchObject({ resourceType: 'websocket', blockedByGuard: true });                     // WebSocket
      expect(blocked('/img.png')).toMatchObject({ resourceType: 'image', blockedByGuard: true });                   // redirect hop of an <img>
      // Our own blocks are not reported as the site's console errors.
      expect(view('/', vp).consoleErrors.some((c) => (c.sourceUrl ?? '').includes(`:${trap.port}`))).toBe(false);
    }
    const metaCheck = snap.linkChecks.find((c) => c.url.endsWith('/files/menu.pdf'))!;
    expect(metaCheck).toMatchObject({ ok: false, inconclusive: true, kind: 'document' });
    expect(metaCheck.error).toMatch(/^blocked_by_guard/);
  });

  it('honours robots.txt: disallowed pages are never requested', () => {
    expect(snap.robots).toMatchObject({ fetched: true, startAllowed: true, disallowedSkipped: 1, crawlDelayMs: null });
    expect(snap.skipped).toContainEqual({ url: `${site.origin}/private/area`, reason: 'robots_disallowed' });
    expect(site.requests.some((r) => r.url.startsWith('/private'))).toBe(false);
    expect(snap.linkChecks.find((c) => c.url.endsWith('/private/area'))).toMatchObject({ inconclusive: true, ok: false });
  });

  it('detects the call-to-action covered by the fixed cookie banner, with an element screenshot', () => {
    for (const vp of ['desktop', 'mobile'] as const) {
      const book = view('/', vp).interactive.find((c) => c.selector === '#book')!;
      expect(book).toMatchObject({ tag: 'a', text: 'Book an appointment', purpose: 'booking', isPrimaryCta: true, visible: true, disabled: false, offscreenX: false, deadControlHint: false });
      expect(book.href).toBe(`${site.origin}/booking`);
      expect(book.obstruction).toMatchObject({ bySelector: '#cookie', byPosition: 'fixed', testedPoints: 5 });
      expect(book.obstruction!.coveredPoints).toBeGreaterThanOrEqual(3);
      expect(book.obstruction!.byText).toContain('We use cookies');
      expect(book.rect.width).toBeGreaterThan(100);
      const shot = artifacts.find((a) => a.id === book.elementScreenshot?.id);
      expect(shot).toMatchObject({ kind: 'element_screenshot', contentType: 'image/png' });
    }
    // The nav link at the top of the page is not under the banner.
    expect(view('/', 'desktop').interactive.find((c) => c.text === 'Contact' && c.tag === 'a')!.obstruction).toBeNull();
  });

  it('flags dead controls and small tap targets', () => {
    const controls = view('/', 'mobile').interactive;
    expect(controls.find((c) => c.text === 'Learn more')).toMatchObject({ deadControlHint: true, smallTapTarget: true });
    expect(controls.find((c) => c.text === 'Accept')).toMatchObject({ tag: 'button', deadControlHint: true });
    expect(controls.find((c) => c.text === 'Send message')).toMatchObject({ purpose: 'contact', deadControlHint: false });
    expect(controls.length).toBeLessThanOrEqual(80);
    expect(new Set(controls.map((c) => c.selector)).size).toBe(controls.length); // unique selectors
  });

  it('measures horizontal overflow on phones and names the culprit', () => {
    const mobile = view('/', 'mobile');
    expect(mobile.horizontalOverflowPx).toBeGreaterThanOrEqual(200);
    expect(mobile.overflowCulprits[0]).toEqual({ selector: '#wide-banner', rightEdgePx: 600 });
    expect(mobile.overflowCulprits.some((c) => c.selector === '#cookie')).toBe(false); // stretched fixed bar = symptom
    expect(view('/', 'desktop').horizontalOverflowPx).toBe(0);
    expect(view('/contact', 'mobile').horizontalOverflowPx).toBe(0);
  });

  it('records images (broken vs loaded, tracking pixels ignored) and checks broken ones over HTTP', () => {
    const imgs = page('/').images;
    expect(imgs.find((i) => i.selector === '#ok-img')).toMatchObject({ loaded: true, alt: 'Our shop', visible: true, width: 40, height: 30 });
    expect(imgs.find((i) => i.selector === '#broken-img')).toMatchObject({ loaded: false, alt: 'Cake' });
    expect(imgs.some((i) => i.src.endsWith('/pixel.gif'))).toBe(false);
    expect(snap.linkChecks.find((c) => c.url.endsWith('/missing.png'))).toMatchObject({ kind: 'image', status: 404, ok: false, inconclusive: false, internal: true });
    const failed = view('/', 'desktop').failedRequests.find((f) => f.url.endsWith('/missing.png'));
    expect(failed).toMatchObject({ status: 404, resourceType: 'image', sameOrigin: true });
  });

  it('records links with kinds, nav membership, selectors and missing anchors', () => {
    const links = page('/').links;
    expect(links.find((l) => l.text === 'Contact')).toMatchObject({ kind: 'http', internal: true, inNav: true, href: `${site.origin}/contact` });
    expect(links.find((l) => l.text === 'Learn more')).toMatchObject({ kind: 'empty', inNav: true });
    expect(links.find((l) => l.text === 'Jump')).toMatchObject({ kind: 'anchor', anchorTargetExists: false, href: '#missing-section' });
    expect(links.find((l) => l.text === 'LinkedIn')).toMatchObject({ kind: 'http', internal: false });
    expect(links.every((l) => l.selector.length > 0)).toBe(true);
    expect(page('/contact').links.find((l) => l.kind === 'tel')).toMatchObject({ rawHref: 'tel:+3291234567' });
  });

  it('checks links that were not visited as pages: internal 404 is broken, bot-protected external is inconclusive', () => {
    const gone = snap.linkChecks.find((c) => c.url.endsWith('/gone'))!;
    expect(gone).toMatchObject({ kind: 'page', internal: true, status: 404, ok: false, inconclusive: false });
    expect(gone.sources[0]).toMatchObject({ pageUrl: `${site.origin}/contact`, text: 'Oude pagina' });
    expect(snap.linkChecks.find((c) => c.url.includes('linkedin.com'))).toMatchObject({ internal: false, kind: 'external', ok: false, inconclusive: true });
    // Pages already visited by the browser are not checked again.
    expect(snap.linkChecks.some((c) => c.url === `${site.origin}/contact`)).toBe(false);
    expect(snap.documents.map((d) => d.url)).toContain(`${site.origin}/files/menu.pdf`);
  });

  it('captures console errors, uncaught page errors and visible error text', () => {
    const d = view('/', 'desktop');
    expect(d.consoleErrors).toContainEqual(expect.objectContaining({ level: 'error', text: 'boom from test page' }));
    expect(d.pageErrors).toContainEqual(expect.stringContaining('notDefinedFn is not defined'));
    expect(d.visibleErrorTexts).toContainEqual({ text: 'Price: undefined', selector: expect.stringMatching(/p/) });
    expect(view('/contact', 'desktop').visibleErrorTexts).toContainEqual(expect.objectContaining({ text: 'Hallo {{ customer.name }}' }));
    expect(view('/old-page', 'desktop').visibleErrorTexts).toContainEqual({ text: 'Not found', selector: 'body > h1' });
    // An error message quoted in a <blockquote> is content about errors, not an error (regression: multilingual blog).
    expect(d.visibleErrorTexts.some((e) => /Uncaught Exception/.test(e.text))).toBe(false);
  });

  it('extracts business facts, structured data and visible text', () => {
    const home = page('/');
    expect(home.jsonLd).toHaveLength(1); // the invalid block is skipped
    expect(home.facts.businessNames).toContain('Test Bakery');
    expect(home.facts.copyrightYears).toEqual([2019]);
    expect(home.facts.openingHours[0]).toMatchObject({ source: 'jsonld', normalized: { mon: '09:00-17:00', tue: '09:00-17:00' } });
    expect(home.text).toContain('Fresh bread daily');
    expect(home.text).not.toMatch(/\s{2,}/);
    const f = page('/contact').facts;
    expect(f.phones).toEqual([expect.objectContaining({ normalized: '+3291234567', source: 'link' })]);
    expect(f.emails.map((e) => e.normalized)).toEqual(['info@testbakery.be']);
    expect(f.addresses.map((a) => a.normalized)).toEqual(['kerkstraat 12 9000 gent']);
    expect(f.openingHours[0]).toMatchObject({ source: 'text', context: 'Openingsuren', normalized: { mon: '08:00-18:00', fri: '08:00-18:00', sat: '09:00-13:00', sun: 'closed' } });
    expect(f.prices.map((p) => [p.label, p.amount, p.currency])).toEqual([['Croissant', 1.5, 'EUR'], ['Verjaardagstaart', 25, 'EUR']]);
    expect(page('/booking').forms).toContainEqual(expect.objectContaining({ embeddedProvider: 'Calendly', purpose: 'booking' }));
  });

  it('reports progress: monotonic, throttled, with human-friendly events', () => {
    expect(progress.length).toBeGreaterThan(3);
    for (let i = 1; i < progress.length; i++) expect(progress[i].percent).toBeGreaterThanOrEqual(progress[i - 1].percent);
    // At most ~3 deliveries per second; only phase changes (and the final state) are delivered at once.
    for (let i = 1; i < progress.length - 1; i++) {
      if (progress[i].phase === progress[i - 1].phase) expect(progress[i].t - progress[i - 1].t).toBeGreaterThanOrEqual(300);
    }
    expect(progress.length).toBeLessThanOrEqual(Math.ceil(durationMs / 340) + 8);
    const last = progress.at(-1)!;
    expect(last.events.length).toBeLessThanOrEqual(30);
    const allText = progress.flatMap((p) => p.events.map((e) => e.text));
    expect(allText).toContainEqual(expect.stringMatching(/^Opened \/contact on a phone-sized screen/));
    expect(allText).toContainEqual(expect.stringMatching(/^Checking \d+ links/));
    expect(progress.map((p) => p.phase)).toEqual(expect.arrayContaining(['crawling', 'checking_links', 'analyzing']));
    expect(last.pagesVisited).toBe(snap.pages.length);
  });
});

describe('collectSite: scans that must stop early', () => {
  const quick: ScanLimits = { ...LIMITS, viewports: ['desktop'], maxPages: 3, runAccessibility: false, maxDurationMs: 60_000 };
  const run = (url: string, limits = quick, signal?: AbortSignal) => collectSite({ url, kind: 'public' }, limits, { artifacts: memorySink([]), signal });

  it('refuses private and metadata targets before opening a browser', async () => {
    const t0 = Date.now();
    for (const url of ['http://169.254.169.254/latest/meta-data/', 'http://2130706433/', 'http://example.com@127.0.0.1/', `http://127.0.0.1:${trap.port}/`, 'file:///etc/passwd']) {
      const s = await run(url);
      expect(s.blocked?.reason, url).toBe('forbidden_target');
      expect(s.pages).toEqual([]);
    }
    expect(Date.now() - t0).toBeLessThan(5000);
    expect(trap.requests).toEqual([]);
  });

  it('stops when the start page redirects to a forbidden address', async () => {
    const s = await run(`${site.origin}/leak`);
    expect(s.blocked).toMatchObject({ reason: 'forbidden_target' });
    expect(s.linkChecks).toEqual([]);
  });

  it('stops when robots.txt disallows the start page, without requesting it', async () => {
    const before = site.requests.length;
    const s = await run(`${site.origin}/private/area`);
    expect(s.blocked).toMatchObject({ reason: 'robots_disallowed' });
    expect(s.robots).toMatchObject({ fetched: true, startAllowed: false });
    expect(s.pages).toEqual([]);
    expect(site.requests.slice(before).map((r) => r.url)).toEqual(['/robots.txt']);
  });

  it('recognises a bot-protection interstitial on the start page', async () => {
    const s = await run(`${site.origin}/challenge`);
    expect(s.blocked).toMatchObject({ reason: 'bot_protection' });
    expect(s.blocked!.detail).toMatch(/Just a moment/);
  });

  it.each(['http', 'https'])('reports an unreachable start page (%s), with the real network error', async (scheme) => {
    const port = await freeFixturePort();
    const s = await run(`${scheme}://127.0.0.1:${port}/`);
    expect(s.blocked).toMatchObject({ reason: 'unreachable', detail: 'net::ERR_CONNECTION_REFUSED' });
    expect(s.pages[0]).toMatchObject({ status: null, navError: 'net::ERR_CONNECTION_REFUSED' });
  });

  it('honours maxPages and records the limit', async () => {
    const s = await run(`${site.origin}/`, { ...quick, maxPages: 2, maxLinkChecks: 0 });
    expect(s.pages).toHaveLength(2);
    expect(s.limitsHit).toContain('maxPages');
    expect(s.skipped.some((x) => x.reason === 'maxPages')).toBe(true);
    expect(s.pages[0].views.desktop?.a11y).toBeNull(); // runAccessibility: false
    expect(s.pages[0].views.mobile).toBeUndefined();
  });

  it('stops promptly when aborted', async () => {
    const ac = new AbortController();
    const t0 = Date.now();
    setTimeout(() => ac.abort(new Error('scan cancelled')), 1500);
    await expect(run(`${site.origin}/`, { ...LIMITS }, ac.signal)).rejects.toThrow('scan cancelled');
    expect(Date.now() - t0).toBeLessThan(15_000);
  });
});
