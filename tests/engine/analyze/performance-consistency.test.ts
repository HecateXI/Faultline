import { describe, expect, it } from 'vitest';
import type { Evidence, SiteSnapshot, ViewSnapshot } from '@/engine/types';
import { addressesConflict, adjacentSwap, comparablePrice, isPlaceholderEmail, phoneKey } from '@/engine/analyze/detectors/consistency';
import { cleanSite, hours, link, mention, pageAt, price, url } from './factory';
import { analyze, check, findingsOf, only } from './helpers';

const timing = (s: SiteSnapshot, path: string, vp: 'desktop' | 'mobile', t: Partial<ViewSnapshot['timings']>) =>
  Object.assign(pageAt(s, path).views[vp]!.timings, t);

describe('performance (lab measurements)', () => {
  it.each([
    ['home LCP 5 s on mobile only', [['/', 'mobile', 5000]], 'suspected', 'high', 'suspected'],
    // Wide margin on one screen size confirms only when the other screen size was not fast (no contradicting run).
    ['home LCP 7 s (>= 1.5x the limit)', [['/', 'mobile', 7000], ['/', 'desktop', 3400]], 'failed', 'high', 'confirmed'],
    ['home LCP 7 s on one screen size, 1.2 s on the other: a one-off', [['/', 'mobile', 7000]], 'suspected', 'high', 'suspected'],
    ['inner page LCP 4.5 s on both viewports', [['/about', 'mobile', 4500], ['/about', 'desktop', 4200]], 'failed', 'medium', 'confirmed'],
    ['inner page 3 s: slower than recommended (a low signal)', [['/about', 'mobile', 3000]], 'suspected', 'low', 'suspected'],
  ] as const)('%s', (_n, samples, status, severity, confidence) => {
    const s = cleanSite();
    for (const [path, vp, ms] of samples) timing(s, path, vp, { lcpMs: ms });
    const r = analyze(s);
    expect(check(r, 'performance.page_load').status).toBe(status);
    const f = only(r, 'performance.page_load');
    expect(f).toMatchObject({ severity, confidence });
    expect(f.explanation).toMatch(/lab measurements from a single run in our scanner browser, not data from your real visitors/);
    expect(f.evidence.find((e) => e.kind === 'metric')).toMatchObject({ unit: 'ms', pageUrl: url(samples[0][0]) });
  });

  it('uses load time when LCP is unavailable', () => {
    const s = cleanSite();
    timing(s, '/menu', 'mobile', { lcpMs: null, loadMs: 6500 });
    const f = only(analyze(s), 'performance.page_load');
    expect((f.evidence[0] as Extract<Evidence, { kind: 'metric' }>).label).toMatch(/finished loading/);
  });

  it('slow server response: medium; confirmed only when slow on both viewports', () => {
    const s = cleanSite();
    timing(s, '/contact', 'mobile', { ttfbMs: 2100 });
    const r1 = analyze(s);
    expect(check(r1, 'performance.server_response').status).toBe('suspected');
    expect(only(r1, 'performance.server_response')).toMatchObject({ severity: 'medium', confidence: 'suspected' });
    timing(s, '/contact', 'desktop', { ttfbMs: 1900 });
    const r2 = analyze(s);
    expect(check(r2, 'performance.server_response').status).toBe('failed');
    expect(only(r2, 'performance.server_response').confidence).toBe('confirmed');
  });

  it('pages over 5 MB: suspected low', () => {
    const s = cleanSite();
    timing(s, '/', 'desktop', { transferBytes: 7_400_000 });
    const r = analyze(s);
    expect(check(r, 'performance.page_weight').status).toBe('suspected');
    expect(only(r, 'performance.page_weight')).toMatchObject({ severity: 'low', confidence: 'suspected' });
  });

  it('no timings recorded: untested, never passed', () => {
    const s = cleanSite();
    for (const p of s.pages) for (const v of Object.values(p.views)) v!.timings = { ttfbMs: null, domContentLoadedMs: null, loadMs: null, lcpMs: null, cls: null, transferBytes: null, requestCount: 0 };
    const r = analyze(s);
    expect(['performance.page_load', 'performance.server_response', 'performance.page_weight'].map((k) => check(r, k).status)).toEqual(['untested', 'untested', 'untested']);
    expect(r.score.categories.find((c) => c.category === 'performance')!.score).toBeNull();
  });
});

const comparison = (f: { evidence: Evidence[] }) => f.evidence.find((e) => e.kind === 'comparison') as Extract<Evidence, { kind: 'comparison' }>;

describe('consistency: phone and email', () => {
  it('normalises numbers so +32 9 / 09 notations match', () => {
    expect(phoneKey('+32 (0)9 123 45 67')).toBe(phoneKey('09 123 45 67'));
    expect(phoneKey('tel:0032912345 67')).toBe(phoneKey('+3291234567'));
    expect(phoneKey('12 34')).toBeNull();
  });

  it('footer shows a different number on one page: suspected, comparison of both values with source pages', () => {
    const s = cleanSite();
    pageAt(s, '/about').facts.phones = [mention('09 765 43 21', '+3297654321', { source: 'link', selector: 'footer a.tel', context: 'Call 09 765 43 21' })];
    const r = analyze(s);
    expect(check(r, 'consistency.phone').status).toBe('suspected');
    const f = only(r, 'consistency.phone');
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'medium', title: 'Your footer shows a different phone number on some pages' });
    const cmp = comparison(f);
    expect(cmp.values.map((v) => [v.value, v.sourceUrl])).toEqual([['09 123 45 67', url('/')], ['09 765 43 21', url('/about')]]);
    expect(cmp.values[1]!.context).toContain('Call 09 765 43 21');
    expect(f.explanation).toMatch(/Please check which is correct/);
    expect(f.explanation).not.toMatch(/is wrong|incorrect number/);
  });

  it('a mobile and a landline number side by side on every page are normal', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.phones.push(mention('0470 12 34 56', '+32470123456', { source: 'link', selector: 'footer a.mobile', context: 'Mobile 0470 12 34 56' }));
    expect(check(analyze(s), 'consistency.phone').status).toBe('passed');
  });

  it('two labelled numbers in every footer, one also used in a page body, are not a conflict (regression: clean bakery)', () => {
    // The collector keeps one mention per number per page. On /cakes the shop number is first seen in the body
    // ("Call the shop"), so only the catering number is recorded in that page's footer; on /catering the reverse.
    const s = cleanSite();
    const shop = (selector: string, context = '+32 9 234 56 78') => mention('+3292345678', '+3292345678', { source: 'link', selector, context });
    const catering = (selector: string, context = '+32 9 234 56 90') => mention('+3292345690', '+3292345690', { source: 'link', selector, context });
    pageAt(s, '/').facts.phones = [shop('footer li:nth-of-type(1) > a'), catering('footer li:nth-of-type(2) > a')];
    pageAt(s, '/menu').facts.phones = [shop('section > a.call', 'Call the shop'), catering('footer li:nth-of-type(2) > a')];
    pageAt(s, '/about').facts.phones = [catering('dl > dd > a'), shop('footer li:nth-of-type(1) > a')];
    pageAt(s, '/contact').facts.phones = [shop('dd:nth-of-type(1) > a'), catering('dd:nth-of-type(2) > a')];
    pageAt(s, '/').jsonLd = [{ '@type': 'Bakery', telephone: '+32 9 234 56 78' }];
    expect(check(analyze(s), 'consistency.phone').status).toBe('passed');
  });

  it('structured data number not shown anywhere and differing by two digits: suspected', () => {
    const s = cleanSite();
    pageAt(s, '/').jsonLd = [{ '@type': 'Bakery', telephone: '+32 9 123 45 76' }];
    const f = only(analyze(s), 'consistency.phone');
    expect(f.title).toBe('Search engines are given a phone number that your pages do not show');
    expect(f.explanation).toMatch(/typo/);
    expect(comparison(f).values[0]).toMatchObject({ value: '+32 9 123 45 76', context: expect.stringContaining('structured data') });
  });

  it('two visible numbers one digit apart, never on the same page: likely typo, still suspected', () => {
    const s = cleanSite();
    pageAt(s, '/contact').facts.phones = [mention('09 123 45 68', '+3291234568', { context: 'Phone: 09 123 45 68' })];
    const f = only(analyze(s), 'consistency.phone');
    expect(f.fingerprintParts).toEqual(['consistency.phone', 'near_duplicate']);
    expect(f.confidence).toBe('suspected');
  });

  it('near-identical numbers labelled as different lines (fax vs office) are not flagged', () => {
    const s = cleanSite();
    pageAt(s, '/').facts.phones = [mention('09 123 45 67', '+3291234567', { context: 'Office 09 123 45 67', selector: 'main' })];
    for (const p of ['/menu', '/about', '/contact']) pageAt(s, p).facts.phones = [];
    pageAt(s, '/contact').facts.phones = [mention('09 123 45 68', '+3291234568', { context: 'Sales: 09 123 45 68' })];
    expect(check(analyze(s), 'consistency.phone').status).toBe('passed');
  });

  it('tap-to-call link showing one number but dialling another: suspected high', () => {
    const s = cleanSite();
    pageAt(s, '/contact').links.push(link('tel:+3291234500', { text: 'Call 09 123 45 67', selector: 'a.call-btn' }));
    const f = only(analyze(s), 'consistency.phone');
    expect(f).toMatchObject({ severity: 'high', confidence: 'suspected', viewport: 'mobile' });
    expect(comparison(f).values.map((v) => v.value)).toEqual(['09 123 45 67', '+3291234500']);
  });

  it('email: footer address differs between pages; placeholder emails are excluded from comparison', () => {
    const s = cleanSite();
    pageAt(s, '/menu').facts.emails = [mention('hello@cleanbakery.be', 'hello@cleanbakery.be', { source: 'link', selector: 'footer a.mail' })];
    const r = analyze(s);
    expect(findingsOf(r, 'consistency.email').map((f) => f.fingerprintParts[1])).toEqual(['region_footer']);
    expect(isPlaceholderEmail('test@clean-bakery.test')).toBe(true);
    expect(isPlaceholderEmail('info@example.com')).toBe(true);
    expect(isPlaceholderEmail('hello@clean-bakery.test')).toBe(false);
  });

  it('email: mailto link text differs from its address', () => {
    const s = cleanSite();
    pageAt(s, '/contact').links.push(link('mailto:info@old-bakery.test', { text: 'Email hello@clean-bakery.test', selector: 'a.mail2' }));
    const f = only(analyze(s), 'consistency.email');
    expect(f.fingerprintParts).toEqual(['consistency.email', 'mailto_mismatch']);
    expect(f.severity).toBe('high');
  });
});

describe('consistency: transposed digits between the footer and the contact page (docs/ACCURACY_NOTES.md, Harbour Lane Dental)', () => {
  it('footer 020 7946 0123 on every page, contact body 020 7946 0132: suspected, "differ by one or two digits"', () => {
    const s = cleanSite();
    for (const p of s.pages) { p.facts.phones = [mention('020 7946 0123', '+442079460123', { source: 'link', selector: 'footer a.tel', context: '020 7946 0123' })]; p.jsonLd = []; }
    pageAt(s, '/contact').facts.phones.push(mention('020 7946 0132', '+442079460132', { context: 'Call us on 020 7946 0132' }));
    const r = analyze(s);
    expect(check(r, 'consistency.phone').status).toBe('suspected');
    const f = only(r, 'consistency.phone');
    expect(f).toMatchObject({ confidence: 'suspected', title: 'Two phone numbers on your site differ by only one or two digits' });
    expect(f.explanation).toMatch(/0123.*0132|0132.*0123/);
  });
  it('two numbers one digit apart listed side by side (a second line) are not reported', () => {
    const s = cleanSite();
    for (const p of s.pages) p.jsonLd = [];
    pageAt(s, '/contact').facts.phones.push(mention('09 123 45 68', '+3291234568', { context: 'Call us on 09 123 45 68' }));
    expect(check(analyze(s), 'consistency.phone').status).toBe('passed');
    expect(adjacentSwap('20790123', '20790132')).toBe(true);
    expect(adjacentSwap('20790123', '20790124')).toBe(false);
  });
});

describe('consistency: opening hours of several branches (regression: realistic-wordpress) vs a real contradiction (restaurant)', () => {
  const GENT = { mon: '08:00-18:00', tue: '08:00-18:00', wed: '08:00-18:00', thu: '08:00-18:00', fri: '08:00-18:00', sat: '09:00-12:00' };
  const BRUGGE = { mon: '08:30-17:00', tue: '08:30-17:00', wed: '08:30-17:00', thu: '08:30-17:00', fri: '08:30-15:00' };

  it('two branch schedules shown together in every footer are parallel schedules, not a conflict', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.openingHours = [hours(GENT, { context: 'Phone: +32 9 233 41 10' }), hours(BRUGGE, { context: 'Phone: +32 50 44 12 90' })];
    pageAt(s, '/').facts.openingHours.push(hours(GENT, { source: 'jsonld', context: 'Structured data (Glashelder Gent)' }), hours(BRUGGE, { source: 'jsonld', context: 'Structured data (Glashelder Brugge)' }));
    expect(check(analyze(s), 'consistency.opening_hours').status).toBe('passed');
  });

  it('branch schedules on separate branch pages, each under its own name, are not a conflict either', () => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.openingHours = [];
    pageAt(s, '/about').facts.openingHours = [hours(GENT, { context: 'Opening hours Gent' })];
    pageAt(s, '/contact').facts.openingHours = [hours(BRUGGE, { context: 'Opening hours Brugge' })];
    expect(check(analyze(s), 'consistency.opening_hours').status).toBe('passed');
  });

  it('a footer schedule on every page and a different table on one page conflict; the evidence points at the visible table', () => {
    const s = cleanSite();
    const footer = { mon: 'closed', tue: '12:00-22:00', sun: '12:00-22:00' };
    for (const p of s.pages) p.facts.openingHours = [hours(footer, { context: 'Opening hours' })];
    pageAt(s, '/').facts.openingHours.push(hours({ mon: '12:00-22:00', tue: '12:00-22:00', sun: '12:00-22:00' }, { source: 'jsonld', context: 'Structured data (Brasserie)' }));
    pageAt(s, '/contact').facts.openingHours.push(hours({ mon: '12:00-22:00', tue: '12:00-22:00', sun: '12:00-22:00' }, { context: 'Opening hours' }));
    const r = analyze(s);
    expect(check(r, 'consistency.opening_hours').status).toBe('suspected');
    const f = only(r, 'consistency.opening_hours');
    expect(f).toMatchObject({ confidence: 'suspected', title: 'Your opening hours for Monday differ between pages', pageUrl: url('/contact') });
    expect(comparison(f).values.map((v) => [v.value, v.sourceUrl])).toEqual([['closed', url('/')], ['12:00-22:00', url('/contact')]]);
  });
});

describe('consistency: two addresses each given simply as "Email" (regression: restaurant)', () => {
  const withEmails = (home: string, contact: string, homeLabel = 'Email', contactLabel = 'Email') => {
    const s = cleanSite();
    for (const p of s.pages) { p.facts.emails = []; p.jsonLd = []; }
    pageAt(s, '/').facts.emails = [mention(home, home, { source: 'link', selector: 'dd > a', context: home })];
    pageAt(s, '/').text += ` Questions? ${homeLabel} ${home}`;
    pageAt(s, '/contact').facts.emails = [mention(contact, contact, { source: 'link', selector: 'dd:nth-of-type(3) > a', context: contact })];
    pageAt(s, '/contact').text += ` Phone +32 9 123 45 67 ${contactLabel} ${contact}`;
    return s;
  };
  it('info@ on one page and contact@ on another, both labelled "Email", never together: suspected low', () => {
    const r = analyze(withEmails('info@brasserie.example', 'contact@brasserie.example'));
    expect(check(r, 'consistency.email').status).toBe('suspected');
    const f = only(r, 'consistency.email');
    expect(f).toMatchObject({ confidence: 'suspected', severity: 'low', pageUrl: url('/') }); // the contact page's address is the reference
    expect(f.explanation).toMatch(/If both are read, there is nothing to fix/);
  });
  it('addresses labelled with their purpose or branch ("Email Gent:", "Bookings:") are not compared', () => {
    expect(check(analyze(withEmails('gent@shop.example', 'brugge@shop.example', 'Email Gent:', 'Email Brugge:')), 'consistency.email').status).toBe('passed');
    expect(check(analyze(withEmails('info@shop.example', 'bookings@shop.example', 'General questions:', 'Bookings:')), 'consistency.email').status).toBe('passed');
  });
  it('addresses at different domains, or shown side by side, are not compared', () => {
    expect(check(analyze(withEmails('info@shop.example', 'shop@gmail.example')), 'consistency.email').status).toBe('passed');
    const s = withEmails('info@brasserie.example', 'contact@brasserie.example');
    pageAt(s, '/contact').facts.emails.push(mention('info@brasserie.example', 'info@brasserie.example', { source: 'link', selector: 'p > a', context: 'info@brasserie.example' }));
    expect(check(analyze(s), 'consistency.email').status).toBe('passed');
  });
});

describe('consistency: address, hours, prices, copyright, placeholders', () => {
  it.each([
    ['Kerkstraat 12, 9000 Gent', 'Kerkstraat 14, 9000 Gent', true],
    ['Kerkstraat 12, 9000 Gent', 'Kerkstraat 12, 9050 Gent', true],
    ['Kerkstraat 12, 9000 Gent', 'Kerkstraat 12, 9000 Gent, BE', false],
    ['Kerkstraat 12, 9000 Gent', 'Kerkstraat 12 bus 3, 9000 Gent', false],
    ['Kerkstraat 12, 9000 Gent', 'Meir 5, 2000 Antwerpen', false],
  ])('addressesConflict(%s, %s) = %s', (a, b, expected) => {
    expect(addressesConflict(a.toLowerCase(), b.toLowerCase())).toBe(expected);
  });

  it('address with a different house number on another page: suspected', () => {
    const s = cleanSite();
    pageAt(s, '/contact').facts.addresses = [mention('Kerkstraat 21, 9000 Gent', 'kerkstraat 21 9000 gent', { context: 'Find us at Kerkstraat 21, 9000 Gent' })];
    const f = only(analyze(s), 'consistency.address');
    expect(f.confidence).toBe('suspected');
    expect(comparison(f).values.map((v) => v.value)).toEqual(['Kerkstraat 12, 9000 Gent', 'Kerkstraat 21, 9000 Gent']);
  });

  it('Saturday hours differ between the contact page and the footer: comparison names both sources', () => {
    const s = cleanSite();
    pageAt(s, '/contact').facts.openingHours = [hours({ tue: '07:00-18:00', sat: '09:00-13:00' }, { raw: 'Saturday 9:00 - 13:00', context: 'Opening hours' })];
    const r = analyze(s);
    expect(check(r, 'consistency.opening_hours')).toMatchObject({ status: 'suspected', details: { daysInConflict: ['sat'] } });
    const f = only(r, 'consistency.opening_hours');
    expect(f.title).toBe('Your opening hours for Saturday differ between pages');
    const cmp = comparison(f);
    expect(cmp.label).toBe('Saturday opening hours');
    expect(cmp.values.map((v) => v.value)).toEqual(['07:00-16:00', '09:00-13:00']);
    expect(cmp.values[1]!.sourceUrl).toBe(url('/contact'));
    expect(f.explanation).toMatch(/We cannot tell which is correct/);
  });

  it('two different blocks on the same page, or seasonal hours, are not a conflict', () => {
    const s = cleanSite();
    pageAt(s, '/contact').facts.openingHours.push(hours({ sat: '10:00-12:00' }, { context: 'Kitchen' }));
    pageAt(s, '/about').facts.openingHours.push(hours({ sat: '08:00-20:00' }, { context: 'Summer opening hours' }));
    const c = check(analyze(s), 'consistency.opening_hours');
    expect(c.status).toBe('passed');
    expect(c.details).toMatchObject({ specialHoursIgnored: 2 });
  });

  it('structured data hours vs visible hours on the same page do conflict', () => {
    const s = cleanSite();
    pageAt(s, '/').facts.openingHours[1] = hours({ tue: '08:00-18:00' }, { source: 'jsonld', context: 'Structured data (Bakery)' });
    expect(only(analyze(s), 'consistency.opening_hours').explanation).toMatch(/structured data for search engines says 08:00-18:00/);
  });

  it('same item, different price on two pages: suspected, never says which is right', () => {
    const s = cleanSite();
    pageAt(s, '/').facts.prices = [price('Birthday cake', 35, { context: 'Birthday cake €35 – order 2 days ahead' })];
    const r = analyze(s);
    const f = only(r, 'consistency.prices');
    expect(f).toMatchObject({ confidence: 'suspected', title: "The price of 'Birthday cake' differs between pages" });
    expect(comparison(f).values.map((v) => [v.value, v.sourceUrl])).toEqual([['EUR 35', url('/')], ['EUR 32', url('/menu')]]);
    expect(f.explanation).toMatch(/we cannot tell which price is current/);
  });

  it.each([
    ['"from" price', price('Birthday cake', 25, { raw: '€25', context: 'Birthday cake from €25' })],
    ['range', price('Birthday cake', 25, { raw: '€25', context: 'Birthday cake €25 - €40' })],
    ['discount', price('Birthday cake', 25, { raw: '€25', context: 'Birthday cake was €32 now €25' })],
    ['other currency', price('Birthday cake', 35, { currency: 'USD', raw: '$35', context: 'Birthday cake $35' })],
    ['other unit', price('Birthday cake', 35, { raw: '€35', context: 'Birthday cake €35 per person' })],
    ['short label', price('XL', 35)],
  ])('ignores %s', (_n, m) => {
    const s = cleanSite();
    pageAt(s, '/').facts.prices = [m];
    if (m.label === 'XL') pageAt(s, '/menu').facts.prices.push(price('XL', 30));
    expect(check(analyze(s), 'consistency.prices').status).toBe('passed');
  });

  it('comparablePrice keys include currency and unit', () => {
    expect(comparablePrice(price('Bread class', 40, { context: 'Bread class €40 per hour' }))?.key).toBe('bread class|EUR|hour');
    expect(comparablePrice(price('Bread class', 40))?.key).toBe('bread class|EUR|');
    expect(comparablePrice(price('Price', 40))).toBeNull();
  });

  it.each([[[2024], 'suspected'], [[2019, 2023], 'suspected'], [[2025], 'passed'], [[2026], 'passed'], [[2015, 2026], 'passed']])('copyright years %j -> %s', (years, status) => {
    const s = cleanSite();
    for (const p of s.pages) p.facts.copyrightYears = years;
    const r = analyze(s);
    expect(check(r, 'consistency.copyright_year').status).toBe(status);
    if (status === 'suspected') expect(only(r, 'consistency.copyright_year')).toMatchObject({ severity: 'low', confidence: 'suspected' });
  });

  it('placeholder content: lorem ipsum on the home page and an example email are suspected', () => {
    const s = cleanSite();
    pageAt(s, '/').text += ' Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
    pageAt(s, '/contact').facts.emails.push(mention('info@example.com', 'info@example.com', { context: 'Write to info@example.com' }));
    const r = analyze(s);
    const fs = findingsOf(r, 'consistency.placeholder_content');
    expect(fs.map((f) => [f.fingerprintParts[1], f.severity, f.confidence]).sort()).toEqual([['example_contact', 'medium', 'suspected'], ['lorem_ipsum', 'medium', 'suspected']]);
    expect(check(r, 'consistency.email').status).toBe('passed'); // placeholders are not compared as real addresses
  });

  it('regression (restaurant /about): paragraphs of lorem ipsum filler are confirmed and fail the check', () => {
    const s = cleanSite();
    pageAt(s, '/about').text += ' Lorem ipsum dolor sit amet Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam.';
    const r = analyze(s);
    expect(check(r, 'consistency.placeholder_content').status).toBe('failed');
    const f = only(r, 'consistency.placeholder_content');
    expect(f).toMatchObject({ confidence: 'confirmed', pageUrl: url('/about') });
    expect(f.explanation).toMatch(/whole passages of "Lorem ipsum" filler/);
  });

  it('a page that discusses lorem ipsum (a design blog) stays suspected', () => {
    const s = cleanSite();
    pageAt(s, '/about').text += ' What is lorem ipsum? Designers use the text "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua" as a placeholder.';
    expect(only(analyze(s), 'consistency.placeholder_content').confidence).toBe('suspected');
  });

  it('"coming soon" on a blog page is not flagged; on the home page it is', () => {
    const s = cleanSite();
    pageAt(s, '/about').text += ' New workshops coming soon!';
    expect(check(analyze(s), 'consistency.placeholder_content').status).toBe('passed');
    pageAt(s, '/').title = 'Under construction';
    expect(only(analyze(s), 'consistency.placeholder_content').title).toMatch(/home page/);
  });
});
