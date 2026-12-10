import { describe, expect, it } from 'vitest';
import { crawlKey, displayPath, embedsForbiddenAddress, isSameSite, linkTargetKind, normalizeCrawlUrl, registrableDomain, siteKey, trapReason } from '@/engine/collect/urls';
import { classifyPageType, detectEmbedProvider, inferControlPurpose, inferFormPurpose, linkPriority } from '@/engine/collect/vocab';
import { sanitizeLimits } from '@/engine/collect';

describe('normalizeCrawlUrl', () => {
  it.each([
    ['https://example.com/a#section', 'https://example.com/a'],
    ['https://example.com/a?utm_source=x&utm_medium=y&b=2&a=1', 'https://example.com/a?a=1&b=2'],
    ['https://example.com/?fbclid=abc&gclid=def', 'https://example.com/'],
    ['https://example.com/p?msclkid=1&id=7&_ga=2', 'https://example.com/p?id=7'],
    ['https://example.com/p?b=2&a=1&a=0', 'https://example.com/p?a=0&a=1&b=2'],
    ['https://user:pw@Example.COM./x//y', 'https://example.com/x/y'],
    ['HTTP://example.com:80/', 'http://example.com/'],
    ['https://example.com:443/x', 'https://example.com/x'],
  ])('%s -> %s', (input, out) => {
    expect(normalizeCrawlUrl(input)).toBe(out);
  });

  it('resolves relative URLs and refuses non-http(s)', () => {
    expect(normalizeCrawlUrl('../b?utm_campaign=z', 'https://example.com/x/y/z')).toBe('https://example.com/x/b');
    expect(normalizeCrawlUrl('mailto:a@b.c')).toBeNull();
    expect(normalizeCrawlUrl('javascript:void(0)')).toBeNull();
    expect(normalizeCrawlUrl('ftp://example.com/')).toBeNull();
    expect(normalizeCrawlUrl('not a url')).toBeNull();
  });
});

describe('crawlKey (page identity for dedupe)', () => {
  it('treats scheme, www, trailing slash, index files, fragments and tracking params as the same page', () => {
    const variants = [
      'https://example.com/contact', 'http://example.com/contact', 'https://www.example.com/contact/', 'https://example.com/contact#form',
      'https://example.com/contact?utm_source=newsletter', 'https://example.com/contact/index.html', 'https://WWW.EXAMPLE.COM/contact/?fbclid=1',
    ];
    const keys = new Set(variants.map((v) => crawlKey(v)));
    expect(keys.size).toBe(1);
    expect([...keys][0]).toBe('example.com/contact');
  });

  it('keeps meaningful differences apart', () => {
    expect(crawlKey('https://example.com/a')).not.toBe(crawlKey('https://example.com/b'));
    expect(crawlKey('https://example.com/p?id=1')).not.toBe(crawlKey('https://example.com/p?id=2'));
    expect(crawlKey('https://shop.example.com/')).not.toBe(crawlKey('https://example.com/'));
    expect(crawlKey('http://127.0.0.1:4101/')).toBe('127.0.0.1:4101/');
    expect(crawlKey('http://127.0.0.1:4101/')).not.toBe(crawlKey('http://127.0.0.1:4102/'));
    expect(crawlKey('https://example.com/a?b=2&a=1')).toBe(crawlKey('https://example.com/a?a=1&b=2'));
  });
});

describe('siteKey / isSameSite (registrable domain, www = apex, other subdomains external)', () => {
  it.each([
    ['https://example.com/', 'https://www.example.com/contact', true],
    ['https://example.com/', 'http://example.com/', true],
    ['https://www.bakkerij.co.uk/', 'https://bakkerij.co.uk/menu', true],
    ['https://example.com/', 'https://shop.example.com/', false],
    ['https://example.com/', 'https://example.org/', false],
    ['https://example.com/', 'https://example.com.evil.net/', false],
    ['https://foo.github.io/', 'https://bar.github.io/', false], // public-suffix private domains
    ['http://127.0.0.1:4101/', 'http://127.0.0.1:4101/x', true],
    ['http://127.0.0.1:4101/', 'http://127.0.0.1:4102/', false],
  ])('%s vs %s -> %s', (a, b, same) => {
    expect(isSameSite(a, b)).toBe(same);
  });

  it('exposes keys and registrable domains', () => {
    expect(siteKey('https://www.example.com/x')).toBe('example.com');
    expect(siteKey('https://shop.example.com/x')).toBe('shop.example.com');
    expect(registrableDomain('https://a.b.example.co.uk/')).toBe('example.co.uk');
    expect(siteKey('nonsense')).toBeNull();
  });
});

describe('trapReason (crawler traps and passivity)', () => {
  it.each([
    ['https://example.com/', null],
    ['https://example.com/contact', null],
    ['https://example.com/diensten/onderhoud', null],
    ['https://example.com/products?page=2', null],
    ['https://example.com/search?q=bread&sort=price&color=red', null],
    ['https://example.com/blog/2024/05/', 'calendar_pattern'],
    ['https://example.com/news/2023/11/14', 'calendar_pattern'],
    ['https://example.com/agenda?date=2025-01-01', 'calendar_pattern'],
    ['https://example.com/events?month=5&year=2026', 'calendar_pattern'],
    ['https://example.com/calendar?month=5', 'calendar_pattern'],
    ['https://example.com/a?b=1&c=2&d=3&e=4', 'too_many_query_params'],
    ['https://example.com/a/b/a/b/a/b', 'repeating_path_segments'],
    ['https://example.com/shop/shop/page', 'repeating_path_segments'],
    ['https://example.com/x/x/page', null], // single-character segments are not treated as loops,
    ['https://example.com/a/b/c/a/c/a', 'repeating_path_segments'],
    ['https://example.com/1/2/3/4/5/6/7/8/9', 'path_too_deep'],
    ['https://example.com/logout', 'state_changing_path'],
    ['https://example.com/account/sign-out', 'state_changing_path'],
    ['https://example.com/uitloggen', 'state_changing_path'],
    ['https://example.com/cart/add?id=5', 'state_changing_path'],
    ['https://example.com/item/delete/7', 'state_changing_path'],
    ['https://example.com/de/abmelden', 'state_changing_path'],
    ['https://example.com/fr/deconnexion', 'state_changing_path'],
    ['https://example.com/wp-login.php', 'state_changing_path'],
    ['https://example.com/newsletter/unsubscribe', 'state_changing_path'],
    ['https://example.com/shop?add-to-cart=12', 'state_changing_path'],
    ['https://example.com/p?action=remove', 'state_changing_path'],
    ['https://example.com/p?action=view', 'state_changing_param'],
    ['https://example.com/p?_wpnonce=abc', 'state_changing_param'],
    ['https://example.com/menu.pdf', 'non_html_extension'],
    ['https://example.com/photo.JPG', 'non_html_extension'],
    ['https://example.com/app.js', 'non_html_extension'],
    ['https://example.com/list?page=999', 'deep_pagination'],
    ['https://example.com/blog/page/50/', 'deep_pagination'],
    [`https://example.com/${'a'.repeat(450)}`, 'url_too_long'],
    // Open-redirect / proxy parameters that carry a forbidden address are never requested (regression: hostile
    // fixture "/out?url=http://192.168.0.1/" was requested, and only the redirect hop was blocked).
    ['https://example.com/out?url=http%3A%2F%2F192.168.0.1%2F', 'embedded_private_address'],
    ['https://example.com/go?to=http://169.254.169.254/latest/meta-data/', 'embedded_private_address'],
    ['https://example.com/proxy?u=//localhost:22/', 'embedded_private_address'],
    ['https://example.com/view?file=file:///etc/passwd', 'embedded_private_address'],
    ['https://example.com/r?next=http://[::1]/admin', 'embedded_private_address'],
    ['https://example.com/out?url=https%3A%2F%2Fpartner.example.org%2Fpage', null],
    ['https://example.com/search?q=192.168.0.1', null],
  ])('%s -> %s', (url, reason) => {
    expect(trapReason(url)).toBe(reason);
  });

  it('embedsForbiddenAddress only looks at values that are addresses', () => {
    expect(embedsForbiddenAddress('http://10.0.0.5/')).toBe(true);
    expect(embedsForbiddenAddress('gopher://example.com/')).toBe(true);
    expect(embedsForbiddenAddress('https://www.example.org/')).toBe(false);
    expect(embedsForbiddenAddress('127.0.0.1')).toBe(false); // a bare word is not an address we would request
    expect(embedsForbiddenAddress('/relative/path')).toBe(false);
  });
});

describe('small URL helpers', () => {
  it('linkTargetKind and displayPath', () => {
    expect(linkTargetKind('https://example.com/a.png', true)).toBe('image');
    expect(linkTargetKind('https://example.com/menu.pdf', true)).toBe('document');
    expect(linkTargetKind('https://example.com/contact', true)).toBe('page');
    expect(linkTargetKind('https://other.com/x.png', false)).toBe('external');
    expect(displayPath('https://example.com/contact?x=1')).toBe('/contact');
    expect(displayPath('https://example.com/caf%C3%A9')).toBe('/café');
    expect(displayPath(`https://example.com/${'x'.repeat(100)}`).length).toBeLessThanOrEqual(48);
  });
});

describe('crawl priority (EN / NL / FR / DE)', () => {
  it.each([
    ['https://example.com/contact', 'Contact'], ['https://example.com/afspraak-maken', 'Maak een afspraak'], ['https://example.com/reserveren', 'Reserveren'],
    ['https://example.com/offerte', 'Vraag een offerte'], ['https://example.com/rendez-vous', 'Prendre rendez-vous'], ['https://example.com/devis', 'Demander un devis'],
    ['https://example.com/reservation', 'Réservation'], ['https://example.com/kontakt', 'Kontakt'], ['https://example.com/termin', 'Termin buchen'],
    ['https://example.com/angebot', 'Angebot anfordern'], ['https://example.com/book', 'Book now'],
  ])('%s is top priority', (href, text) => {
    expect(linkPriority(href, text, false)).toBe(6);
  });

  it('ranks pricing/shop over services over about over generic over legal', () => {
    const p = (href: string, text: string) => linkPriority(href, text, false);
    expect(p('https://example.com/prijzen', 'Prijzen')).toBe(5);
    expect(p('https://example.com/tarieven', 'Tarieven')).toBe(5);
    expect(p('https://example.com/tarifs', 'Nos tarifs')).toBe(5);
    expect(p('https://example.com/preise', 'Preise')).toBe(5);
    expect(p('https://example.com/menu', 'Menu')).toBe(5);
    expect(p('https://example.com/winkelwagen', 'Winkelwagen')).toBe(5);
    expect(p('https://example.com/panier', 'Panier')).toBe(5);
    expect(p('https://example.com/diensten', 'Onze diensten')).toBe(4);
    expect(p('https://example.com/over-ons', 'Over ons')).toBe(3);
    expect(p('https://example.com/blog/post-1', 'Read more')).toBe(1);
    expect(p('https://example.com/privacy', 'Privacybeleid')).toBe(0);
    expect(linkPriority('https://example.com/diensten', 'Diensten', true)).toBe(5); // nav bonus
  });
});

describe('classifyPageType', () => {
  it.each([
    ['https://example.com/', 'home'], ['https://example.com/nl/', 'home'], ['https://example.com/index.html', 'home'],
    ['https://example.com/contact', 'contact'], ['https://example.com/kontakt', 'contact'], ['https://example.com/nous-contacter', 'contact'],
    ['https://example.com/afspraak', 'booking'], ['https://example.com/reservation', 'booking'], ['https://example.com/termin-buchen', 'booking'],
    ['https://example.com/offerte-aanvragen', 'contact'], ['https://example.com/devis', 'contact'],
    ['https://example.com/winkelwagen', 'checkout'], ['https://example.com/checkout', 'checkout'], ['https://example.com/warenkorb', 'checkout'],
    ['https://example.com/tarieven', 'pricing'], ['https://example.com/speisekarte', 'pricing'], ['https://example.com/carte', 'pricing'],
    ['https://example.com/diensten', 'services'], ['https://example.com/leistungen', 'services'], ['https://example.com/prestations', 'services'],
    ['https://example.com/over-ons', 'about'], ['https://example.com/qui-sommes-nous', 'about'], ['https://example.com/ueber-uns', 'about'],
    ['https://example.com/privacy-policy', 'legal'], ['https://example.com/impressum', 'legal'], ['https://example.com/mentions-legales', 'legal'],
    ['https://example.com/blog/our-new-oven', 'other'],
  ])('%s -> %s', (url, type) => {
    expect(classifyPageType(url)).toBe(type);
  });

  it('falls back to the heading and title when the URL says nothing', () => {
    expect(classifyPageType('https://example.com/page-12', { h1: 'Neem contact op' })).toBe('contact');
    expect(classifyPageType('https://example.com/p?id=4', { title: 'Tarifs - Salon Belle' })).toBe('pricing');
  });
});

describe('inferControlPurpose', () => {
  it.each([
    [{ text: 'Book now', href: '/booking' }, 'booking'],
    [{ text: 'Maak een afspraak', href: null }, 'booking'],
    [{ text: 'Réserver une table', href: '#' }, 'booking'],
    [{ text: 'Termin vereinbaren', href: '/x' }, 'booking'],
    [{ text: 'Vraag een offerte aan', href: '/x' }, 'quote'],
    [{ text: 'Demander un devis', href: '/x' }, 'quote'],
    [{ text: 'Kostenvoranschlag', href: '/x' }, 'quote'],
    [{ text: 'In winkelwagen', href: null }, 'checkout'],
    [{ text: 'Ajouter au panier', href: null }, 'checkout'],
    [{ text: 'Jetzt kaufen', href: null }, 'checkout'],
    [{ text: 'Contact us', href: '/x' }, 'contact'],
    [{ text: 'Neem contact op', href: '/x' }, 'contact'],
    [{ text: 'Kontaktieren Sie uns', href: '/x' }, 'contact'],
    [{ text: 'Bel ons', href: null }, 'call'],
    [{ text: '09 123 45 67', href: 'tel:+3291234567' }, 'call'],
    [{ text: 'Mail', href: 'mailto:a@b.be' }, 'email'],
    [{ text: 'WhatsApp', href: 'https://wa.me/3212345678' }, 'contact'],
    [{ text: '', href: '/x', ariaLabel: 'Toggle navigation' }, 'menu'],
    [{ text: 'Read more', href: '/blog/x' }, 'other'],
    [{ text: 'Go', href: 'https://example.com/reserveren' }, 'booking'],
  ])('%o -> %s', (input, purpose) => {
    expect(inferControlPurpose(input)).toBe(purpose);
  });
});

describe('inferFormPurpose', () => {
  const f = (fields: Array<[string | null, string, string | null]>, extra: Partial<Parameters<typeof inferFormPurpose>[0]> = {}) => inferFormPurpose({
    fields: fields.map(([name, type, label]) => ({ name, type, label })), submitText: null, heading: null, action: null, idClass: '', role: null, ...extra,
  });
  it('recognises forms in EN/NL/FR/DE', () => {
    expect(f([['name', 'text', 'Name'], ['email', 'email', 'Email'], ['message', 'textarea', 'Message']], { submitText: 'Send' })).toBe('contact');
    expect(f([['naam', 'text', 'Naam'], ['bericht', 'textarea', 'Uw bericht']], { submitText: 'Verzenden' })).toBe('contact');
    expect(f([['nom', 'text', 'Nom'], ['email', 'email', 'E-mail'], ['projet', 'textarea', 'Votre projet']], { heading: 'Demandez votre devis gratuit' })).toBe('quote');
    expect(f([['datum', 'date', 'Datum'], ['personen', 'number', 'Aantal personen']], { heading: 'Reserveer een tafel', submitText: 'Reserveren' })).toBe('booking');
    expect(f([['termin', 'datetime-local', 'Wunschtermin'], ['name', 'text', 'Name']], { submitText: 'Termin buchen' })).toBe('booking');
    expect(f([['q', 'search', null]])).toBe('search');
    expect(f([['s', 'text', 'Zoeken']], { role: 'search' })).toBe('search');
    expect(f([['email', 'email', 'E-mail']], { submitText: 'Inschrijven', heading: 'Nieuwsbrief' })).toBe('newsletter');
    expect(f([['user', 'text', 'Username'], ['pass', 'password', 'Password']], { submitText: 'Log in' })).toBe('login');
    expect(f([['card', 'text', 'Card number'], ['cvc', 'text', 'CVC']], { submitText: 'Pay now' })).toBe('checkout');
    expect(f([['x', 'checkbox', 'Remember']])).toBe('unknown');
  });
});

describe('detectEmbedProvider', () => {
  it.each([
    ['https://calendly.com/salon/30min', 'Calendly', 'booking'],
    ['https://form.typeform.com/to/abc', 'Typeform', 'contact'],
    ['https://share.hsforms.com/1abc', 'HubSpot', 'contact'],
    ['https://meetings.hubspot.com/jan', 'HubSpot Meetings', 'booking'],
    ['https://docs.google.com/forms/d/e/abc/viewform', 'Google Forms', 'contact'],
    ['https://tally.so/embed/abc', 'Tally', 'contact'],
    ['https://www.opentable.com/widget/reservation', 'OpenTable', 'booking'],
    ['https://booksy.com/widget/index.html?id=1', 'Booksy', 'booking'],
    ['https://salon.simplybook.me/v2/', 'SimplyBook', 'booking'],
  ])('%s -> %s', (src, name, purpose) => {
    expect(detectEmbedProvider(src)).toEqual({ name, purpose });
  });
  it('ignores unrelated iframes', () => {
    expect(detectEmbedProvider('https://docs.google.com/document/d/abc')).toBeNull();
    expect(detectEmbedProvider('https://www.youtube.com/embed/x')).toBeNull();
    expect(detectEmbedProvider('https://calendly.com.evil.example/x')).toBeNull();
    expect(detectEmbedProvider('nonsense')).toBeNull();
  });
});

describe('sanitizeLimits', () => {
  it('clamps values and orders viewports desktop first', () => {
    const l = sanitizeLimits({ maxPages: 9999, maxDepth: -3, maxDurationMs: 5, viewports: ['mobile', 'desktop', 'mobile', 'tablet' as never], maxLinkChecks: NaN, maxExternalLinkChecks: 10, perHostDelayMs: 50_000, runAccessibility: true, respectRobots: undefined as never });
    expect(l).toEqual({ maxPages: 200, maxDepth: 0, maxDurationMs: 10_000, viewports: ['desktop', 'mobile'], maxLinkChecks: 100, maxExternalLinkChecks: 10, perHostDelayMs: 10_000, runAccessibility: true, respectRobots: true });
    expect(sanitizeLimits({ ...l, viewports: [] }).viewports).toEqual(['desktop']);
  });
});
