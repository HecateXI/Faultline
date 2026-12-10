import { describe, expect, it } from 'vitest';
import {
  countryCallingCode, detectBotProtection, extractAddresses, extractBusinessNames, extractCopyrightYears, extractEmails, extractFacts,
  extractOpeningHoursFromJsonLd, extractOpeningHoursFromText, extractPhones, extractPrices, extractPricesFromText, extractSocialLinks,
  findErrorTexts, inferCallingCode, normalizeAddress, normalizeEmail, normalizePhone, parseAmount, parseDays, parseJsonLdBlocks,
  parseSchemaOpeningHoursString, parseTimeRanges, toLines,
} from '@/engine/collect/extract';

describe('phones', () => {
  it.each([
    ['tel:+32 9 123 45 67', null, '+3291234567'],
    ['+32 (0)9 123 45 67', null, '+3291234567'],
    ['0032 9 123 45 67', null, '+3291234567'],
    ['09 123 45 67', '32', '+3291234567'],
    ['09/123.45.67', '32', '+3291234567'],
    ['06 12 34 56 78', '33', '+33612345678'],
    ['030 1234567', '49', '+49301234567'],
    ['020 7946 0958', '44', '+442079460958'],
    ['(555) 123-4567', '1', '+15551234567'],
    ['1-555-123-4567', '1', '+15551234567'],
    ['0612345678', null, '0612345678'],      // no country hint: keep national digits
    ['tel:%2B31%2020%20123%204567', null, '+31201234567'],
    ['+32 9 123 45 67 ext. 12', null, '+3291234567'],
    ['12345', '32', null],
    ['+1234567890123456789', null, null],
  ])('normalizePhone(%s, %s) = %s', (raw, cc, out) => {
    expect(normalizePhone(raw, cc)).toBe(out);
  });

  it('country hint from TLD, then lang region, then unambiguous language', () => {
    expect(countryCallingCode('bakkerij.be', null)).toBe('32');
    expect(countryCallingCode('shop.co.uk', null)).toBe('44');
    expect(countryCallingCode('shop.com', 'nl-BE')).toBe('32');
    expect(countryCallingCode('shop.com', 'nl_NL')).toBe('31');
    expect(countryCallingCode('shop.com', 'fr')).toBe('33');
    expect(countryCallingCode('shop.com', 'de-DE')).toBe('49');
    expect(countryCallingCode('shop.com', 'nl')).toBeNull(); // NL or BE: no guess
    expect(countryCallingCode('shop.com', 'en')).toBeNull();
    expect(countryCallingCode(null, null)).toBeNull();
    expect(inferCallingCode(['tel:+3291234567', '+32 2 123 45 67', '0044 20 7946 0958'])).toBe('32');
    expect(inferCallingCode(['09 123 45 67'])).toBeNull();
  });

  it('extracts from tel: links and text, without dates, times, VAT or order numbers', () => {
    const text = [
      'Tel: 02 123 45 67', 'BTW BE 0123.456.789', 'KBO 0123 456 789', 'Order 123456789', 'Fax: 02 999 88 77', 'Call (555) 123-4567',
      '+44 20 7946 0958', '0032 9 123 45 67', 'Open 09:00 - 17:00', '12/05/2024', 'Sinds 2019-05-12', 'IBAN BE71 0961 2345 6769',
    ].join('\n');
    const phones = extractPhones({ text, telLinks: [{ href: 'tel:+32-2-123-45-67', text: '02 123 45 67', selector: 'a.tel' }], callingCode: '32' });
    expect(phones.map((p) => [p.normalized, p.source])).toEqual([
      ['+3221234567', 'link'], ['5551234567', 'text'], ['+442079460958', 'text'], ['+3291234567', 'text'],
    ]);
    expect(phones[0]).toMatchObject({ raw: '+32-2-123-45-67', context: '02 123 45 67', selector: 'a.tel' });
    expect(phones[3].context).toContain('0032 9 123 45 67');
  });

  it('learns the country from international numbers on the page when TLD and lang say nothing', () => {
    const phones = extractPhones({ text: 'Bel 09 123 45 67', telLinks: [{ href: 'tel:+3291234567', text: 'Bel ons' }], callingCode: null });
    expect(phones.map((p) => p.normalized)).toEqual(['+3291234567']);
  });
});

describe('emails', () => {
  it('normalizes and rejects asset names and keys', () => {
    expect(normalizeEmail('mailto:Info@Bakkerij.BE?subject=Hallo')).toBe('info@bakkerij.be');
    expect(normalizeEmail('mailto:a%40b.com')).toBe('a@b.com');
    expect(normalizeEmail('logo@2x.png')).toBeNull();
    expect(normalizeEmail('sprite@3x.webp')).toBeNull();
    expect(normalizeEmail('icon@example.svg')).toBeNull();
    expect(normalizeEmail('0123456789abcdef0123456789abcdef@o12345.ingest.sentry.io')).toBeNull();
    expect(normalizeEmail('not-an-email')).toBeNull();
  });

  it('extracts from mailto links first, then text; de-duplicated, lowercased', () => {
    const emails = extractEmails({
      text: 'Mail INFO@Bakkerij.BE or see logo@2x.png, also jan.peeters+shop@example.co.uk. Or info@bakkerij.be again.',
      mailtoLinks: [{ href: 'mailto:Contact@Example.com?subject=Hi', text: 'Mail us', selector: '#m' }],
    });
    expect(emails.map((e) => [e.normalized, e.source])).toEqual([
      ['contact@example.com', 'link'], ['info@bakkerij.be', 'text'], ['jan.peeters+shop@example.co.uk', 'text'],
    ]);
    expect(emails[0]).toMatchObject({ raw: 'Contact@Example.com', context: 'Mail us', selector: '#m' });
  });
});

describe('addresses', () => {
  it('finds street + postcode patterns for BE/NL/DE/FR/UK/US, one per line', () => {
    const text = [
      'Bezoek ons: Kerkstraat 12, 9000 Gent', 'Hauptstraße 5, 10115 Berlin', '12 rue de la Paix, 75002 Paris', '221B Baker Street, London NW1 6XE',
      '123 Main St, Springfield, IL 62704', 'Dorpsstraat 1a', '1234 AB Utrecht', 'Opgericht in 2019, 2024 Antwerpen', 'Lange Lozanastraat 142 bus 3, 2018 Antwerpen',
    ].join('\n');
    const found = extractAddresses({ text, jsonLd: [], addressElements: [] }).map((a) => a.normalized);
    expect(found).toEqual(expect.arrayContaining([
      'kerkstraat 12 9000 gent', 'hauptstrasse 5 10115 berlin', '12 rue de la paix 75002 paris', '221b baker street london nw1 6xe',
      '123 main st springfield il 62704', 'dorpsstraat 1a 1234ab utrecht',
    ]));
    expect(found.some((a) => a.includes('lozanastraat 142'))).toBe(true);
    expect(found.some((a) => a.startsWith('il 62704'))).toBe(false);   // no match across lines
    expect(found.some((a) => a.includes('opgericht'))).toBe(false);
  });

  it('reads schema.org PostalAddress and <address> blocks', () => {
    const jsonLd = [{ '@context': 'https://schema.org', '@type': 'LocalBusiness', name: 'X', address: { '@type': 'PostalAddress', streetAddress: 'Veldstraat 1', postalCode: '9000', addressLocality: 'Gent', addressCountry: 'BE' } }];
    const out = extractAddresses({ text: '', jsonLd, addressElements: [{ text: 'Bakkerij Jan\nMarkt 3\n8000 Brugge\nTel 050 12 34 56', selector: 'footer address' }] });
    expect(out.map((a) => [a.raw, a.source])).toEqual([['Veldstraat 1, 9000 Gent, BE', 'jsonld'], ['Markt 3, 8000 Brugge', 'text']]);
    expect(out[1].selector).toBe('footer address');
  });

  it('normalizeAddress makes formatting differences comparable', () => {
    expect(normalizeAddress('Dorpsstraat 1A,\n1234 AB  Utrecht')).toBe(normalizeAddress('dorpsstraat 1a 1234AB utrecht'));
    expect(normalizeAddress('Hauptstr. 5, 10115 Berlin')).toBe('hauptstrasse 5 10115 berlin');
    expect(normalizeAddress('Chaussée de Wavre 1')).toBe('chaussee de wavre 1');
  });
});

describe('opening hours', () => {
  it('parses days and time ranges in EN/NL/FR/DE', () => {
    expect(parseDays('mon - fri')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(parseDays('ma t/m vr')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(parseDays('lundi au vendredi')).toEqual(['mon', 'tue', 'wed', 'thu', 'fri']);
    expect(parseDays('sa, so')).toEqual(['sat', 'sun']);
    expect(parseDays('vrijdag tot zondag')).toEqual(['fri', 'sat', 'sun']);
    expect(parseDays('elke dag')).toHaveLength(7);
    expect(parseDays('weekend')).toEqual(['sat', 'sun']);
    expect(parseTimeRanges('9am - 5pm')).toBe('09:00-17:00');
    expect(parseTimeRanges('8:30 - 12:00 en 13:00 - 18:00')).toBe('08:30-12:00, 13:00-18:00');
    expect(parseTimeRanges('9h - 18h')).toBe('09:00-18:00');
    expect(parseTimeRanges('08u00 - 17u30')).toBe('08:00-17:30');
    expect(parseTimeRanges('9 - 13 uhr')).toBe('09:00-13:00');
    expect(parseTimeRanges('9 - 5')).toBeNull(); // too ambiguous without units
  });

  it('keeps separate schedules separate so contradictions stay visible', () => {
    const lines = toLines([
      'Opening hours', 'Mon-Fri 9am - 5pm', 'Sat 10:00-14:00', 'Sun closed', '',
      'Öffnungszeiten', 'Mo - Fr: 8:00 - 18:00 Uhr', 'Sa: 9 - 13 Uhr', 'So: geschlossen', '',
      'Horaires', 'Lundi au vendredi : 9h - 18h', 'Samedi : 10h00 - 16h00', 'Dimanche : fermé', '',
      'Openingsuren', 'ma t/m vr 08u00 - 17u30', 'za 09:00-12:00',
    ].join('\n'));
    const out = extractOpeningHoursFromText(lines);
    expect(out.map((o) => o.context)).toEqual(['Opening hours', 'Öffnungszeiten', 'Horaires', 'Openingsuren']);
    expect(out[0].normalized).toEqual({ mon: '09:00-17:00', tue: '09:00-17:00', wed: '09:00-17:00', thu: '09:00-17:00', fri: '09:00-17:00', sat: '10:00-14:00', sun: 'closed' });
    expect(out[1].normalized).toMatchObject({ mon: '08:00-18:00', sat: '09:00-13:00', sun: 'closed' });
    expect(out[2].normalized).toMatchObject({ fri: '09:00-18:00', sat: '10:00-16:00', sun: 'closed' });
    expect(out[3].normalized).toEqual({ mon: '08:00-17:30', tue: '08:00-17:30', wed: '08:00-17:30', thu: '08:00-17:30', fri: '08:00-17:30', sat: '09:00-12:00' });
    expect(out.every((o) => o.source === 'text')).toBe(true);
  });

  it('splits several day groups written on one line (regression: Sunday hours were given to Tue-Sat)', () => {
    const out = extractOpeningHoursFromText(['Opening hours', 'Tuesday–Saturday 07:00–18:00, Sunday 07:00–13:00, Monday closed']);
    expect(out[0].normalized).toEqual({ tue: '07:00-18:00', wed: '07:00-18:00', thu: '07:00-18:00', fri: '07:00-18:00', sat: '07:00-18:00', sun: '07:00-13:00', mon: 'closed' });
    const nl = extractOpeningHoursFromText(['Openingsuren', 'dinsdag–zaterdag 07:00–18:00, zondag 07:00–13:00, maandag gesloten']);
    expect(nl[0].normalized).toMatchObject({ sat: '07:00-18:00', sun: '07:00-13:00', mon: 'closed' });
    // Two ranges for the same days stay together.
    const split = extractOpeningHoursFromText(['Monday to Friday 8:30 - 12:00 and 13:00 - 18:00']);
    expect(split[0].normalized).toMatchObject({ mon: '08:30-12:00, 13:00-18:00', fri: '08:30-12:00, 13:00-18:00' });
  });

  it('handles day and hours on alternating lines (tables, definition lists)', () => {
    const out = extractOpeningHoursFromText(['Maandag', '09:00 - 18:00', 'Dinsdag', '09:00 - 18:00', 'Zondag', 'Gesloten']);
    expect(out[0].normalized).toEqual({ mon: '09:00-18:00', tue: '09:00-18:00', sun: 'closed' });
  });

  it('ignores text that only mentions days', () => {
    expect(extractOpeningHoursFromText(['We bake fresh bread every Monday morning.', 'Call us on Friday.'])).toEqual([]);
  });

  it('reads schema.org openingHours and openingHoursSpecification', () => {
    expect(parseSchemaOpeningHoursString('Mo-Fr 09:00-17:00')).toMatchObject({ mon: '09:00-17:00', fri: '09:00-17:00' });
    expect(parseSchemaOpeningHoursString('Mo,We 10:00-12:00; Sa 10:00-14:00')).toEqual({ mon: '10:00-12:00', wed: '10:00-12:00', sat: '10:00-14:00' });
    const out = extractOpeningHoursFromJsonLd([
      { '@type': 'Store', name: 'Shop', openingHours: ['Mo-Fr 09:00-17:00', 'Sa 10:00-14:00'] },
      { '@graph': [{ '@type': 'Bakery', name: 'Bakkerij', openingHoursSpecification: [
        { dayOfWeek: ['https://schema.org/Monday', 'Tuesday'], opens: '07:00:00', closes: '18:00:00' },
        { dayOfWeek: 'Sunday', opens: '00:00', closes: '00:00' },
        { dayOfWeek: 'Saturday', opens: '08:00', closes: '12:00', validFrom: '2026-12-24', validThrough: '2026-12-26' },
      ] }] },
    ]);
    expect(out[0]).toMatchObject({ source: 'jsonld', normalized: { mon: '09:00-17:00', fri: '09:00-17:00', sat: '10:00-14:00' } });
    expect(out[1]).toMatchObject({ source: 'jsonld', normalized: { mon: '07:00-18:00', tue: '07:00-18:00', sun: 'closed' }, context: 'Structured data (Bakkerij)' });
    expect(out[1].normalized).not.toHaveProperty('sat'); // seasonal override ignored
  });
});

describe('prices', () => {
  it.each([
    ['1.250,00', 1250], ['1,250.00', 1250], ['12,5', 12.5], ['1.250', 1250], ['12.50', 12.5], ['12,-', 12], ['1 250,00', 1250], ['abc', null],
  ])('parseAmount(%s) = %s', (raw, n) => {
    expect(parseAmount(raw)).toBe(n);
  });

  it('labels each price with its row text, or the heading when the row has none', () => {
    const out = extractPrices([
      { text: 'Knippen dames € 35,00', heading: 'Tarieven' }, { text: 'Coupe homme 25 €', heading: 'Tarifs' },
      { text: 'Herrenhaarschnitt 1.250,00 EUR', heading: null }, { text: 'Small $5 Large $8.50', heading: 'Coffee' },
      { text: 'Tea £2.20', heading: null }, { text: '€49', heading: 'Starter plan' }, { text: 'Wash & cut | €30 | €25', heading: null },
      { text: 'Discount 20%', heading: null }, { text: 'Vanaf € 12,50 p.p.', heading: 'Lunch' },
    ]);
    expect(out.map((p) => [p.label, p.amount, p.currency])).toEqual([
      ['Knippen dames', 35, 'EUR'], ['Coupe homme', 25, 'EUR'], ['Herrenhaarschnitt', 1250, 'EUR'], ['Small', 5, 'USD'], ['Large', 8.5, 'USD'],
      ['Tea', 2.2, 'GBP'], ['Starter plan', 49, 'EUR'], ['Wash & cut', 30, 'EUR'], ['Wash & cut', 25, 'EUR'], ['Lunch', 12.5, 'EUR'],
    ]);
    expect(out[0]).toMatchObject({ raw: '€ 35,00', context: 'Knippen dames € 35,00' });
  });

  it('a table row names its item by the row header, not by the section heading (regression: restaurant lunch menu)', () => {
    const out = extractPrices([
      { text: 'Lunch menu Starter and main course of the week EUR 21', heading: 'Set menus', label: 'Lunch menu' },
      { text: 'Sourdough loaf EUR 3.80 EUR 5.90', heading: 'Prices per loaf', label: 'Sourdough loaf' },
    ]);
    expect(out.map((p) => [p.label, p.amount])).toEqual([['Lunch menu', 21], ['Sourdough loaf', 3.8], ['Sourdough loaf', 5.9]]);
    expect(out[0]!.context).toBe('Lunch menu Starter and main course of the week EUR 21');
  });

  it('falls back to line-based extraction with the nearest preceding short line as heading', () => {
    expect(extractPricesFromText(['Menu', 'Soep van de dag', '€ 6,50', 'Croque monsieur € 9'])).toEqual([
      expect.objectContaining({ label: 'Soep van de dag', amount: 6.5 }), expect.objectContaining({ label: 'Croque monsieur', amount: 9 }),
    ]);
  });
});

describe('copyright, social links, business names, JSON-LD', () => {
  it('copyright years (range -> end year)', () => {
    expect(extractCopyrightYears('© 2019 Bakkerij Jan')).toEqual([2019]);
    expect(extractCopyrightYears('Copyright 2015-2021 Foo')).toEqual([2021]);
    expect(extractCopyrightYears('© 2015–24 Foo')).toEqual([2024]);
    expect(extractCopyrightYears('(c) 2023 Bar. 2018 © Baz')).toEqual([2018, 2023]);
    expect(extractCopyrightYears('Copyright © Bakkerij Jan 2020')).toEqual([2020]);
    expect(extractCopyrightYears('Founded in 2019. Call 2019 1234.')).toEqual([]);
  });

  it('social profile links only (no share intents)', () => {
    expect(extractSocialLinks([
      'https://www.facebook.com/bakkerijjan/', 'https://www.facebook.com/sharer/sharer.php?u=x', 'https://twitter.com/intent/tweet?x',
      'https://instagram.com/bakkerij?igshid=abc', 'https://example.com/', 'https://www.linkedin.com/', 'https://www.youtube.com/watch?v=1',
      'https://www.youtube.com/@bakkerij', 'mailto:a@b.c',
    ])).toEqual(['https://www.facebook.com/bakkerijjan', 'https://instagram.com/bakkerij', 'https://www.youtube.com/@bakkerij']);
  });

  it('business names from og:site_name and organisation-like JSON-LD', () => {
    expect(extractBusinessNames({ ogSiteName: 'Bakkerij Jan', jsonLd: [{ '@graph': [{ '@type': 'Bakery', name: 'Bakkerij Jan BV' }, { '@type': 'WebPage', name: 'Home' }, { '@type': 'Person', name: 'Jan' }] }] }))
      .toEqual(['Bakkerij Jan', 'Bakkerij Jan BV']);
  });

  it('JSON-LD: invalid blocks skipped, HTML comments tolerated', () => {
    expect(parseJsonLdBlocks(['{"a":1}', '{bad', '<!-- {"b":2} -->', '', '[1,2]'])).toEqual([{ a: 1 }, { b: 2 }, [1, 2]]);
    expect(parseJsonLdBlocks(['x'.repeat(300_000)])).toEqual([]);
    const big = JSON.stringify({ '@type': 'Thing', description: 'y'.repeat(150_000) });
    expect(parseJsonLdBlocks([big, big, big, '{"small":true}'])).toHaveLength(2); // total budget: one big block + the small one
  });
});

describe('visible error text', () => {
  it.each([
    ['Fatal error: Uncaught Error: Call to undefined function foo() in /var/www/html/index.php:12', 'php_fatal'],
    ['Warning: mysqli_connect(): (HY000/2002): Connection refused in /var/www/db.php on line 4', 'php_error'],
    ['SQLSTATE[HY000] [2002] Connection refused', 'sql'],
    ['Error establishing a database connection', 'database'],
    ['Internal Server Error', 'http_500'],
    ['502 Bad Gateway', 'http_500'],
    ['404 Not Found', 'http_404'],
    ['Pagina niet gevonden', 'http_404'],
    ['The requested URL /x was not found on this server.', 'http_404_server'],
    ['Whoops, looks like something went wrong.', 'whoops'],
    ['Er is iets misgegaan', 'whoops'],
    ['Uncaught TypeError: Cannot read properties of undefined', 'uncaught'],
    ['TypeError: x is not a function', 'js_error'],
    ['undefined', 'js_value'],
    ['NaN', 'js_value'],
    ['[object Object]', 'js_value'],
    ['Price: undefined', 'js_value_inline'],
    ['Totaal: € NaN', 'js_value_inline'],
    ['Hello {{ user.name }}', 'template_tag'],
    ['Welkom {% if user %}', 'template_tag'],
    ['at Object.<anonymous> (/app/server.js:10:15)', 'stack_trace'],
    ['Traceback (most recent call last):', 'stack_trace'],
  ])('%s -> %s', (line, pattern) => {
    expect(findErrorTexts([line])).toEqual([{ text: line, pattern }]);
  });

  it.each([
    'We are undefined in our ambition? No: we are defined by quality.', 'Our team is ready to help', 'Warning: hot surface', 'Not found what you need? Call us.',
    'Error-free installations since 1998', 'Price on request', 'Opening hours: 9:00 - 17:00',
  ])('no false positive: %s', (line) => {
    expect(findErrorTexts([line])).toEqual([]);
  });

  it('caps the number of hits', () => {
    expect(findErrorTexts(Array.from({ length: 30 }, (_, i) => `Fatal error: x${i}`), 5)).toHaveLength(5);
  });
});

describe('bot protection detection', () => {
  it('recognises challenge interstitials', () => {
    expect(detectBotProtection({ status: 503, title: 'Just a moment...', text: 'Checking your browser before accessing example.com. Ray ID: 1', headers: {} })).toBe('Challenge page ("Just a moment...")');
    expect(detectBotProtection({ status: 200, title: 'x', text: 'short', headers: { 'cf-mitigated': 'challenge' } })).toBe('Cloudflare challenge page');
    expect(detectBotProtection({ status: 200, title: 'Security check', text: 'Please verify you are a human. Press & Hold to confirm.', headers: {} })).toBeTruthy();
    expect(detectBotProtection({ status: 200, title: 'Shop', text: 'One moment', html: '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script>' })).toBe('Bot-protection challenge');
  });
  it('does not flag normal pages', () => {
    expect(detectBotProtection({ status: 200, title: 'Bakkerij Jan', text: 'Welcome to our bakery. Fresh bread daily.', headers: {} })).toBeNull();
    expect(detectBotProtection({ status: 200, title: 'Access denied', text: 'You need to log in to see your orders. '.repeat(40), headers: {} })).toBeNull();
    expect(detectBotProtection({ status: 200, title: 'Contact', text: 'This form is protected by reCAPTCHA. '.repeat(50), headers: {}, html: '<script src="https://www.google.com/recaptcha/api.js"></script>' })).toBeNull();
  });
});

describe('extractFacts (whole page)', () => {
  it('combines all extractors on DOM-serialised input', () => {
    const facts = extractFacts({
      text: 'Bakkerij Jan\nBel 09 123 45 67\ninfo@bakkerij-jan.be\nKerkstraat 12, 9000 Gent\nMaandag - Vrijdag: 07:00 - 18:00\nZondag: gesloten\nCroissant € 1,50\n© 2021 Bakkerij Jan',
      hostname: 'www.bakkerij-jan.be', lang: 'nl',
      links: [{ href: 'tel:+3291234567', rawHref: 'tel:+3291234567', text: 'Bel ons' }, { href: 'https://www.instagram.com/bakkerijjan/', rawHref: 'https://www.instagram.com/bakkerijjan/', text: 'Instagram' }],
      jsonLd: [{ '@type': 'Bakery', name: 'Bakkerij Jan BV' }], ogSiteName: null, addressElements: [],
    });
    expect(facts.phones.map((p) => p.normalized)).toEqual(['+3291234567']);
    expect(facts.emails.map((e) => e.normalized)).toEqual(['info@bakkerij-jan.be']);
    expect(facts.addresses.map((a) => a.normalized)).toEqual(['kerkstraat 12 9000 gent']);
    expect(facts.openingHours[0].normalized).toMatchObject({ mon: '07:00-18:00', fri: '07:00-18:00', sun: 'closed' });
    expect(facts.prices).toEqual([expect.objectContaining({ label: 'Croissant', amount: 1.5, currency: 'EUR' })]);
    expect(facts.copyrightYears).toEqual([2021]);
    expect(facts.socialLinks).toEqual(['https://www.instagram.com/bakkerijjan']);
    expect(facts.businessNames).toEqual(['Bakkerij Jan BV']);
  });
});
