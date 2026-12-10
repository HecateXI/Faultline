/**
 * False-positive hunt: realistic situations in which a naive detector would tell a business owner that something
 * on their site is broken when it is not, or would state as certain what is only a signal. Each case starts from
 * the clean bakery and changes one thing. The expectation is either no finding at all, or a finding that is
 * 'suspected' and worded as a signal.
 */
import { describe, expect, it } from 'vitest';
import type { FailedRequest, SiteSnapshot } from '@/engine/types';
import { checkDeduction, computeScore } from '@/engine/analyze';
import { telProblem } from '@/engine/analyze/detectors/links';
import { phoneKey } from '@/engine/analyze/detectors/consistency';
import { analyze, check, findingsOf, only } from './helpers';
import { cleanSite, control, facts, form, hours, image, link, linkCheck, mention, page, pageAt, price, site, url } from './factory';

const failed = (o: Partial<FailedRequest>): FailedRequest => ({ url: url('/x'), resourceType: 'script', status: 404, failure: null, sameOrigin: true, ...o });
const confirmedOf = (s: SiteSnapshot) => analyze(s).findings.filter((f) => f.confidence === 'confirmed');

/* ------------------------------------------------------------------ links */

describe('in-page links that are not jumps to a missing section', () => {
  it.each([
    ['hash-router route', '#/category/aprons'],
    ['hashbang route', '#!/shop'],
    ['page-builder pop-up action', '#elementor-action%3Aaction%3Dpopup%3Aopen%26settings%3DeyJpZCI6IjEyIn0%3D'],
    ['"#top" (browsers scroll to the top without a target)', '#top'],
    ['text fragment', '#:~:text=opening%20hours'],
  ])('%s is never reported as a missing anchor', (_n, href) => {
    const s = cleanSite();
    // An older collector (or another one) could still mark these as "target missing".
    pageAt(s, '/').links.push(link(href, { text: 'Shop the collection', anchorTargetExists: false }));
    const r = analyze(s);
    expect(findingsOf(r, 'links.anchor_missing')).toHaveLength(0);
    expect(check(r, 'links.anchor_missing').status).not.toBe('failed');
  });

  it('a "Skip to content" keyboard link whose target is missing is not reported as a broken jump link', () => {
    const s = cleanSite();
    pageAt(s, '/').links.push(link('#main-content', { text: 'Skip to content', inNav: true, anchorTargetExists: false }));
    expect(findingsOf(analyze(s), 'links.anchor_missing')).toHaveLength(0);
  });

  it('a real jump link to a missing section is still reported (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/').links.push(link('#pricing', { text: 'See our prices', anchorTargetExists: false }));
    expect(only(analyze(s), 'links.anchor_missing').confidence).toBe('confirmed');
  });

  it('a CTA pointing at a hash route is not "dead"', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.links.push(link('#/category/all', { text: 'Book a tasting', selector: 'a.hero-cta', anchorTargetExists: false }));
    home.views.desktop!.interactive.push(control({ text: 'Book a tasting', selector: 'a.hero-cta', href: '#/category/all', purpose: 'booking', isPrimaryCta: true }));
    expect(findingsOf(analyze(s), 'journeys.primary_cta_works')).toHaveLength(0);
  });
});

describe('menus: a "#" item that opens a drop-down sub-menu', () => {
  const withMenu = (nextHidden: boolean) => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    const parent = link('#', { text: 'Cakes', inNav: true, selector: 'nav li.cakes > a' });
    const sub = link('/cakes/wedding', { text: 'Wedding cakes', inNav: true, selector: 'nav li.cakes ul a.wedding' });
    // The sub-menu link follows its parent in the document.
    home.links.splice(1, 0, parent, sub);
    home.views.desktop!.interactive.push(control({ text: 'Cakes', selector: 'nav li.cakes > a', href: '#', purpose: 'menu', deadControlHint: true, rect: { x: 300, y: 10, width: 80, height: 40 } }));
    if (!nextHidden) home.views.desktop!.interactive.push(control({ text: 'Wedding cakes', selector: 'nav li.cakes ul a.wedding', href: url('/cakes/wedding'), purpose: 'menu', rect: { x: 300, y: 60, width: 120, height: 40 } }));
    return s;
  };
  it('is working as designed when the next menu link is hidden until hover: no dead-control finding', () => {
    const r = analyze(withMenu(true));
    expect(findingsOf(r, 'links.dead_controls')).toHaveLength(0);
    expect(check(r, 'links.dead_controls').status).toBe('passed');
  });
  it('a "#" menu item with nothing hidden behind it is still a suspected dead control (recall control)', () => {
    const f = only(analyze(withMenu(false)), 'links.dead_controls');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toMatch(/does not appear to/);
  });
});

describe('tap-to-call links with extensions, pauses or letters', () => {
  it.each([
    ['tel:+12127365000;ext=89'], ['tel:+12127365000,89'], ['tel:+12127365000p89'], ['tel:+1-212-736-5000 ext. 89'], ['tel:1-800-FLOWERS'],
  ])('%s is a dialable number', (href) => {
    expect(telProblem(href)).toBeNull();
  });
  it('genuinely broken tel: links are still caught (recall control)', () => {
    expect(telProblem('tel:')).not.toBeNull();
    expect(telProblem('tel:call-us-now')).not.toBeNull();
    expect(telProblem('tel:12')).not.toBeNull();
  });
  it('an extension in the link address but not in the visible text is not "shows one number, dials another"', () => {
    expect(phoneKey('tel:+12127365000;ext=89')).toBe(phoneKey('+1 212 736 5000'));
    expect(phoneKey('+1 212 736 5000 ext. 89')).toBe(phoneKey('+1 212 736 5000'));
    const s = cleanSite();
    for (const p of s.pages) {
      p.links.push(link('tel:+12127365000,89', { text: '+1 212 736 5000 ext. 89', inNav: true, selector: 'footer a.tel-us' }));
      p.facts.phones.push(mention('+1 212 736 5000 ext. 89', '+12127365000', { source: 'text', context: 'US office: +1 212 736 5000 ext. 89' }));
    }
    const r = analyze(s);
    expect(findingsOf(r, 'consistency.phone')).toHaveLength(0);
    expect(findingsOf(r, 'links.contact_links_valid')).toHaveLength(0);
  });
  it('the same number written nationally and internationally is one number', () => {
    expect(phoneKey('02/123.45.67')).toBe(phoneKey('+32 2 123 45 67'));
    expect(phoneKey('+32 (0)2 123 45 67')).toBe(phoneKey('tel:+3221234567'));
  });
});

describe('external links that block automated visitors', () => {
  it('a social profile answering 404 to our HEAD/GET check is not reported as broken', () => {
    const s = cleanSite();
    s.linkChecks = s.linkChecks.map((lc) => lc.url.includes('instagram') ? { ...lc, status: 404, ok: false } : lc);
    const r = analyze(s);
    expect(findingsOf(r, 'links.external_broken')).toHaveLength(0);
    expect(check(r, 'links.external_broken').status).not.toBe('failed');
  });
  it.each([502, 503, 504])('an internal link answering %i to an automated check is not judged', (status) => {
    const s = cleanSite();
    pageAt(s, '/about').links.push(link('/brochure.pdf', { text: 'Our brochure' }));
    s.linkChecks.push(linkCheck('/brochure.pdf', { kind: 'document', status, ok: false, method: 'GET' }));
    expect(findingsOf(analyze(s), 'links.internal_broken')).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ images */

describe('pictures that have not loaded are not necessarily broken', () => {
  it('no picture data but no error answer (a lazy slider picture): suspected and worded as a signal', () => {
    const s = cleanSite();
    pageAt(s, '/').images.push(image('/img/slide-3.jpg', { loaded: false, alt: 'Slide 3: our wedding cakes', width: 800, height: 500 }));
    const r = analyze(s);
    const f = only(r, 'images.broken');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toMatch(/did not display when we loaded/);
    expect(f.explanation).toMatch(/load late|loads late/);
    expect(check(r, 'images.broken').status).toBe('suspected');
  });
  it('the same picture with a 404 answer recorded by the browser is confirmed (recall control)', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.images.push(image('/img/team.jpg', { loaded: false, alt: 'Our team', width: 800, height: 500 }));
    home.views.desktop!.failedRequests = [failed({ url: url('/img/team.jpg'), resourceType: 'image', status: 404 })];
    const f = only(analyze(s), 'images.broken');
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'high' });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', status: 404, url: url('/img/team.jpg') });
  });
  it('a picture our own guard refused to fetch (a private address) is never reported', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.images.push(image('http://192.168.1.20/logo.png', { loaded: false, alt: 'Logo' }));
    home.views.desktop!.failedRequests = [failed({ url: 'http://192.168.1.20/logo.png', resourceType: 'image', status: null, failure: 'blocked: private address', blockedByGuard: true, sameOrigin: false })];
    const r = analyze(s);
    expect(findingsOf(r, 'images.broken')).toHaveLength(0);
    expect(check(r, 'images.broken').status).toBe('passed');
  });
  it('a picture host that answers 403 to our browser (bot protection) gives a suspected finding at most', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.images.push(image('https://cdn.example-images.net/hero.jpg', { loaded: false, alt: 'Hero' }));
    home.views.desktop!.failedRequests = [failed({ url: 'https://cdn.example-images.net/hero.jpg', resourceType: 'image', status: 403, sameOrigin: false })];
    expect(only(analyze(s), 'images.broken').confidence).toBe('suspected');
  });
});

/* ------------------------------------------------------------------ errors */

describe('script errors', () => {
  it('a third-party error on a page with a control we could not see a handler for stays suspected (two weak signals are not proof)', () => {
    const s = cleanSite();
    const v = pageAt(s, '/menu').views.desktop!;
    v.pageErrors = ["TypeError: Cannot read properties of undefined (reading 'init')\n    at https://widget.chat-provider.example/w.js:1:200"];
    v.interactive.push(control({ text: 'Menu', selector: 'button.burger', tag: 'button', purpose: 'menu', deadControlHint: true }));
    const r = analyze(s);
    const f = only(r, 'errors.console_errors');
    expect(f.confidence).toBe('suspected');
    expect(f.severity).not.toBe('high');
    expect(check(r, 'errors.console_errors').status).toBe('suspected');
  });
  it("an error in the site's own code that followed a request our guard refused is not confirmed", () => {
    const s = cleanSite();
    const v = pageAt(s, '/menu').views.desktop!;
    v.failedRequests = [failed({ url: 'http://10.0.0.5/booking-widget.js', status: null, failure: 'blocked: private address', blockedByGuard: true, sameOrigin: false })];
    v.pageErrors = [`ReferenceError: BookingWidget is not defined\n    at ${url('/menu')}:40:3`];
    const f = only(analyze(s), 'errors.console_errors');
    expect(f.confidence).toBe('suspected');
    expect(f.explanation).toMatch(/refused one of the requests/);
  });
  it("an error in the site's own code with no guard involvement is still confirmed (recall control)", () => {
    const s = cleanSite();
    pageAt(s, '/menu').views.desktop!.pageErrors = [`TypeError: Cannot read properties of null (reading 'addEventListener')\n    at ${url('/menu')}:57:41`];
    expect(only(analyze(s), 'errors.console_errors').confidence).toBe('confirmed');
  });
});

describe('visible error text in ordinary writing', () => {
  it.each([
    ['an IT company describing its services', '/services', 'We offer application error monitoring and uptime checks for the servers of small businesses.'],
    ['an FAQ question', '/contact', 'Something went wrong with my order, can I try again?'],
    ['a long paragraph that mentions an error in passing', '/about', 'Since 1998 we have repaired thousands of machines, and when something went wrong with a delivery we always made it right; our customers know they can try again with us without paying twice for the same error.'],
  ])('%s is not reported', (_n, path, text) => {
    const s = cleanSite();
    const p = s.pages.find((x) => x.url === url(path)) ?? page(path);
    if (!s.pages.includes(p)) s.pages.push(p);
    p.views.desktop!.visibleErrorTexts = [{ text, selector: 'main p' }];
    const r = analyze(s);
    expect(findingsOf(r, 'errors.visible_error_text')).toHaveLength(0);
    expect(check(r, 'errors.visible_error_text').status).toBe('passed');
  });
  it('a short "something went wrong" message is a suspected finding, one step less severe', () => {
    const s = cleanSite();
    pageAt(s, '/contact').views.desktop!.visibleErrorTexts = [{ text: 'Oops! Something went wrong. Please try again later.', selector: 'div.booking-widget' }];
    const f = only(analyze(s), 'errors.visible_error_text');
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'high' });
    expect(f.title).toMatch(/looks like an error message/);
  });
  it('technical error output (file, line number, SQL code) stays confirmed and critical on a key page (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').views.desktop!.visibleErrorTexts = [{ text: 'Fatal error: Uncaught PDOException: SQLSTATE[HY000] [2002] Connection refused in /var/www/html/db.php:12', selector: 'main' }];
    expect(only(analyze(s), 'errors.visible_error_text')).toMatchObject({ confidence: 'confirmed', severity: 'critical' });
  });
});

describe('failed requests and mixed content', () => {
  it('a data request answered "not found" is suspected and low (it may be allowed to be missing)', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.failedRequests = [failed({ url: url('/wp-json/optional-addon/v1/status'), resourceType: 'fetch', status: 404 })];
    const r = analyze(s);
    expect(only(r, 'errors.failed_requests')).toMatchObject({ confidence: 'suspected', severity: 'low' });
    expect(check(r, 'errors.failed_requests').status).toBe('suspected');
  });
  it('a data request answered with a server error stays confirmed (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.failedRequests = [failed({ url: url('/api/schedule'), resourceType: 'fetch', status: 500 })];
    expect(only(analyze(s), 'errors.failed_requests').confidence).toBe('confirmed');
  });
  it('http:// pictures that the browser upgraded to https and displayed are not mixed content', () => {
    const s = cleanSite();
    const about = pageAt(s, '/about');
    about.images.push(image('http://cdn.clean-bakery.test/team.jpg'));
    about.views.desktop!.consoleErrors = [{ level: 'warning', text: "Mixed Content: The page at 'https://clean-bakery.test/about' was loaded over HTTPS, but requested an insecure element 'http://cdn.clean-bakery.test/team.jpg'. This request was automatically upgraded to HTTPS, For more information see https://blog.chromium.org/2019/10/no-more-mixed-messages-about-https.html" }];
    const r = analyze(s);
    expect(findingsOf(r, 'errors.mixed_content')).toHaveLength(0);
    expect(check(r, 'errors.mixed_content').status).toBe('passed');
  });
  it('a blocked insecure script is still reported (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/about').views.desktop!.consoleErrors = [{ level: 'error', text: "Mixed Content: The page at 'https://clean-bakery.test/about' was loaded over HTTPS, but requested an insecure script 'http://cdn.clean-bakery.test/app.js'. This request has been blocked; the content must be served over HTTPS." }];
    expect(only(analyze(s), 'errors.mixed_content')).toMatchObject({ confidence: 'confirmed', fingerprintParts: ['errors.mixed_content', 'active'] });
  });
});

/* ------------------------------------------------------------------ availability */

describe('temporary failures are signals, not confirmed outages', () => {
  it('a start page that timed out (blocked as unreachable) is suspected, not "your website could not be opened"', () => {
    const s = site([page('/', { status: null, navError: 'timeout: the page did not finish loading in time', views: {} })], { blocked: { reason: 'unreachable', detail: 'timeout: the page did not finish loading in time' } });
    const r = analyze(s);
    const f = only(r, 'availability.site_reachable');
    expect(f.confidence).toBe('suspected');
    expect(f.title).not.toMatch(/could not be opened/);
    expect(check(r, 'availability.site_reachable').status).toBe('suspected');
  });
  it('a start page whose domain does not exist is still a confirmed critical finding (recall control)', () => {
    const s = site([page('/', { status: null, navError: 'net::ERR_NAME_NOT_RESOLVED', views: {} })], { blocked: { reason: 'unreachable', detail: 'The domain could not be found.' } });
    expect(only(analyze(s), 'availability.site_reachable')).toMatchObject({ confidence: 'confirmed', severity: 'critical' });
  });
  it('an https start address that refuses the connection (an http-only site, which browsers fall back to) is suspected', () => {
    const s = site([page('/', { status: null, navError: 'net::ERR_CONNECTION_REFUSED', views: {} })], { blocked: { reason: 'unreachable', detail: 'net::ERR_CONNECTION_REFUSED' } });
    const f = only(analyze(s), 'availability.site_reachable');
    expect(f.confidence).toBe('suspected');
    expect(f.explanation).toMatch(/fall back to http/);
  });
  it('an http address that stays on http is reported as a missing redirect, never as "no secure version"', () => {
    const p = page('/', { url: 'http://plain.test/', finalUrl: 'http://plain.test/' });
    const r = analyze(site([p], { origin: 'http://plain.test', target: { url: 'http://plain.test/', kind: 'public' } }));
    const f = only(r, 'availability.https');
    expect(f.title).toBe('Your website does not switch visitors to a secure (https) connection');
    expect(f.explanation).toMatch(/did not test whether a secure version/);
    expect(f.severity).toBe('medium');
  });
  it('a start page answering 503 (maintenance mode, a firewall) is suspected', () => {
    const s = cleanSite();
    Object.assign(pageAt(s, '/'), { status: 503 });
    const r = analyze(s);
    expect(only(r, 'availability.site_reachable').confidence).toBe('suspected');
    expect(check(r, 'availability.site_reachable').status).toBe('suspected');
  });
  it.each([502, 503, 504])('an inner page answering %i is a suspected "temporarily unavailable"', (status) => {
    const s = cleanSite();
    s.pages.push(page('/blog', { status, views: {} }));
    const f = only(analyze(s), 'availability.pages_load');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toMatch(/temporarily unavailable/);
  });
  it('an inner page answering 500 is still confirmed (recall control)', () => {
    const s = cleanSite();
    s.pages.push(page('/blog', { status: 500, views: {} }));
    expect(only(analyze(s), 'availability.pages_load').confidence).toBe('confirmed');
  });
  it('a blog post about "404 pages" is not a soft 404', () => {
    const s = cleanSite();
    s.pages.push(page('/blog/what-a-404-page-should-say', {
      title: 'What a 404 page should say | Clean Bakery blog',
      text: `When a page is not found, a good 404 page helps visitors along. ${'We explain what to write on it, how to link back to your shop and why a friendly tone matters. '.repeat(12)}`,
    }));
    expect(findingsOf(analyze(s), 'availability.pages_load')).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ journeys */

describe('customer journeys', () => {
  it('a POST contact form whose address answers 404 to a plain visit is suspected (form handlers often do that)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ action: url('/contact/send'), method: 'post' })];
    s.linkChecks = s.linkChecks.map((lc) => lc.url === url('/contact/send') ? { ...lc, status: 404, ok: false, inconclusive: false } : lc);
    const r = analyze(s);
    const f = only(r, 'journeys.form_integrity');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toMatch(/may send/);
    expect(check(r, 'journeys.form_integrity').status).toBe('suspected');
  });
  it('a GET form whose address answers 404 is confirmed: a visitor gets exactly that (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ action: url('/contact/send'), method: 'get' })];
    s.linkChecks = s.linkChecks.map((lc) => lc.url === url('/contact/send') ? { ...lc, status: 404, ok: false, inconclusive: false } : lc);
    expect(only(analyze(s), 'journeys.form_integrity').confidence).toBe('confirmed');
  });
  it('a checkout button that leads to a server error is suspected: we open checkout with an empty basket', () => {
    const s = cleanSite();
    const cart = page('/cart', { pageType: 'other' });
    cart.views.desktop!.interactive = [control({ text: 'Checkout', selector: 'a.checkout', href: url('/checkout'), purpose: 'checkout', isPrimaryCta: true })];
    s.pages.push(cart, page('/checkout', { pageType: 'checkout', status: 500, views: {} }));
    const f = findingsOf(analyze(s), 'journeys.primary_cta_works').find((x) => /Checkout/.test(x.title))!;
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'high' });
    expect(f.explanation).toMatch(/empty basket/);
    expect(f.reproSteps.join(' ')).toMatch(/Add a product/);
  });
  it('a booking button leading to a 404 stays confirmed critical (recall control)', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.views.desktop!.interactive.push(control({ text: 'Book a table', selector: 'a.book', href: url('/book'), purpose: 'booking', isPrimaryCta: true }));
    s.pages.push(page('/book', { status: 404, views: {} }));
    const f = findingsOf(analyze(s), 'journeys.primary_cta_works').find((x) => /Book a table/.test(x.title))!;
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'critical' });
  });
  it('a business reachable only by WhatsApp has a way to get in touch', () => {
    const s = cleanSite();
    for (const p of s.pages) {
      p.links = p.links.filter((l) => l.kind !== 'tel' && l.kind !== 'mailto');
      p.facts = facts({ addresses: [mention('Kerkstraat 12, 9000 Gent', 'kerkstraat 12 9000 gent')] });
      p.forms = [];
    }
    pageAt(s, '/').links.push(link('https://wa.me/3291234567', { text: 'WhatsApp us', internal: false }));
    const r = analyze(s);
    expect(findingsOf(r, 'journeys.contact_method_present')).toHaveLength(0);
    expect(check(r, 'journeys.contact_method_present').status).toBe('passed');
  });
  it('a site with only a street address is suspected, and does not claim there is no way at all to reach the business', () => {
    const s = cleanSite();
    for (const p of s.pages) {
      p.links = p.links.filter((l) => l.kind !== 'tel' && l.kind !== 'mailto');
      p.facts = facts({ addresses: [mention('Kerkstraat 12, 9000 Gent', 'kerkstraat 12 9000 gent')] });
      p.forms = [];
    }
    const f = only(analyze(s), 'journeys.contact_method_present');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toBe('We could not find a phone number, email address or contact form on your site');
    expect(f.explanation).toMatch(/street address/);
  });
});

/* ------------------------------------------------------------------ covered buttons */

describe('a cookie banner over the main button', () => {
  const cookie = { bySelector: 'div#cookie-banner', byText: 'We use cookies. Accept all', byPosition: 'fixed', coveredPoints: 5, testedPoints: 5 };
  const bookNow = () => control({ text: 'Book now', selector: 'a.book', href: url('/contact'), purpose: 'booking', isPrimaryCta: true, obstruction: cookie });
  it('is described as covering the button until the visitor closes it, and tempered when the banner shows an obvious accept button', () => {
    const s = cleanSite();
    const v = pageAt(s, '/').views.mobile!;
    v.interactive.push(bookNow(), control({ text: 'Accept all', selector: 'div#cookie-banner > button', tag: 'button', rect: { x: 20, y: 780, width: 160, height: 44 } }));
    const f = only(analyze(s), 'mobile.cta_obstructed');
    expect(f.title).toMatch(/until the visitor closes it$/);
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'medium' });
    expect(f.explanation).toMatch(/first-time visitor/);
  });
  it('without a visible accept button it stays one step below a permanent cover (high)', () => {
    const s = cleanSite();
    pageAt(s, '/').views.mobile!.interactive.push(bookNow());
    expect(only(analyze(s), 'mobile.cta_obstructed').severity).toBe('high');
  });
  it('a sticky booking bar that covers an in-page "Book now" and offers the same action itself is not a problem', () => {
    const s = cleanSite();
    const bar = { bySelector: 'div.sticky-book', byText: 'Book now', byPosition: 'fixed', coveredPoints: 5, testedPoints: 5 };
    pageAt(s, '/').views.mobile!.interactive.push(
      control({ ...bookNow(), obstruction: bar }),
      control({ text: 'Book now', selector: 'div.sticky-book > a', href: url('/contact'), purpose: 'booking', isPrimaryCta: true, rect: { x: 0, y: 790, width: 390, height: 54 } }),
    );
    const r = analyze(s);
    expect(findingsOf(r, 'mobile.cta_obstructed')).toHaveLength(0);
    expect(check(r, 'mobile.cta_obstructed').status).toBe('passed');
  });
  it('a chat widget that stays on top of the button is not softened (critical)', () => {
    const s = cleanSite();
    pageAt(s, '/').views.mobile!.interactive.push(control({ ...bookNow(), obstruction: { bySelector: 'iframe#chat-widget', byText: '', byPosition: 'fixed', coveredPoints: 5, testedPoints: 5 } }));
    const f = only(analyze(s), 'mobile.cta_obstructed');
    expect(f.severity).toBe('critical');
    expect(f.title).not.toMatch(/until/);
  });
});

/* ------------------------------------------------------------------ performance */

describe('lab timings from one run', () => {
  it('a slow server answer on one screen size while the other was quick (a cold cache) is suspected', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.views.desktop!.timings = { ...home.views.desktop!.timings, ttfbMs: 3100 };
    home.views.mobile!.timings = { ...home.views.mobile!.timings, ttfbMs: 300 };
    const r = analyze(s);
    const f = only(r, 'performance.server_response');
    expect(f.confidence).toBe('suspected');
    expect(f.explanation).toMatch(/one-off/);
    expect(check(r, 'performance.server_response').status).toBe('suspected');
  });
  it('a slow main-content time on one screen size while the other was fast is suspected', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.views.desktop!.timings = { ...home.views.desktop!.timings, lcpMs: 6800 };
    home.views.mobile!.timings = { ...home.views.mobile!.timings, lcpMs: 1100 };
    expect(only(analyze(s), 'performance.page_load').confidence).toBe('suspected');
  });
  it('a slow load event without a paint timing (a slow map or chat add-on) is suspected and does not claim the content was late', () => {
    const s = cleanSite();
    for (const vp of ['desktop', 'mobile'] as const) {
      const v = pageAt(s, '/about').views[vp]!;
      v.timings = { ...v.timings, lcpMs: null, loadMs: 7400 };
    }
    const f = only(analyze(s), 'performance.page_load');
    expect(f.confidence).toBe('suspected');
    expect(f.title).toMatch(/to finish loading/);
    expect(f.title).not.toMatch(/main content/);
  });
  it('slow on both screen sizes stays confirmed (recall control)', () => {
    const s = cleanSite();
    for (const vp of ['desktop', 'mobile'] as const) {
      const v = pageAt(s, '/about').views[vp]!;
      v.timings = { ...v.timings, lcpMs: 4800, ttfbMs: 4500 };
    }
    const r = analyze(s);
    expect(only(r, 'performance.page_load').confidence).toBe('confirmed');
    expect(only(r, 'performance.server_response').confidence).toBe('confirmed');
  });
  it('"slower than recommended" (2.5 to 4 s once) is a low-severity signal', () => {
    const s = cleanSite();
    const v = pageAt(s, '/about').views.mobile!;
    v.timings = { ...v.timings, lcpMs: 3200 };
    expect(only(analyze(s), 'performance.page_load')).toMatchObject({ confidence: 'suspected', severity: 'low' });
  });
});

/* ------------------------------------------------------------------ consistency */

describe('business information that differs on purpose', () => {
  it('a price without VAT on one page and with VAT on another is one price', () => {
    const s = cleanSite();
    pageAt(s, '/menu').facts.prices.push(price('Wedding cake tasting', 45, { context: 'Wedding cake tasting €45 excl. VAT' }));
    pageAt(s, '/about').facts.prices.push(price('Wedding cake tasting', 54.45, { context: 'Wedding cake tasting €54.45' }));
    expect(findingsOf(analyze(s), 'consistency.prices')).toHaveLength(0);
  });
  it('two genuinely different prices for the same item are still suspected (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/').facts.prices.push(price('Lunch menu', 18));
    pageAt(s, '/menu').facts.prices.push(price('Lunch menu', 21));
    expect(only(analyze(s), 'consistency.prices').confidence).toBe('suspected');
  });
  it('a footer summary without the lunch break and a detailed table with it are the same hours', () => {
    const s = cleanSite();
    const week = (v: string) => ({ mon: v, tue: v, wed: v, thu: v, fri: v });
    for (const p of s.pages) p.facts.openingHours = [hours(week('09:00-17:00'), { context: 'Opening hours' })];
    pageAt(s, '/contact').facts.openingHours.push(hours(week('09:00-12:00, 13:00-17:00'), { context: 'Opening hours (detail)' }));
    expect(findingsOf(analyze(s), 'consistency.opening_hours')).toHaveLength(0);
  });
  it('a Monday that is closed in one place and open in another is still suspected (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').facts.openingHours.push(hours({ mon: '07:00-18:00', tue: '07:00-18:00' }, { context: 'Opening hours' }));
    expect(only(analyze(s), 'consistency.opening_hours').confidence).toBe('suspected');
  });
  it('location pages that show their own branch number in the header are not a conflict', () => {
    const s = cleanSite();
    const branch = (path: string, number: string, normalized: string, address: string) => page(path, {
      facts: facts({
        phones: [mention(number, normalized, { source: 'text', selector: 'header .phone', context: `Call ${number}` })],
        addresses: [mention(address, address.toLowerCase().replace(/,/g, ''))],
      }),
    });
    s.pages.push(
      branch('/gent', '09 233 41 10', '+3292334110', 'Kortrijksesteenweg 412, 9000 Gent'),
      branch('/brugge', '050 44 12 90', '+3250441290', 'Gistelse Steenweg 77, 8200 Brugge'),
    );
    expect(findingsOf(analyze(s), 'consistency.phone')).toHaveLength(0);
  });
  it('a copyright range ending this year is current', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.copyrightYears = [2015, 2026];
    expect(check(analyze(s), 'consistency.copyright_year').status).toBe('passed');
  });
  it('"coming soon" as a product teaser on a finished page is not placeholder content', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.text = `${home.text} Our new spring collection of macarons is coming soon: follow us on Instagram to be the first to know.`;
    expect(findingsOf(analyze(s), 'consistency.placeholder_content')).toHaveLength(0);
  });
  it('a page that says the site is under construction is still suspected (recall control)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').text = 'This page is under construction. Please come back later.';
    expect(only(analyze(s), 'consistency.placeholder_content').confidence).toBe('suspected');
  });
});

/* ------------------------------------------------------------------ scoring */

describe('scoring weighs suspected problems at half, even inside a failed check', () => {
  it('a failed check with a confirmed low problem and a suspected high one deducts max(full low, half high)', () => {
    const full = (sev: 'low' | 'high', w: number) => Math.min(50, ({ low: 5, high: 25 })[sev] * w / 3);
    expect(checkDeduction({ status: 'failed', weight: 4 }, 'high', 'low')).toBe(Math.round(Math.max(full('low', 4), full('high', 4) / 2)));
    expect(checkDeduction({ status: 'failed', weight: 4 }, 'high', 'high')).toBe(Math.round(full('high', 4)));
    // Older stored checks without the confirmed severity keep the previous behaviour.
    expect(checkDeduction({ status: 'failed', weight: 4 }, 'high')).toBe(Math.round(full('high', 4)));
  });
  it('analyzeSite and computeScore(stored checks) agree on it', () => {
    const s = cleanSite();
    const home = pageAt(s, '/');
    home.links.push(link('/old-menu', { text: 'Old menu' }));
    s.pages.push(page('/old-menu', { status: 404, views: {} }));                                  // confirmed, medium
    home.links.push(link('http://clean-bakery.test:8443/portal', { text: 'Portal', internal: true, inNav: true }));
    s.linkChecks.push(linkCheck('http://clean-bakery.test:8443/portal', { status: null, ok: false, error: 'ECONNREFUSED', internal: true })); // suspected, high
    const r = analyze(s);
    const links = findingsOf(r, 'links.internal_broken');
    expect(links.map((f) => [f.confidence, f.severity]).sort()).toEqual([['confirmed', 'high'], ['suspected', 'high']].sort());
    const cat = r.score.categories.find((c) => c.category === 'navigation')!;
    const d = cat.deductions.find((x) => x.checkKey === 'links.internal_broken')!;
    expect(d.points).toBe(checkDeduction({ status: 'failed', weight: 4 }, 'high', 'high'));
    expect(computeScore(r.checks).score).toBe(r.score.score);
  });
  it('untested and not-applicable checks never move the score', () => {
    const r = analyze(cleanSite());
    for (const c of r.score.categories) for (const d of c.deductions) expect(['failed', 'suspected']).toContain(d.status);
    expect(r.score.method).toMatch(/never add or remove points/);
  });
});

/* ------------------------------------------------------------------ outreach-safe wording */

describe('confirmed findings state the observed fact', () => {
  it('no confirmed finding on the clean site, and suspected findings never claim certainty', () => {
    expect(confirmedOf(cleanSite())).toHaveLength(0);
    const s = cleanSite();
    pageAt(s, '/').images.push(image('/img/slide-3.jpg', { loaded: false, alt: 'Slide 3', width: 800, height: 500 }));
    pageAt(s, '/contact').views.desktop!.visibleErrorTexts = [{ text: 'Oops! Something went wrong. Please try again later.', selector: 'div.w' }];
    for (const f of analyze(s).findings.filter((x) => x.confidence === 'suspected')) {
      expect(`${f.title} ${f.explanation}`).not.toMatch(/\b(?:definitely|certainly|will lose|guaranteed)\b/i);
      expect(f.explanation).toMatch(/please|may|signal|check|cannot|could/i);
    }
  });
});
