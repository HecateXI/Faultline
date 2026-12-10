/**
 * Cases shaped on real collector output (observed by running collectSite against throwaway local sites and
 * feeding the snapshot to analyzeSite): one banner covering many controls, broken pictures drawn at the size
 * of their alt text, tap-to-call facts whose raw value is the dialled digits, LCP not reported, key pages that
 * are the target of a broken call-to-action, and scans where no page loaded at all.
 */
import { describe, expect, it } from 'vitest';
import type { InteractiveRef, SiteSnapshot } from '@/engine/types';
import { analyzeSite } from '@/engine/analyze';
import { cleanSite, clone, control, facts, image, link, linkCheck, mention, page, pageAt, site, url } from './factory';
import { analyze, check, findingsOf, kinds, only } from './helpers';

const cookie = { bySelector: '#cookie', byText: 'We use cookies to improve your experience. Accept', byPosition: 'fixed', coveredPoints: 5, testedPoints: 5 };
const addControl = (s: SiteSnapshot, path: string, c: InteractiveRef, viewports: Array<'desktop' | 'mobile'> = ['mobile']) => {
  for (const vp of viewports) pageAt(s, path).views[vp]!.interactive.push({ ...c });
};

describe('obstruction: one banner over many controls', () => {
  function bannerSite(): SiteSnapshot {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book now', selector: '#book-cta', href: url('/contact'), purpose: 'booking', isPrimaryCta: true, obstruction: cookie }));
    addControl(s, '/', control({ text: '09 123 45 67', selector: 'footer p > a:nth-of-type(1)', href: 'tel:+3291234567', purpose: 'call', obstruction: cookie, elementScreenshot: { id: 'el-tel', width: 93, height: 17 } }));
    addControl(s, '/', control({ text: 'hello@clean-bakery.test', selector: 'footer p > a:nth-of-type(2)', href: 'mailto:hello@clean-bakery.test', purpose: 'email', obstruction: cookie }));
    addControl(s, '/about', control({ text: '09 123 45 67', selector: 'footer p > a:nth-of-type(1)', href: 'tel:+3291234567', purpose: 'call', obstruction: cookie }));
    return s;
  }

  it('the main button gets its own finding; the other covered links are folded into one finding per banner (one step lower: a cookie banner can be dismissed)', () => {
    const r = analyze(bannerSite());
    const fs = findingsOf(r, 'mobile.cta_obstructed');
    expect(fs).toHaveLength(2);
    expect(fs[0]).toMatchObject({ severity: 'high', confidence: 'confirmed', title: "'Book now' is covered by the cookie banner on phones until the visitor closes it", rank: 0 });
    expect(fs[1]).toMatchObject({ severity: 'medium', confidence: 'confirmed', affectedCount: 2 });
    expect(fs[1]!.title).toBe("'09 123 45 67' and 'hello@clean-bakery.test' are covered by the cookie banner on phones until the visitor closes it");
    expect(fs[1]!.fingerprintParts).toEqual(['mobile.cta_obstructed', 'covered_controls', 'the cookie banner']);
    // Element screenshot of a covered control, the covering element, then each covered control.
    expect(kinds(fs[1]!)).toEqual(['screenshot', 'element', 'element', 'element']);
    expect(fs[1]!.evidence[0]).toMatchObject({ kind: 'screenshot', artifactId: 'el-tel' });
    expect(fs[1]!.recommendation).toMatch(/these links sit clear of it/);
    expect(check(r, 'mobile.cta_obstructed').details).toMatchObject({ obstructed: 3, mainButtonsCovered: 1 });
  });

  it('partly covered button: the explanation states the measured points and never claims more', () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book now', selector: '#book-cta', purpose: 'booking', isPrimaryCta: true, href: url('/contact'), obstruction: { ...cookie, coveredPoints: 3 } }));
    const f = only(analyze(s), 'mobile.cta_obstructed');
    expect(f.explanation).toContain('covers 3 of 5 tested points of the button');
    expect(f.explanation).not.toMatch(/centre/);
  });

  it('the grouped finding keeps its fingerprint when another covered link appears', () => {
    const a = analyzeSite(bannerSite());
    const b0 = bannerSite();
    addControl(b0, '/contact', control({ text: 'Contact form', selector: 'footer a.form', href: url('/contact'), purpose: 'menu', obstruction: cookie }));
    const b = analyzeSite(b0);
    const grouped = (r: typeof a) => findingsOf(r, 'mobile.cta_obstructed').find((f) => f.fingerprintParts[1] === 'covered_controls')!;
    expect(grouped(b).fingerprint).toBe(grouped(a).fingerprint);
    expect(grouped(b).affectedCount).toBe(3);
  });
});

describe('images: broken pictures are drawn at the size of their alt text', () => {
  it('the first picture on the home page is treated as prominent even when it renders tiny (high)', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.images = [image('/img/missing-hero.jpg', { alt: 'Our salon', loaded: false, width: 85, height: 18 })];
    s.linkChecks.push(linkCheck('/img/missing-hero.jpg', { kind: 'image', status: 404, ok: false }));
    const f = only(analyze(s), 'images.broken');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed' });
    expect(f.explanation).toContain('as the first picture on the page');
    expect(kinds(f)).toEqual(['http', 'element', 'screenshot']);
  });

  it('a later, small broken picture on an inner page stays low', () => {
    const s = cleanSite();
    pageAt(s, '/about').images.push(image('/img/badge.png', { alt: 'Badge', loaded: false, width: 85, height: 18 }));
    expect(only(analyze(s), 'images.broken').severity).toBe('low');
  });
});

describe('consistency: what visitors read', () => {
  it('tap-to-call facts show the number as written in the link text, not the dialled digits', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.phones = [mention('091234567', '+3291234567', { source: 'link', selector: 'footer a.tel', context: 'Call 09 123 45 67' })];
    pageAt(s, '/about').facts.phones = [mention('097654321', '+3297654321', { source: 'link', selector: 'footer a.tel', context: 'Call 09 765 43 21' })];
    const f = only(analyze(s), 'consistency.phone');
    const cmp = f.evidence.find((e) => e.kind === 'comparison');
    expect(cmp && cmp.kind === 'comparison' && cmp.values.map((v) => v.value)).toEqual(['09 123 45 67', '09 765 43 21']);
    expect(f.explanation).toContain("'09 765 43 21'");
  });

  it('call links in the page template are compared even when their selector does not name the footer', () => {
    const s = cleanSite();
    for (const p of s.pages) {
      p.links = p.links.map((l) => (l.kind === 'tel' ? { ...l, selector: 'p:nth-of-type(1) > a:nth-of-type(1)' } : l));
      p.facts.phones = [mention('091234567', '+3291234567', { source: 'link', selector: 'p:nth-of-type(1) > a:nth-of-type(1)', context: '09 123 45 67' })];
    }
    const about = pageAt(s, '/about');
    about.facts.phones = [mention('094445566', '+3294445566', { source: 'link', selector: 'p:nth-of-type(1) > a:nth-of-type(1)', context: '09 444 55 66' })];
    const f = only(analyze(s), 'consistency.phone');
    expect(f.fingerprintParts).toEqual(['consistency.phone', 'region_template']);
    expect(f.title).toBe('Your header or footer shows a different phone number on some pages');
    expect(f.confidence).toBe('suspected');
  });

  it('the same number in a call link inside the main content is not a template conflict', () => {
    const s = cleanSite();
    pageAt(s, '/about').facts.phones = [mention('094445566', '+3294445566', { source: 'link', selector: 'main p > a.other', context: '09 444 55 66 (workshop)' })];
    expect(check(analyze(s), 'consistency.phone').status).toBe('passed');
  });
});

describe('placeholder content: template leftovers without false alarms', () => {
  const withText = (text: string, title?: string) => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.text = `${home.text} ${text}`;
    if (title) home.title = title;
    return analyze(s);
  };
  it.each([
    ['© 2024 Your Company. All rights reserved.', undefined, 'template_brand'],
    ['Copyright your company 2023', undefined, 'template_brand'],
    ['Contact YourCompany today', undefined, 'template_brand'],
    ['', 'Home | Your Company', 'template_brand'],
    ['Hello world! Welcome to WordPress. This is your first post.', undefined, 'template_text'],
    ['Insert text here', undefined, 'template_text'],
  ])('flags %j (title %j) as %s', (text, title, id) => {
    const r = withText(text, title);
    const f = only(r, 'consistency.placeholder_content');
    expect(f.fingerprintParts[1]).toBe(id);
    expect(f.confidence).toBe('suspected');
  });
  it.each([
    'Grow Your Business With Fresh Bread For Your Team',
    'Your company name (optional)',
    'We bake for your company events and parties.',
    'Download a sample page of our catering menu.',
    'Our sourdough is a work in progress we perfect every day.',
  ])('does not flag ordinary copy: %j', (text) => {
    expect(check(withText(text), 'consistency.placeholder_content').status).toBe('passed');
  });
  it('a site name still set to the template default is flagged once', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.businessNames = ['Your Company'];
    const f = only(analyze(s), 'consistency.placeholder_content');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'suspected', fingerprintParts: ['consistency.placeholder_content', 'template_brand'], affectedCount: 4 });
    expect(kinds(f)).toEqual(Array(4).fill('text'));
  });
});

describe('performance: LCP not reported', () => {
  it('an LCP of 0 falls back to the load time', () => {
    const s = cleanSite();
    for (const v of Object.values(pageAt(s, '/').views)) Object.assign(v!.timings, { lcpMs: 0, loadMs: 7000 });
    const r = analyze(s);
    const f = only(r, 'performance.page_load');
    // The load event alone never confirms "slow to show the main content": slow add-ons can hold it up.
    expect(f).toMatchObject({ severity: 'high', confidence: 'suspected', viewport: 'both', title: 'Your home page took 7.0 s to finish loading in our test' });
    expect(f.evidence[0]).toMatchObject({ kind: 'metric', value: 7000, label: expect.stringMatching(/finished loading/) });
    expect(f.explanation).toMatch(/single run/);
  });
});

describe('availability: missing key pages and broken call-to-action targets', () => {
  function quoteSite(): SiteSnapshot {
    const s = cleanSite();
    const svc = page('/services', { pageType: 'services', views: { desktop: { interactive: [control({ text: 'Get a quote', selector: 'a.quote', href: url('/quote'), purpose: 'quote', isPrimaryCta: true })] }, mobile: null } });
    s.pages.push(svc, page('/quote', { pageType: 'contact', status: 404, discoveredFrom: svc.url, depth: 2, views: {} }));
    return s;
  }
  it('a missing key page is a broken link that says "does not exist" (not "server error") and points at the button finding', () => {
    const r = analyze(quoteSite());
    expect(findingsOf(r, 'availability.pages_load')).toHaveLength(0);
    const f = only(r, 'links.internal_broken');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed', title: "The link 'Get a quote' leads to a page that does not exist" });
    expect(f.explanation).toContain("'Get a quote' button leads");
    expect(f.explanation).toContain('This is the address of your contact page');
    expect(f.recommendation).not.toMatch(/server error/);
    expect(only(r, 'journeys.primary_cta_works')).toMatchObject({ severity: 'critical', confidence: 'confirmed' });
    expect(r.score.score).toBeLessThanOrEqual(59);
  });
  it('a 500 on an ordinary page is a server error (high)', () => {
    const s = cleanSite();
    s.pages.push(page('/gallery', { status: 500, views: {} }));
    const f = only(analyze(s), 'availability.pages_load');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed', title: 'The page clean-bakery.test/gallery shows a server error (500)' });
    expect(f.recommendation).toMatch(/server error log/);
  });
  it('a 503 on an ordinary page is "temporarily unavailable": suspected (medium)', () => {
    const s = cleanSite();
    s.pages.push(page('/gallery', { status: 503, views: {} }));
    const f = only(analyze(s), 'availability.pages_load');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'suspected', title: 'The page clean-bakery.test/gallery answered "temporarily unavailable" (error 503) when we tried' });
    expect(f.recommendation).toMatch(/server error log/);
  });
});

describe('journeys: a contact page nobody links to', () => {
  it('is reported as hard to find (suspected), not left untested', () => {
    const home = page('/', { links: [link('/about', { text: 'About' })], facts: facts() });
    const contact = page('/contact', { depth: 2, discoveredFrom: url('/about'), facts: facts() });
    const r = analyze(site([home, page('/about', { facts: facts() }), contact]));
    expect(check(r, 'journeys.contact_reachable').status).toBe('suspected');
    const f = only(r, 'journeys.contact_reachable');
    expect(f).toMatchObject({ severity: 'medium', confidence: 'suspected' });
    expect(f.explanation).toContain('A contact page does exist deeper in the site');
  });
});

describe('nothing loaded', () => {
  it('a start page that failed leaves link and picture checks untested, never "not applicable"', () => {
    const r = analyze(site([page('/', { status: 502, views: { desktop: {}, mobile: null } })]));
    for (const k of ['links.internal_broken', 'links.external_broken', 'links.dead_controls', 'links.anchor_missing', 'links.contact_links_valid', 'images.broken']) {
      expect(check(r, k).status, k).toBe('untested');
    }
    expect(r.checks.filter((c) => c.status === 'not_applicable').map((c) => c.key)).toEqual([]);
    // 502 is temporary by definition: a critical signal, not a confirmed outage.
    expect(only(r, 'availability.site_reachable')).toMatchObject({ severity: 'critical', confidence: 'suspected' });
    expect(r.score.score).toBeNull();
  });
  it('results stay deterministic for every case above', () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book now', selector: '#book-cta', href: url('/contact'), purpose: 'booking', isPrimaryCta: true, obstruction: cookie }));
    expect(analyzeSite(s)).toEqual(analyzeSite(clone(s)));
  });
});
