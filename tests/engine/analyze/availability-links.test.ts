import { describe, expect, it } from 'vitest';
import type { LinkCheck } from '@/engine/types';
import { cleanSite, control, image, link, linkCheck, page, pageAt, site, url } from './factory';
import { analyze, check, findingsOf, kinds, only } from './helpers';

describe('availability', () => {
  it.each([
    [{ status: 500, navError: null }, 'failed'],
    [{ status: 404, navError: null }, 'failed'],
    [{ status: null, navError: 'net::ERR_NAME_NOT_RESOLVED' }, 'failed'],
    // An https address that refuses connections looks exactly like an http-only site (browsers fall back): suspected.
    [{ status: null, navError: 'net::ERR_CONNECTION_REFUSED' }, 'suspected'],
    [{ status: 403, navError: null }, 'untested'],
    [{ status: 429, navError: null }, 'untested'],
    [{ status: null, navError: 'Navigation timeout of 30000 ms exceeded' }, 'untested'],
  ] as const)('start page %j -> site_reachable %s', (o, expected) => {
    const s = cleanSite();
    Object.assign(s.pages[0]!, o);
    const r = analyze(s);
    expect(check(r, 'availability.site_reachable').status).toBe(expected);
    const fs = findingsOf(r, 'availability.site_reachable');
    if (expected === 'failed' || expected === 'suspected') {
      expect(fs).toHaveLength(1);
      expect(fs[0]).toMatchObject({ severity: 'critical', confidence: expected === 'failed' ? 'confirmed' : 'suspected' });
      expect(fs[0]!.evidence[0]).toMatchObject({ kind: 'http', url: url('/'), status: o.status });
    } else {
      expect(fs).toHaveLength(0); // inconclusive answers never produce findings
    }
  });

  it('a crawled page with a server error is confirmed; critical on a key page, high elsewhere', () => {
    const s = cleanSite();
    pageAt(s, '/about').status = 500;
    pageAt(s, '/contact').status = 500; // (502/503/504 are temporary by definition: suspected, see false-positives.test.ts)
    const r = analyze(s);
    expect(check(r, 'availability.pages_load').status).toBe('failed');
    const fs = findingsOf(r, 'availability.pages_load');
    expect(fs.map((f) => [f.pageUrl, f.severity, f.confidence])).toEqual([
      [url('/contact'), 'critical', 'confirmed'], [url('/about'), 'high', 'confirmed'],
    ]);
    expect(fs[1]!.evidence[0]).toMatchObject({ kind: 'http', url: url('/about'), status: 500, foundOn: url('/') });
    expect(fs[1]!.reproSteps[0]).toBe(`Open ${url('/')}.`);
  });

  it('a missing key page (404 booking page) reached through a link is reported once, as a broken link (high), naming the page', () => {
    // Regression (unreachable-contact-shop): every "Contact" link led to a 404 contact page, which was reported
    // under availability instead of as the broken link it is. The journey checks report the consequence separately.
    const s = cleanSite();
    s.pages.push(page('/book', { status: 404, views: {}, pageType: 'booking' }));
    const r = analyze(s);
    expect(findingsOf(r, 'availability.pages_load')).toHaveLength(0);
    const f = only(r, 'links.internal_broken');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed' });
    expect(f.explanation).toContain('This is the address of your booking page');
  });

  it('a link target that does not answer at all (connection refused) is suspected, not confirmed', () => {
    const s = cleanSite();
    pageAt(s, '/about').links.push(link('http://partner.example/portal', { text: 'Customer portal', internal: false, selector: 'footer a.portal', inNav: true }));
    s.linkChecks.push(linkCheck('http://partner.example/portal', { kind: 'external', internal: false, status: null, ok: false, error: 'net::ERR_CONNECTION_REFUSED' }));
    const r = analyze(s);
    expect(check(r, 'links.external_broken').status).toBe('suspected');
    expect(only(r, 'links.external_broken')).toMatchObject({ confidence: 'suspected', title: "The link 'Customer portal' did not respond when we tried it" });
  });

  it('a page whose loading timed out is a suspected finding, never "shows an error (200)"', () => {
    const s = cleanSite();
    s.pages.push(page('/slow-gallery', { status: 200, navError: 'timeout: the page did not finish loading in time', views: {} }));
    const r = analyze(s);
    const f = only(r, 'availability.pages_load');
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'medium', title: 'The page clean-bakery.test/slow-gallery did not finish loading when we tried' });
    expect(check(r, 'availability.pages_load').status).toBe('suspected');
  });

  it('a missing ordinary page reached through a link is reported as a broken link instead', () => {
    const s = cleanSite();
    s.pages.push(page('/old-news', { status: 404, views: {} }));
    pageAt(s, '/about').links.push(link('/old-news', { text: 'News', selector: 'main a.news' }));
    const r = analyze(s);
    expect(findingsOf(r, 'availability.pages_load')).toHaveLength(0);
    expect(check(r, 'availability.pages_load').status).toBe('passed');
    expect(check(r, 'availability.pages_load').details).toMatchObject({ missingPagesReportedAsBrokenLinks: 1 });
    expect(only(r, 'links.internal_broken')).toMatchObject({ confidence: 'confirmed', title: "The link 'News' leads to a page that does not exist" });
  });

  it('regression (realistic-multilingual): an article whose title mentions 404 is not a "not found" page', () => {
    const s = cleanSite();
    s.pages.push(page('/en/blog/what-a-404-page-should-say', { title: 'What a 404 page should say — Kanaal Translations', text: `A good "Page not found" page helps visitors. ${'Explain what happened and link to the home page. '.repeat(30)}` }));
    s.pages.push(page('/old', { title: '404 - Page not found | Kanaal Translations', text: 'Sorry, this page does not exist.' }));
    const r = analyze(s);
    expect(findingsOf(r, 'availability.pages_load').map((f) => f.pageUrl)).toEqual([url('/old')]);
  });

  it('a 200 page that only says "page not found" is a suspected soft 404', () => {
    const s = cleanSite();
    s.pages.push(page('/specials', { title: 'Page not found – Clean Bakery', text: 'Oops! The page you are looking for was not found.' }));
    const r = analyze(s);
    const f = only(r, 'availability.pages_load');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'suspected' });
    expect(check(r, 'availability.pages_load').status).toBe('suspected');
    expect(kinds(f)).toEqual(['text', 'text', 'screenshot']);
  });

  it.each([
    // Given an http address we only observe the missing redirect: we never claim there is no secure version.
    ['http://clean-bakery.test/', 'http://clean-bakery.test/', 'Your website does not switch visitors to a secure (https) connection', 'medium'],
    ['https://clean-bakery.test/', 'http://clean-bakery.test/', 'Your secure address sends visitors to an insecure (http) page', 'high'],
  ])('https: %s -> %s is a confirmed finding', (start, final, title, severity) => {
    const s = cleanSite();
    s.pages[0]!.url = start;
    s.pages[0]!.finalUrl = final;
    const r = analyze(s);
    expect(check(r, 'availability.https').status).toBe('failed');
    expect(only(r, 'availability.https')).toMatchObject({ severity, confidence: 'confirmed', title });
  });

  it('https is not applicable for local fixture addresses', () => {
    const p = page('/', { url: 'http://127.0.0.1:4101/', finalUrl: 'http://127.0.0.1:4101/' });
    const r = analyze(site([p], { origin: 'http://127.0.0.1:4101', target: { url: 'http://127.0.0.1:4101/', kind: 'public' } }));
    expect(check(r, 'availability.https').status).toBe('not_applicable');
  });
});

describe('links', () => {
  const withBroken = (target: string, lc: Partial<LinkCheck>, sourcePaths: string[] = ['/about'], text = 'Our team') => {
    const s = cleanSite();
    for (const p of sourcePaths) pageAt(s, p).links.push(link(target, { text, selector: `main a.t${sourcePaths.indexOf(p)}`, ...(target.startsWith('http') ? { internal: false } : {}) }));
    s.linkChecks.push(linkCheck(target, lc));
    return s;
  };

  it('internal 404: confirmed finding with http + location evidence', () => {
    const s = withBroken('/team', { status: 404, ok: false });
    // Show where the link is: a rendered control with the same selector gets a highlighted screenshot.
    pageAt(s, '/about').views.desktop!.interactive.push(control({ text: 'Our team', selector: 'main a.t0', href: url('/team'), rect: { x: 40, y: 900, width: 90, height: 20 } }));
    const r = analyze(s);
    expect(check(r, 'links.internal_broken').status).toBe('failed');
    const f = only(r, 'links.internal_broken');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'confirmed', affectedCount: 1, pageUrl: url('/about') });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', url: url('/team'), status: 404, foundOn: url('/about'), linkText: 'Our team' });
    expect(f.evidence[1]).toMatchObject({ kind: 'screenshot', viewport: 'desktop', highlight: { x: 40, y: 900, width: 90, height: 20 } });
    expect(f.reproSteps).toEqual([`Open ${url('/about')}.`, "Click the link 'Our team'.", 'A "not found" page appears.']);
  });

  it('one finding per destination, listing every source page (affectedCount), high when on 3+ pages', () => {
    const r = analyze(withBroken('/team', { status: 410, ok: false }, ['/', '/about', '/menu']));
    const f = only(r, 'links.internal_broken');
    expect(f.affectedCount).toBe(3);
    expect(f.severity).toBe('high');
    expect(f.evidence.filter((e) => e.kind === 'http').map((e) => (e as { foundOn?: string }).foundOn).sort()).toEqual([url('/'), url('/about'), url('/menu')]);
  });

  it('external 404 goes to links.external_broken (low on a single content page)', () => {
    const r = analyze(withBroken('https://partner.example/gone', { status: 404, ok: false, kind: 'external', internal: false }));
    expect(check(r, 'links.internal_broken').status).toBe('passed');
    expect(only(r, 'links.external_broken')).toMatchObject({ severity: 'low', confidence: 'confirmed' });
  });

  it.each([
    ['403 bot protection', { status: 403, ok: false }],
    ['999 LinkedIn style', { status: 999, ok: false }],
    ['429 rate limited', { status: 429, ok: false }],
    ['timeout', { status: null, ok: false, error: 'Timeout 15000ms exceeded' }],
    ['flagged inconclusive', { status: 404, ok: false, inconclusive: true }],
    ['external 500', { status: 500, ok: false }],
  ])('inconclusive external check (%s) never produces a finding', (_n, lc) => {
    const r = analyze(withBroken('https://www.linkedin.com/company/x', { ...lc, kind: 'external', internal: false }));
    expect(findingsOf(r, 'links.external_broken')).toHaveLength(0);
    const c = check(r, 'links.external_broken');
    expect(c.status).toBe('passed'); // the instagram link is fine; the other one is not counted
    expect(c.details).toMatchObject({ inconclusive: 1, partiallyUntested: true });
    expect(c.summary).toMatch(/could not be judged/);
  });

  it('only inconclusive targets: the check is untested, not passed', () => {
    const s = withBroken('https://www.linkedin.com/company/x', { status: 999, ok: false, kind: 'external', internal: false });
    s.linkChecks = s.linkChecks.filter((l) => !l.url.includes('instagram'));
    for (const p of s.pages) p.links = p.links.filter((l) => !l.href.includes('instagram'));
    const r = analyze(s);
    expect(check(r, 'links.external_broken').status).toBe('untested');
    expect(r.findings).toHaveLength(0);
  });

  it('more than 8 broken destinations: 6 individual findings plus one summarising finding', () => {
    const s = cleanSite();
    for (let i = 0; i < 11; i++) {
      pageAt(s, '/about').links.push(link(`/gone-${i}`, { text: `Old page ${i}`, selector: `main a.g${i}` }));
      s.linkChecks.push(linkCheck(`/gone-${i}`, { status: 404, ok: false }));
    }
    const r = analyze(s);
    const fs = findingsOf(r, 'links.internal_broken');
    expect(fs).toHaveLength(7);
    const summary = fs.find((f) => f.fingerprintParts.includes('more'))!;
    expect(summary.affectedCount).toBe(5);
    expect(summary.evidence).toHaveLength(5);
    expect(check(r, 'links.internal_broken').details).toMatchObject({ broken: 11 });
  });

  it('mailto/tel links are not treated as http links; nofollow is irrelevant', () => {
    const s = withBroken('/team', { status: 404, ok: false });
    pageAt(s, '/about').links.forEach((l) => { if (l.href.endsWith('/team')) l.nofollow = true; });
    const r = analyze(s);
    expect(findingsOf(r, 'links.internal_broken')).toHaveLength(1);
  });

  it('dead menu control: suspected, medium, with element screenshot evidence', () => {
    const s = cleanSite();
    for (const v of Object.values(pageAt(s, '/menu').views)) {
      v!.interactive.push(control({ text: 'Gift cards', selector: 'header nav a.gift', purpose: 'menu', deadControlHint: true, elementScreenshot: { id: 'el-gift', width: 90, height: 30 } }));
    }
    const r = analyze(s);
    expect(check(r, 'links.dead_controls').status).toBe('suspected');
    const f = only(r, 'links.dead_controls');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'suspected', affectedCount: 1 });
    expect(f.evidence[0]).toMatchObject({ kind: 'screenshot', artifactId: 'el-gift' });
  });

  it('dead controls: plain "other" controls are ignored; dead CTAs are reported once, under journeys', () => {
    const s = cleanSite();
    const v = pageAt(s, '/').views.desktop!;
    v.interactive.push(control({ text: 'Read more', selector: 'a.more', purpose: 'other', deadControlHint: true }));
    v.interactive.push(control({ text: 'Book now', selector: 'button.book', tag: 'button', purpose: 'booking', isPrimaryCta: true, deadControlHint: true }));
    const r = analyze(s);
    expect(findingsOf(r, 'links.dead_controls')).toHaveLength(0);
    expect(check(r, 'links.dead_controls').details).toMatchObject({ callToActionsCheckedUnderJourneys: 5 }) // 'Order a cake' on 4 pages + 'Book now';
    expect(only(r, 'journeys.primary_cta_works')).toMatchObject({ severity: 'high', confidence: 'suspected' });
  });

  it('jump link to a missing section: confirmed', () => {
    const s = cleanSite();
    pageAt(s, '/menu').links.push(link('#allergens', { text: 'Allergen info', anchorTargetExists: false, selector: 'a.allergens' }));
    const r = analyze(s);
    expect(check(r, 'links.anchor_missing').status).toBe('failed');
    expect(only(r, 'links.anchor_missing')).toMatchObject({ confidence: 'confirmed', severity: 'low' });
  });

  it.each([
    ['mailto:', 'no email address'],
    ['mailto:info@', 'is not a valid email address'],
    ['tel:', 'no phone number'],
    ['tel:CALL-US-NOW', 'contains letters'],
    ['tel:12', 'too short'],
  ])('malformed %s is a confirmed contact-link problem', (href, why) => {
    const s = cleanSite();
    pageAt(s, '/contact').links.push(link(href, { text: 'Get in touch', selector: 'a.bad' }));
    const r = analyze(s);
    expect(check(r, 'links.contact_links_valid').status).toBe('failed');
    const f = only(r, 'links.contact_links_valid');
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'high' }); // on the contact page
    expect(f.explanation).toContain(why);
  });

  it.each(['mailto:hello@clean-bakery.test?subject=Cake', 'tel:+32 (0)9 123 45 67', 'mailto:?to=hello@clean-bakery.test'])('well-formed %s passes', (href) => {
    const s = cleanSite();
    pageAt(s, '/contact').links.push(link(href, { text: 'x' }));
    expect(check(analyze(s), 'links.contact_links_valid').status).toBe('passed');
  });
});

describe('images', () => {
  it('a large broken image on the home page is high and confirmed', () => {
    const s = cleanSite();
    pageAt(s, '/').images.push(image('/img/cakes.jpg', { loaded: false, alt: 'Wedding cakes', width: 800, height: 500 }));
    // Confirmed needs an error answer for the picture itself (here the browser's own request got a 404).
    pageAt(s, '/').views.desktop!.failedRequests = [{ url: url('/img/cakes.jpg'), resourceType: 'image', status: 404, failure: null, sameOrigin: true }];
    const r = analyze(s);
    expect(check(r, 'images.broken').status).toBe('failed');
    const f = only(r, 'images.broken');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed', title: "The image 'Wedding cakes' does not display on your home page" });
    expect(kinds(f)).toEqual(['http', 'element', 'screenshot']);
  });
  it('a small broken image on an inner page is low; a 404 check adds http evidence', () => {
    const s = cleanSite();
    pageAt(s, '/about').images.push(image('/img/logo-partner.png', { loaded: false, alt: null, width: 80, height: 40 }));
    s.linkChecks.push(linkCheck('/img/logo-partner.png', { kind: 'image', status: 404, ok: false }));
    const f = only(analyze(s), 'images.broken');
    expect(f.severity).toBe('low');
    expect(f.evidence[0]).toMatchObject({ kind: 'http', status: 404 });
  });
  it.each([
    ['zero-size', { loaded: false, width: 0, height: 0 }, '/img/x.jpg'],
    ['tracking pixel', { loaded: false, width: 1, height: 1 }, '/img/p.gif'],
    ['analytics host', { loaded: false }, 'https://www.google-analytics.com/collect?v=1'],
    ['invisible', { loaded: false, visible: false }, '/img/hidden.jpg'],
  ])('ignores %s images', (_n, o, src) => {
    const s = cleanSite();
    pageAt(s, '/about').images.push(image(src, o));
    const r = analyze(s);
    expect(findingsOf(r, 'images.broken')).toHaveLength(0);
    expect(check(r, 'images.broken').status).toBe('passed');
  });
});
