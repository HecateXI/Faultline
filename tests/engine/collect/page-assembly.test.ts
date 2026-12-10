import { describe, expect, it } from 'vitest';
import { buildPageSnapshot, classifyLink, describeNavError, imageSize, type ViewCapture } from '@/engine/collect/page';
import type { RawPageData } from '@/engine/collect/inpage';
import { makePng } from './site-server';
import { describePageError } from '@/engine/collect/browser';

describe('describePageError', () => {
  it('keeps the message on the first line and adds the script location of the first stack frame', () => {
    expect(describePageError({ name: 'TypeError', message: "Cannot read properties of null (reading 'addEventListener')", stack: "TypeError: Cannot read properties of null (reading 'addEventListener')\n    at http://127.0.0.1:4105/membership:57:41" }))
      .toBe("TypeError: Cannot read properties of null (reading 'addEventListener')\n    at http://127.0.0.1:4105/membership:57:41");
    expect(describePageError({ name: 'Error', message: 'boom', stack: 'Error: boom\n    at init (https://cdn.example.com/w.js?v=2:1:200)\n    at https://site.example/app.js:3:1' }))
      .toBe('Error: boom\n    at https://cdn.example.com/w.js?v=2:1:200');
    expect(describePageError({ name: 'Error', message: 'no stack' })).toBe('Error: no stack');
    expect(describePageError({ message: 'eval', stack: 'Error: eval\n    at <anonymous>:1:1' })).toBe('eval');
  });
});

describe('classifyLink', () => {
  it.each([
    [null, '', false, 'empty'], ['', '', false, 'empty'], ['#', 'https://x.be/#', true, 'empty'], ['javascript:void(0)', '', false, 'javascript'],
    ['mailto:a@b.be', '', false, 'mailto'], ['tel:+32', '', false, 'tel'], ['#team', 'https://x.be/#team', true, 'anchor'],
    ['/contact', 'https://x.be/contact', false, 'http'], ['ftp://x.be/f', 'ftp://x.be/f', false, 'other'],
  ] as const)('%s -> %s', (raw, href, same, kind) => {
    expect(classifyLink(raw, href, same)).toBe(kind);
  });
});

describe('describeNavError / imageSize', () => {
  it('produces short, stable navigation errors', () => {
    expect(describeNavError(new Error('page.goto: net::ERR_CONNECTION_REFUSED at http://x/\nCall log: ...'))).toBe('net::ERR_CONNECTION_REFUSED');
    expect(describeNavError(new Error('page.goto: Timeout 20000ms exceeded.'))).toMatch(/^timeout:/);
    expect(describeNavError(new Error('Download is starting'))).toMatch(/^download:/);
  });
  it('reads PNG and JPEG dimensions', () => {
    expect(imageSize(makePng(40, 30))).toEqual({ width: 40, height: 30 });
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20, 0x03, 0x01, 0x22, 0x00]);
    expect(imageSize(jpeg)).toEqual({ width: 800, height: 600 });
    expect(imageSize(Buffer.from('not an image'))).toBeNull();
  });
});

describe('buildPageSnapshot', () => {
  const raw: RawPageData = {
    url: 'https://www.bakkerij.be/contact', title: 'Contact', lang: 'nl-BE', metaDescription: 'Bel ons', ogSiteName: 'Bakkerij', h1: 'Contact',
    text: 'Contact\nBel 09 123 45 67\n' + 'x'.repeat(30_000),
    links: [
      { rawHref: '/', href: 'https://www.bakkerij.be/', text: 'Home', inNav: true, selector: 'nav a', nofollow: false, sameDocument: false },
      { rawHref: 'https://bakkerij.be/menu', href: 'https://bakkerij.be/menu', text: 'Menu', inNav: true, selector: 'nav a:nth-of-type(2)', nofollow: false, sameDocument: false },
      { rawHref: 'https://shop.bakkerij.be/', href: 'https://shop.bakkerij.be/', text: 'Shop', inNav: false, selector: '#shop', nofollow: true, sameDocument: false },
      { rawHref: '#map', href: 'https://www.bakkerij.be/contact#map', text: 'Map', inNav: false, selector: '#m', nofollow: false, sameDocument: true, anchorTargetExists: false },
      { rawHref: 'tel:+3291234567', href: 'tel:+3291234567', text: 'Bel', inNav: false, selector: '#tel', nofollow: false, sameDocument: false },
    ],
    images: [{ src: 'https://www.bakkerij.be/a.png', alt: null, selector: 'img', loaded: false, visible: true, width: 10, height: 10 }],
    forms: [{ selector: 'form', action: 'https://www.bakkerij.be/send', method: 'post', role: null, idClass: 'contact-form', heading: 'Stuur ons een bericht', fields: [{ name: 'msg', type: 'textarea', label: 'Bericht', placeholder: null, required: true }], hasSubmitControl: true, submitText: 'Verzenden' }],
    iframes: [{ src: 'https://calendly.com/bakkerij', selector: 'iframe', title: null, visible: true }, { src: 'https://www.youtube.com/embed/x', selector: 'iframe:nth-of-type(2)', title: null, visible: true }],
    jsonLd: ['{"@type":"Bakery","name":"Bakkerij BV"}', '{broken'], addressElements: [], priceBlocks: [],
  };
  const capture: ViewCapture = { status: 200, navError: null, finalUrl: 'https://www.bakkerij.be/contact', redirectChain: ['http://bakkerij.be/contact'], contentType: 'text/html', headers: {}, raw, view: null, challenge: null, nofollow: false };
  const site = { hostname: 'www.bakkerij.be', isInternal: (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') === 'bakkerij.be'; } catch { return false; } } };

  it('assembles every PageSnapshot field from the DOM data', () => {
    const p = buildPageSnapshot({ url: 'http://bakkerij.be/contact', depth: 1, discoveredFrom: 'https://www.bakkerij.be/', capture, site });
    expect(p).toMatchObject({ url: 'http://bakkerij.be/contact', finalUrl: 'https://www.bakkerij.be/contact', depth: 1, status: 200, redirectChain: ['http://bakkerij.be/contact'], title: 'Contact', lang: 'nl-BE', metaDescription: 'Bel ons', pageType: 'contact' });
    expect(p.text.length).toBe(20_000);
    expect(p.text).not.toContain('\n');
    expect(p.links.map((l) => [l.kind, l.internal])).toEqual([['http', true], ['http', true], ['http', false], ['anchor', true], ['tel', false]]);
    expect(p.links[3]).toMatchObject({ href: '#map', anchorTargetExists: false });
    expect(p.links[2].nofollow).toBe(true);
    expect(p.forms.map((f) => [f.purpose, f.embeddedProvider ?? null])).toEqual([['contact', null], ['booking', 'Calendly']]);
    expect(p.jsonLd).toEqual([{ '@type': 'Bakery', name: 'Bakkerij BV' }]);
    expect(p.facts.phones.map((x) => x.normalized)).toEqual(['+3291234567']);
    expect(p.facts.businessNames).toEqual(['Bakkerij', 'Bakkerij BV']);
    expect(p.views).toEqual({});
  });

  it('keeps status and error for pages that did not load, and marks the start page as home', () => {
    const failed = buildPageSnapshot({ url: 'https://www.bakkerij.be/', depth: 0, discoveredFrom: null, capture: { ...capture, finalUrl: 'https://www.bakkerij.be/welkom', status: null, navError: 'net::ERR_CONNECTION_RESET', raw: null }, site });
    expect(failed).toMatchObject({ status: null, navError: 'net::ERR_CONNECTION_RESET', pageType: 'home', links: [], text: '' });
  });
});
