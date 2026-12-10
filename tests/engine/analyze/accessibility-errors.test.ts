import { describe, expect, it } from 'vitest';
import type { FailedRequest } from '@/engine/types';
import { a11yKeyFor } from '@/engine/analyze/detectors/accessibility';
import { errorSignature } from '@/engine/analyze/detectors/errors';
import { cleanSite, control, form, image, page, pageAt, site, url, violation } from './factory';
import { analyze, check, findingsOf, kinds, only } from './helpers';

describe('accessibility (axe-core results)', () => {
  it.each([
    ['image-alt', 'a11y.images_alt'], ['color-contrast', 'a11y.contrast'], ['label', 'a11y.form_labels'], ['select-name', 'a11y.form_labels'],
    ['html-has-lang', 'a11y.document'], ['document-title', 'a11y.document'], ['button-name', 'a11y.other'],
  ])('rule %s maps to %s', (rule, key) => expect(a11yKeyFor(rule)).toBe(key));

  it('violations become low/medium confirmed findings with node counts and a sample element', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.a11y = [violation('color-contrast', { nodeCount: 14, sampleSelector: '.hero p', sampleHtml: '<p class="lead">Fresh every day</p>' })];
    pageAt(s, '/about').views.desktop!.a11y = [violation('image-alt', { impact: 'critical', nodeCount: 2 })];
    const r = analyze(s);
    expect(check(r, 'a11y.contrast')).toMatchObject({ status: 'failed', details: { elements: 14, rules: ['color-contrast'] } });
    const contrast = only(r, 'a11y.contrast');
    expect(contrast).toMatchObject({ severity: 'medium', confidence: 'confirmed', category: 'accessibility', title: '14 pieces of text have less contrast than the accessibility minimum' });
    expect(contrast.evidence[0]).toMatchObject({ kind: 'element', selector: '.hero p', html: '<p class="lead">Fresh every day</p>' });
    expect(contrast.evidence[1]).toMatchObject({ kind: 'metric', value: 14 });
    expect(contrast.explanation).toMatch(/Automated checks cover only part of accessibility/);
    expect(only(r, 'a11y.images_alt').severity).toBe('low'); // two images on an "about" page
    expect(check(r, 'a11y.form_labels').status).toBe('passed');
  });

  it('only serious/critical "other" rules are reported', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.a11y = [violation('region', { impact: 'moderate' }), violation('button-name', { impact: 'critical', help: 'Buttons must have discernible text' })];
    const r = analyze(s);
    const f = only(r, 'a11y.other');
    expect(f.fingerprintParts).toEqual(['a11y.other', 'button-name']);
    expect(f.title).toBe('Automated checks flagged 3 elements: Buttons must have discernible text');
  });

  it('mobile-only accessibility run is used when desktop has none', () => {
    const s = cleanSite();
    for (const p of s.pages) p.views.desktop!.a11y = null;
    pageAt(s, '/contact').views.mobile!.a11y = [violation('label', { nodeCount: 1 })];
    const f = only(analyze(s), 'a11y.form_labels');
    expect(f.title).toBe('1 form field has no label for screen readers');
  });
});

describe('errors', () => {
  it('visible error text on the home page: critical confirmed; on another page: high', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.visibleErrorTexts = [{ text: 'Warning: mysqli_connect(): Access denied for user on line 12', selector: 'main .notice' }];
    pageAt(s, '/about').views.mobile!.visibleErrorTexts = [{ text: 'Fatal error: Uncaught Error in /var/www/team.php on line 77', selector: 'div.team' }];
    const r = analyze(s);
    expect(check(r, 'errors.visible_error_text').status).toBe('failed');
    const fs = findingsOf(r, 'errors.visible_error_text');
    expect(fs.map((f) => [f.pageUrl, f.severity, f.confidence])).toEqual([[url('/'), 'critical', 'confirmed'], [url('/about'), 'high', 'confirmed']]);
    expect(kinds(fs[0]!)).toEqual(['text', 'element', 'screenshot']);
    expect(fs[1]!.viewport).toBe('mobile');
  });

  it('the same error on several pages is one finding; volatile numbers do not split it', () => {
    expect(errorSignature('Error 0x8f3a9c21d at line 12')).toBe(errorSignature('Error 0x77aa11bb9 at line 99'));
    const s = cleanSite();
    for (const [i, p] of s.pages.entries()) p.views.desktop!.visibleErrorTexts = [{ text: `Database error #${1000 + i}`, selector: 'header .err' }];
    const f = only(analyze(s), 'errors.visible_error_text');
    expect(f.affectedCount).toBe(4);
  });

  it('"Page not found" text on a soft-404 page is reported once, under availability', () => {
    const s = cleanSite();
    s.pages.push(page('/old', { title: '404 Not Found', text: 'Page not found', views: { desktop: { visibleErrorTexts: [{ text: '404 Not Found', selector: 'h1' }] } } }));
    const r = analyze(s);
    expect(findingsOf(r, 'errors.visible_error_text')).toHaveLength(0);
    expect(only(r, 'availability.pages_load').confidence).toBe('suspected');
  });

  it("uncaught error in the site's own script: confirmed low, with console evidence; benign ResizeObserver noise ignored", () => {
    const s = cleanSite();
    pageAt(s, '/menu').views.desktop!.pageErrors = [
      "TypeError: Cannot read properties of undefined (reading 'price')\n    at https://clean-bakery.test/js/menu.js:12:5",
      'ResizeObserver loop completed with undelivered notifications.',
    ];
    const r = analyze(s);
    expect(check(r, 'errors.console_errors').status).toBe('failed');
    const f = only(r, 'errors.console_errors');
    expect(f).toMatchObject({ severity: 'low', confidence: 'confirmed' });
    expect(f.evidence[0]).toMatchObject({ kind: 'console', level: 'error', pageUrl: url('/menu'), sourceUrl: 'https://clean-bakery.test/js/menu.js' });
    expect(f.explanation).toContain("in your site's own code");
    expect(f.explanation).not.toMatch(/\bwill\b|definitely/);
  });

  it('regression (gym /membership): an inline script crash, located by the stack frame the collector appends, is confirmed', () => {
    const s = cleanSite();
    pageAt(s, '/menu').views.desktop!.pageErrors = [`TypeError: Cannot read properties of null (reading 'addEventListener')\n    at ${url('/menu')}:57:41`];
    const f = only(analyze(s), 'errors.console_errors');
    expect(f).toMatchObject({ confidence: 'confirmed', severity: 'low' });
    expect(f.evidence[0]).toMatchObject({ kind: 'console', message: "TypeError: Cannot read properties of null (reading 'addEventListener')" });
  });

  it('errors from a third-party script, or with no known origin, stay suspected (low)', () => {
    for (const err of ["TypeError: x is undefined\n    at https://widgets.example-chat.com/w.js:1:200", 'TypeError: x is undefined']) {
      const s = cleanSite();
      pageAt(s, '/menu').views.desktop!.pageErrors = [err];
      const r = analyze(s);
      expect(check(r, 'errors.console_errors').status).toBe('suspected');
      expect(only(r, 'errors.console_errors')).toMatchObject({ confidence: 'suspected', severity: 'low' });
    }
  });

  it('script error on a page where a menu control has no detectable action: the control is context, not proof (suspected)', () => {
    const s = cleanSite();
    const v = pageAt(s, '/menu').views.desktop!;
    v.pageErrors = ['ReferenceError: jQuery is not defined'];
    v.interactive.push(control({ text: 'Menu', selector: 'button.burger', tag: 'button', purpose: 'menu', deadControlHint: true }));
    const r = analyze(s);
    expect(check(r, 'errors.console_errors').status).toBe('suspected');
    const f = only(r, 'errors.console_errors');
    expect(f).toMatchObject({ severity: 'low', confidence: 'suspected' });
    expect(f.explanation).toMatch(/did not press it/);
    expect(kinds(f)).toEqual(['console', 'screenshot', 'element']);
    // The same crash located in the site's own code is confirmed (the error is certain), still medium.
    v.pageErrors = [`ReferenceError: jQuery is not defined\n    at ${url('/menu')}:12:3`];
    expect(only(analyze(s), 'errors.console_errors')).toMatchObject({ severity: 'medium', confidence: 'confirmed' });
  });

  const req = (o: Partial<FailedRequest>): FailedRequest => ({ url: url('/wp-content/plugins/booking/app.js?ver=3.1'), resourceType: 'script', status: 404, failure: null, sameOrigin: true, ...o });
  it.each([
    ['same-origin script 404', req({}), 'high'],
    ['same-origin stylesheet 404', req({ url: url('/css/theme.css'), resourceType: 'stylesheet' }), 'high'],
    ['same-origin fetch 500', req({ url: url('/api/slots'), resourceType: 'fetch', status: 500 }), 'high'],
  ] as const)('%s is confirmed (%s)', (_n, r0, severity) => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.failedRequests = [r0];
    const r = analyze(s);
    expect(check(r, 'errors.failed_requests').status).toBe('failed');
    const f = only(r, 'errors.failed_requests');
    expect(f).toMatchObject({ severity, confidence: 'confirmed' });
    expect(f.evidence[0]).toMatchObject({ kind: 'http', url: r0.url, status: r0.status, foundOn: url('/') });
  });
  it('same-origin xhr 404 is suspected and low: data that is allowed to be missing is common', () => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.failedRequests = [req({ url: url('/api/menu.json'), resourceType: 'xhr' })];
    const r = analyze(s);
    expect(check(r, 'errors.failed_requests').status).toBe('suspected');
    expect(only(r, 'errors.failed_requests')).toMatchObject({ severity: 'low', confidence: 'suspected' });
  });
  it.each([
    ['third-party analytics', req({ url: 'https://www.google-analytics.com/g/collect', sameOrigin: false })],
    ['blocked by our guard', req({ blockedByGuard: true })],
    ['data request needing login', req({ url: url('/api/me'), resourceType: 'fetch', status: 401 })],
    ['image (reported under images)', req({ url: url('/img/a.jpg'), resourceType: 'image' })],
    ['network failure without status', req({ status: null, failure: 'net::ERR_ABORTED' })],
  ])('ignores %s', (_n, r0) => {
    const s = cleanSite();
    pageAt(s, '/').views.desktop!.failedRequests = [r0];
    const r = analyze(s);
    expect(check(r, 'errors.failed_requests').status).toBe('passed');
    expect(r.findings).toHaveLength(0);
  });

  it('mixed content on https pages: form posting over http (medium) and http images that do not display (low)', () => {
    const s = cleanSite();
    pageAt(s, '/contact').forms = [form({ action: 'http://clean-bakery.test/send.php' })];
    // An http picture that displays was upgraded by the browser (see false-positives.test.ts); this one did not.
    pageAt(s, '/about').images.push(image('http://cdn.clean-bakery.test/team.jpg', { loaded: false }));
    const r = analyze(s);
    expect(check(r, 'errors.mixed_content').status).toBe('failed');
    expect(findingsOf(r, 'errors.mixed_content').map((f) => [f.fingerprintParts[1], f.severity, f.confidence])).toEqual([['active', 'medium', 'confirmed'], ['passive', 'low', 'confirmed']]);
  });

  it('mixed content does not apply to sites served over plain http', () => {
    const p = page('/', { url: 'http://plain.test/', finalUrl: 'http://plain.test/' });
    const r = analyze(site([p], { origin: 'http://plain.test', target: { url: 'http://plain.test/', kind: 'public' } }));
    expect(check(r, 'errors.mixed_content').status).toBe('not_applicable');
  });
});
