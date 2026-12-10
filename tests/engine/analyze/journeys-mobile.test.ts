import { describe, expect, it } from 'vitest';
import type { InteractiveRef, SiteSnapshot } from '@/engine/types';
import { cleanSite, control, facts, form, linkCheck, page, pageAt, site, url } from './factory';
import { analyze, check, kinds, only } from './helpers';
import { crowdedTarget } from '@/engine/analyze/detectors/mobile';

const addControl = (s: SiteSnapshot, path: string, c: InteractiveRef, viewports: Array<'desktop' | 'mobile'> = ['desktop', 'mobile']) => {
  for (const vp of viewports) pageAt(s, path).views[vp]!.interactive.push({ ...c });
};

describe('journeys: contact', () => {
  it('no contact method anywhere: suspected high, contact_reachable untested', () => {
    const p = page('/', { links: [], facts: facts() });
    const r = analyze(site([p, page('/about', { facts: facts() })]));
    expect(check(r, 'journeys.contact_method_present').status).toBe('suspected');
    expect(only(r, 'journeys.contact_method_present')).toMatchObject({ severity: 'high', confidence: 'suspected' });
    expect(check(r, 'journeys.contact_reachable').status).toBe('untested');
  });

  it('contact details on the home page itself make the contact page reachable', () => {
    const s = cleanSite();
    s.pages = s.pages.filter((p) => p.pageType !== 'contact');
    const r = analyze(s);
    expect(check(r, 'journeys.contact_reachable')).toMatchObject({ status: 'passed', summary: 'Contact details are shown on the home page itself.' });
  });

  it('contact page answering 500 with no contact details on the home page: critical confirmed', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.facts = facts();
    home.links = home.links.filter((l) => l.kind === 'http');
    home.forms = [];
    pageAt(s, '/contact').status = 500;
    const r = analyze(s);
    expect(check(r, 'journeys.contact_reachable').status).toBe('failed');
    const f = only(r, 'journeys.contact_reachable');
    expect(f).toMatchObject({ severity: 'critical', confidence: 'confirmed' });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', url: url('/contact'), status: 500, foundOn: url('/') });
  });
});

describe('journeys: primary call-to-action', () => {
  it('CTA pointing at a 404: critical confirmed with http + element screenshot evidence', () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book a table', selector: 'a.book', href: url('/reserve'), purpose: 'booking', isPrimaryCta: true, elementScreenshot: { id: 'el-book', width: 180, height: 50 } }));
    s.linkChecks.push(linkCheck('/reserve', { status: 404, ok: false }));
    const r = analyze(s);
    expect(check(r, 'journeys.primary_cta_works').status).toBe('failed');
    const f = only(r, 'journeys.primary_cta_works');
    expect(f).toMatchObject({ severity: 'critical', confidence: 'confirmed', viewport: 'both', title: "'Book a table' leads to an error page (404)", rank: 0 });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', url: url('/reserve'), status: 404, foundOn: url('/'), linkText: 'Book a table' });
    expect(f.evidence[1]).toMatchObject({ kind: 'screenshot', artifactId: 'el-book' });
    expect(f.impact).toMatch(/ready to book/);
  });

  it('CTA to an unreachable external booking tool (DNS failure) is broken; to a bot-protected one is only unverified', () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book online', selector: 'a.b1', href: 'https://old-booking.example/clean', purpose: 'booking', isPrimaryCta: true }));
    addControl(s, '/menu', control({ text: 'Order online', selector: 'a.b2', href: 'https://shop.example/clean', purpose: 'checkout', isPrimaryCta: true }));
    s.linkChecks.push(
      linkCheck('https://old-booking.example/clean', { kind: 'external', internal: false, status: null, ok: false, error: 'getaddrinfo ENOTFOUND old-booking.example' }),
      linkCheck('https://shop.example/clean', { kind: 'external', internal: false, status: 403, ok: false }),
    );
    const r = analyze(s);
    const f = only(r, 'journeys.primary_cta_works');
    // No answer at all (here: the domain did not resolve) can be a passing outage: suspected, worded as observed.
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'high', title: "'Book online' led to a page that did not open when we tried it" });
    expect(check(r, 'journeys.primary_cta_works').details).toMatchObject({ broken: 1, notVerified: 1, partiallyUntested: true });
  });

  it('CTA without destination or action: high suspected', () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Get a quote', selector: 'button.quote', tag: 'button', purpose: 'quote', isPrimaryCta: true, deadControlHint: true }), ['mobile']);
    const r = analyze(s);
    expect(check(r, 'journeys.primary_cta_works').status).toBe('suspected');
    expect(only(r, 'journeys.primary_cta_works')).toMatchObject({ severity: 'high', confidence: 'suspected', viewport: 'mobile' });
  });

  it('script-driven CTA without dead-control hint is unverified, not failed', () => {
    const s = cleanSite();
    for (const p of s.pages) for (const v of Object.values(p.views)) v!.interactive = v!.interactive.filter((c) => !c.isPrimaryCta);
    addControl(s, '/', control({ text: 'Book now', selector: 'button.widget', tag: 'button', purpose: 'booking', isPrimaryCta: true }));
    const r = analyze(s);
    expect(check(r, 'journeys.primary_cta_works').status).toBe('untested');
    expect(r.findings).toHaveLength(0);
  });
});

describe('journeys: forms', () => {
  it.each([[[]], [[form()]], [[form(), form({ selector: 'form.newsletter', purpose: 'newsletter' })]]])('forms_submission is always untested (%#)', (forms) => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = forms;
    const c = check(analyze(s), 'journeys.forms_submission');
    expect(c.status).toBe('untested');
    expect(c.details).toMatchObject({ formsFound: forms.length, reason: 'public scans are passive' });
  });
  it('contact form with several text fields and nothing to press: confirmed high (it cannot be sent at all)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ hasSubmitControl: false, submitText: null })];
    const r = analyze(s);
    expect(check(r, 'journeys.form_integrity').status).toBe('failed');
    const f = only(r, 'journeys.form_integrity');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed' });
    expect(f.explanation).toMatch(/cannot be sent with the Enter key/);
  });
  it('a one-field form without a button can still be sent with Enter: suspected only', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ hasSubmitControl: false, submitText: null, fields: [{ name: 'email', type: 'email', label: 'Email', required: true }] })];
    const r = analyze(s);
    expect(check(r, 'journeys.form_integrity').status).toBe('suspected');
    expect(only(r, 'journeys.form_integrity')).toMatchObject({ confidence: 'suspected' });
  });
  it('regression (shop /enquiry): a contact form that cannot be sent is not counted as a way to get in touch', () => {
    const s = cleanSite();
    for (const p of s.pages) { p.facts.phones = []; p.facts.emails = []; p.links = p.links.filter((l) => l.kind !== 'tel' && l.kind !== 'mailto'); p.forms = []; }
    pageAt(s, '/contact').forms = [form({ hasSubmitControl: false, submitText: null })];
    const r = analyze(s);
    expect(check(r, 'journeys.contact_method_present').status).toBe('suspected');
    pageAt(s, '/contact').forms = [form()];
    expect(check(analyze(s), 'journeys.contact_method_present').status).toBe('passed');
  });
  it('form sending to an internal URL known to be broken: confirmed high for a GET form, suspected for a POST form', () => {
    const s = cleanSite();
    s.linkChecks = s.linkChecks.filter((l) => !l.url.endsWith('/contact/send'));
    s.linkChecks.push(linkCheck('/contact/send', { status: 404, ok: false }));
    pageAt(s, '/contact').forms = [form({ action: url('/contact/send'), method: 'get' })];
    const r = analyze(s);
    expect(check(r, 'journeys.form_integrity').status).toBe('failed');
    const f = only(r, 'journeys.form_integrity');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed' });
    expect(kinds(f)).toEqual(['http', 'element']);
    // We only ever open the address; a POST handler may answer a plain visit with 404 and still accept submissions.
    pageAt(s, '/contact').forms = [form({ action: url('/contact/send'), method: 'post' })];
    const r2 = analyze(s);
    expect(check(r2, 'journeys.form_integrity').status).toBe('suspected');
    expect(only(r2, 'journeys.form_integrity')).toMatchObject({ severity: 'medium', confidence: 'suspected' });
  });
  it('only newsletter/search forms: form_integrity not applicable', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ purpose: 'newsletter', selector: 'form.nl' })];
    expect(check(analyze(s), 'journeys.form_integrity').status).toBe('not_applicable');
  });
});

const cookieBanner = { bySelector: 'div#cookie-consent', byText: 'We use cookies to improve your experience. Accept all', byPosition: 'fixed', coveredPoints: 5, testedPoints: 5 };

describe('mobile', () => {
  it('missing viewport meta tag: confirmed', () => {
    const s = cleanSite();
    for (const p of s.pages) p.views.mobile!.hasViewportMeta = false;
    const r = analyze(s);
    expect(check(r, 'mobile.viewport_meta').status).toBe('failed');
    expect(only(r, 'mobile.viewport_meta')).toMatchObject({ confidence: 'confirmed', severity: 'high', viewport: 'mobile' });
  });

  it('horizontal overflow > 8 px: confirmed, cites the culprit and shows the phone screenshot', () => {
    const s = cleanSite();
    Object.assign(pageAt(s, '/menu').views.mobile!, { horizontalOverflowPx: 42, overflowCulprits: [{ selector: 'table.price-list', rightEdgePx: 432 }] });
    const r = analyze(s);
    const f = only(r, 'mobile.horizontal_overflow');
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'medium', viewport: 'mobile' });
    expect(f.explanation).toContain('table.price-list');
    expect(kinds(f)).toEqual(['metric', 'element', 'screenshot']);
    expect(f.evidence[0]).toMatchObject({ kind: 'metric', value: 42, unit: 'px', threshold: 8 });
    expect(f.evidence[2]).toMatchObject({ kind: 'screenshot', viewport: 'mobile', artifactId: 'shot-mobile-menu' });
  });

  it('overflow of 8 px or less passes', () => {
    const s = cleanSite();
    pageAt(s, '/menu').views.mobile!.horizontalOverflowPx = 8;
    expect(check(analyze(s), 'mobile.horizontal_overflow').status).toBe('passed');
  });

  it("'Book now' covered by the cookie banner on phones: high confirmed (dismissible), the cover described in words", () => {
    const s = cleanSite();
    addControl(s, '/', control({ text: 'Book now', selector: 'a.book', href: url('/contact'), purpose: 'booking', isPrimaryCta: true, rect: { x: 20, y: 700, width: 350, height: 52 }, obstruction: cookieBanner }), ['mobile']);
    const r = analyze(s);
    expect(check(r, 'mobile.cta_obstructed').status).toBe('failed');
    const f = only(r, 'mobile.cta_obstructed');
    expect(f).toMatchObject({ severity: 'high', confidence: 'confirmed', viewport: 'mobile', title: "'Book now' is covered by the cookie banner on phones until the visitor closes it" });
    expect(f.explanation).toContain("a fixed banner containing the text 'We use cookies to improve your experience. Accept all'");
    expect(f.explanation).toContain('until the visitor accepts or closes the cookie banner');
    expect(f.evidence[0]).toMatchObject({ kind: 'screenshot', viewport: 'mobile', artifactId: 'shot-mobile-home', highlight: { x: 20, y: 700, width: 350, height: 52 } });
    expect(f.reproSteps[0]).toMatch(/390 px wide/);
    expect(check(r, 'layout.cta_obstructed').status).toBe('passed');
  });

  it('desktop obstruction is reported under layout.cta_obstructed (chat widget over a call button: high)', () => {
    const s = cleanSite();
    addControl(s, '/contact', control({ text: 'Call us', selector: 'a.call', href: 'tel:+3291234567', purpose: 'call', obstruction: { bySelector: 'iframe#chat-widget', byText: '', byPosition: 'fixed', coveredPoints: 2, testedPoints: 5 } }), ['desktop']);
    const r = analyze(s);
    const f = only(r, 'layout.cta_obstructed');
    expect(f).toMatchObject({ severity: 'high', category: 'navigation', viewport: 'desktop' });
    expect(f.title).toBe("'Call us' is covered by the chat widget on desktop screens");
    expect(check(r, 'mobile.cta_obstructed').status).toBe('passed');
  });

  it('small tap targets: reported for crowded main buttons (medium), ignored when few and minor', () => {
    // Undersized controls stacked 18 px apart: their 24 px circles overlap (WCAG 2.5.8 fails).
    const tight = (i: number) => ({ x: 20, y: 600 + i * 18, width: 60, height: 16 });
    const s = cleanSite();
    pageAt(s, '/').views.mobile!.interactive.forEach((c) => { if (c.isPrimaryCta) Object.assign(c, { smallTapTarget: true, rect: tight(0) }); });
    pageAt(s, '/').views.mobile!.interactive.push(control({ text: 'Neighbour', selector: 'a.neighbour', rect: tight(1) }));
    const r = analyze(s);
    expect(only(r, 'mobile.tap_targets')).toMatchObject({ severity: 'medium', confidence: 'confirmed' });

    const s2 = cleanSite();
    pageAt(s2, '/').views.mobile!.interactive.push(control({ text: 'Privacy', selector: 'a.privacy', smallTapTarget: true, rect: tight(0) }), control({ text: 'Terms', selector: 'a.terms', smallTapTarget: true, rect: tight(1) }));
    expect(check(analyze(s2), 'mobile.tap_targets').status).toBe('passed');

    const s3 = cleanSite();
    for (let i = 0; i < 12; i++) pageAt(s3, '/about').views.mobile!.interactive.push(control({ text: `Tag ${i}`, selector: `a.tag${i}`, smallTapTarget: true, rect: tight(i) }));
    expect(only(analyze(s3), 'mobile.tap_targets').severity).toBe('low');
  });

  it('regression (shop breadcrumbs): small links with enough space around them pass (WCAG 2.5.8 spacing exception)', () => {
    const s = cleanSite();
    const crumbs = ['Shop', 'Aprons', 'Linen apron'].map((text, i) => control({ text, selector: `nav.crumbs a:nth-of-type(${i + 1})`, purpose: 'menu', smallTapTarget: true, rect: { x: 20 + i * 70, y: 198, width: 37, height: 19 } }));
    for (const p of s.pages) p.views.mobile!.interactive.push(...crumbs);
    const r = analyze(s);
    expect(check(r, 'mobile.tap_targets').status).toBe('passed');
    expect(check(r, 'mobile.tap_targets').details).toMatchObject({ small: 0 });
    expect(crowdedTarget(crumbs[0]!, crumbs)).toBe(false);
    expect(crowdedTarget(crumbs[0]!, [...crumbs, control({ text: 'x', rect: { x: 20, y: 219, width: 37, height: 19 } })])).toBe(true);
  });

  it('small text ratio above 0.3: suspected low', () => {
    const s = cleanSite();
    pageAt(s, '/about').views.mobile!.smallTextRatio = 0.45;
    const r = analyze(s);
    expect(check(r, 'mobile.text_size').status).toBe('suspected');
    expect(only(r, 'mobile.text_size')).toMatchObject({ severity: 'low', confidence: 'suspected' });
  });
});
