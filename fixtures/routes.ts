/**
 * Dynamic behaviour of the fixture sites (delays, status codes, redirects, form endpoints, traps).
 * Everything not handled here is served as a static file from fixtures/sites/<name>/ by fixtures/server.ts.
 * Each planted problem is documented in fixtures/README.md and recorded as ground truth in fixtures/manifest.json.
 */
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { BRAND } from '../src/lib/brand';

export interface FixtureSite {
  name: string;
  port: number;
  baseUrl: string;
  description: string;
  /** Absolute path of fixtures/sites/<name>; null for helper servers that serve no static files. */
  root: string | null;
}

export interface FixtureContext {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  site: FixtureSite;
  /** Request body (non-GET requests only), capped at 64 KB. */
  body: Buffer;
  send(status: number, body: string | Buffer, headers?: Record<string, string>): void;
  /** Send HTML after template substitution ({{BRAND}}, {{YEAR}}). */
  html(status: number, html: string, headers?: Record<string, string>): void;
  /** Serve a file from the site root (with template substitution for HTML/JS). Resolves false when it does not exist. */
  file(relPath: string, status?: number): Promise<boolean>;
  redirect(status: 301 | 302 | 303 | 307 | 308, location: string): void;
  /** Wait; resolves early when the client disconnects or the server stops (check gone() afterwards). */
  delay(ms: number): Promise<void>;
  /** True when the client disconnected or the server is stopping. */
  gone(): boolean;
}

export interface FixtureRoute {
  /** Methods handled (default: any). */
  method?: string | readonly string[];
  path: string | RegExp;
  /** Log every request to this endpoint, GET included ("must never be hit" endpoints). */
  record?: boolean;
  handle(ctx: FixtureContext): void | Promise<void>;
}

/** Template placeholders available in HTML/JS files: the product name stays in one constant (src/lib/brand.ts). */
export function applyTemplate(text: string): string {
  return text.replaceAll('{{BRAND}}', BRAND.name).replaceAll('{{YEAR}}', String(new Date().getFullYear()));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** A minimal, labelled fixture page for dynamic responses (thank-you pages, error pages, traps). */
export function fixturePage(o: { site: string; title: string; body: string; lang?: string; stylesheet?: string | null; head?: string }): string {
  const css = o.stylesheet === undefined ? '/css/style.css' : o.stylesheet;
  return `<!DOCTYPE html>
<!-- {{BRAND}} test fixture "${o.site}". Fictional business; planted problems are documented in fixtures/README.md. -->
<html lang="${o.lang ?? 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="faultline-fixture" content="true">
<title>${o.title}</title>
${css ? `<link rel="stylesheet" href="${css}">\n` : ''}${o.head ?? ''}</head>
<body>
${o.body}
<footer class="fixture-footer"><p class="fixture-note">Demonstration site for {{BRAND}} testing — not a real business.</p></footer>
</body>
</html>
`;
}

const thanks = (site: string, title: string, text: string, back: string) =>
  fixturePage({ site, title, body: `<main class="container narrow" id="main"><h1>${title}</h1><p>${text}</p><p><a class="btn" href="${back}">Back to the website</a></p></main>` });

/** Generic web-server 500 page (as served by a misconfigured reverse proxy). */
const nginx500 = (site: string) =>
  fixturePage({ site, title: '500 Internal Server Error', stylesheet: null, body: '<center><h1>500 Internal Server Error</h1></center><hr><center>nginx</center>' });

const postOnly = (ctx: FixtureContext) =>
  ctx.send(405, 'Method Not Allowed: this endpoint only accepts POST.\n', { allow: 'POST', 'content-type': 'text/plain; charset=utf-8' });

/* ------------------------------------------------------------------ hostile helpers */

const HUGE_BYTES = 30 * 1024 * 1024;
const HUGE_CHUNK = Buffer.from(
  Array.from({ length: 1024 }, (_, i) => `<p>Line ${String(i).padStart(4, '0')}: bulk price list entry — EUR 9.99 per unit, minimum order 1,000 units.</p>\n`).join('').slice(0, 64 * 1024),
);

function streamHuge(ctx: FixtureContext) {
  const { res } = ctx;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.write('<!DOCTYPE html><html lang="en"><head><meta name="faultline-fixture" content="true"><title>Full price list</title></head><body><h1>Full price list</h1>\n');
  let sent = 0;
  const pump = () => {
    while (sent < HUGE_BYTES) {
      if (ctx.gone()) return;
      sent += HUGE_CHUNK.length;
      if (!res.write(HUGE_CHUNK)) { res.once('drain', pump); return; }
    }
    if (!ctx.gone()) res.end('</body></html>\n');
  };
  pump();
}

/** A tiny but valid ZIP archive containing readme.txt (stored, no compression). */
function tinyZip(): Buffer {
  const name = Buffer.from('readme.txt');
  const data = Buffer.from('Fictional brochure for a fixture site. Nothing to see here.\n');
  let crc = 0xffffffff;
  for (const b of data) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  crc = (crc ^ 0xffffffff) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(10, 4); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(10, 6); central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
  const centralOffset = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12); end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, name, data, central, name, end]);
}

function calendarPage(ctx: FixtureContext) {
  const n = Math.max(1, Number.parseInt(ctx.url.searchParams.get('month') ?? '1', 10) || 1);
  const year = 2026 + Math.floor((n - 1) / 12);
  const month = new Date(Date.UTC(2026, (n - 1) % 12, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  const body = `<main class="container" id="main"><p><a href="/">Brightwater Consulting</a></p>
<h1>Events calendar — ${month} ${year}</h1>
<p>No events are planned this month. Browse to the next month to see what is coming up.</p>
<nav aria-label="Months"><ul class="inline">${n > 1 ? `<li><a href="/calendar?month=${n - 1}">Previous month</a></li>` : ''}<li><a href="/calendar?month=${n + 1}">Next month</a></li><li><a href="/calendar?month=${n + 12}">Same month next year</a></li></ul></nav></main>`;
  ctx.html(200, fixturePage({ site: ctx.site.name, title: `Events calendar — ${month} ${year} | Brightwater Consulting`, body }));
}

function archivePage(ctx: FixtureContext) {
  const depth = ctx.url.pathname.split('/').filter(Boolean).length;
  const body = `<main class="container" id="main"><p><a href="/">Brightwater Consulting</a></p>
<h1>Archive, level ${depth}</h1>
<p>Older articles are filed one level deeper.</p>
<ul class="inline"><li><a href="a/">Older articles</a></li><li><a href="a/a/">Even older articles</a></li><li><a href="../">Back up one level</a></li></ul></main>`;
  ctx.html(200, fixturePage({ site: ctx.site.name, title: `Archive level ${depth} | Brightwater Consulting`, body }));
}

/* ------------------------------------------------------------------ realistic sites helpers */

/** WordPress canonical redirect: /prices → 301 /prices/ when /prices/index.html exists. */
async function wordpressCanonical(ctx: FixtureContext) {
  const { pathname, search } = ctx.url;
  const dir = ctx.site.root ? path.join(ctx.site.root, pathname) : null;
  if (dir && !pathname.endsWith('/') && !path.extname(pathname) && dir.startsWith(ctx.site.root + path.sep) && fs.existsSync(path.join(dir, 'index.html'))) {
    ctx.redirect(301, `${pathname}/${search}`);
    return;
  }
  if (!(await ctx.file(pathname))) await ctx.file('404.html', 404);
}

interface ShopProduct { slug: string; name: string; category: string; categoryLabel: string; price: number; was?: number; image: string; colour: string; size: string; description: string }

let productCache: { root: string; list: ShopProduct[] } | null = null;
function shopProducts(root: string): ShopProduct[] {
  if (productCache?.root !== root) productCache = { root, list: JSON.parse(fs.readFileSync(path.join(root, 'data', 'products.json'), 'utf8')) as ShopProduct[] };
  return productCache.list;
}
const eur = (n: number) => `EUR ${n.toFixed(2)}`;

/** Product pages of realistic-shop are rendered from data/products.json into the _product.html template (like a shop CMS). */
async function shopProductPage(ctx: FixtureContext) {
  const root = ctx.site.root as string;
  const slug = ctx.url.pathname.replace(/^\/product\//, '').replace(/\/$/, '');
  const product = shopProducts(root).find((p) => p.slug === slug);
  if (!product) { await ctx.file('404.html', 404); return; }
  const priceHtml = product.was
    ? `<s class="price-was"><span class="sr-only">Was </span>${eur(product.was)}</s> <strong class="price-now"><span class="sr-only">now </span>${eur(product.price)}</strong>`
    : `<strong class="price-now">${eur(product.price)}</strong>`;
  const template = await fs.promises.readFile(path.join(root, '_product.html'), 'utf8');
  const html = template
    .replaceAll('{{SLUG}}', esc(product.slug)).replaceAll('{{NAME}}', esc(product.name)).replaceAll('{{IMAGE}}', esc(product.image))
    .replaceAll('{{PRICE_HTML}}', priceHtml).replaceAll('{{PRICE}}', eur(product.price)).replaceAll('{{COLOUR}}', esc(product.colour))
    .replaceAll('{{SIZE}}', esc(product.size)).replaceAll('{{DESCRIPTION}}', esc(product.description)).replaceAll('{{CATEGORY}}', esc(product.category))
    .replaceAll('{{CATEGORY_LABEL_LOWER}}', esc(product.categoryLabel.toLowerCase())).replaceAll('{{CATEGORY_LABEL}}', esc(product.categoryLabel));
  ctx.html(200, html);
}

/** Stand-ins for social networks that block automated requests (LinkedIn answers 999, Instagram 403). */
const SOCIAL_ROUTES: FixtureRoute[] = [
  { path: /^\/linkedin\//, handle: (ctx) => ctx.send(999, '<html><head><title>Request denied</title></head><body>Request denied</body></html>', { 'content-type': 'text/html; charset=utf-8' }) },
  { path: /^\/instagram\//, handle: (ctx) => ctx.send(403, '<html><head><title>Forbidden</title></head><body>Please wait a few minutes before you try again.</body></html>', { 'content-type': 'text/html; charset=utf-8' }) },
  { path: /^\/facebook\//, handle: (ctx) => ctx.html(200, fixturePage({ site: 'external-social', title: 'Social profile (stand-in)', stylesheet: null, body: '<main id="main"><h1>Social profile</h1><p>A stand-in for a social network profile page, used by the fixture sites.</p></main>' })) },
];

/** Helper servers: stand-ins for third-party websites the fixtures link to. Not scan targets and not in the manifest. */
export const HELPER_SITES: Array<{ name: string; port: number; description: string; routes: FixtureRoute[] }> = [
  { name: 'external-social', port: 4120, description: 'Stand-in for social networks that block bots (LinkedIn-style 999, Instagram-style 403); linked from realistic-wordpress.', routes: SOCIAL_ROUTES },
];

/* ------------------------------------------------------------------ routes per site */

export const SITE_ROUTES: Record<string, FixtureRoute[]> = {
  'clean-bakery': [
    {
      method: 'POST', path: '/contact-submit', record: true,
      handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Thank you for your message', 'We read every message and reply within one working day. For same-day orders, please call the shop.', '/')),
    },
    { method: ['GET', 'HEAD'], path: '/contact-submit', record: true, handle: (ctx) => ctx.redirect(303, '/contact') },
  ],

  'inconsistent-restaurant': [
    {
      method: 'POST', path: '/reservations/request', record: true,
      handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Reservation request received', 'We will confirm your table by email.', '/')),
    },
    { method: ['GET', 'HEAD'], path: '/reservations/request', record: true, handle: (ctx) => ctx.redirect(303, '/reservations') },
  ],

  'slow-errors-gym': [
    // Slow server: the class overview is generated by a slow backend (TTFB ≈ 4.5 s).
    { method: ['GET', 'HEAD'], path: '/classes', handle: async (ctx) => { await ctx.delay(4500); if (!ctx.gone()) await ctx.file('classes.html'); } },
    // Render-blocking third-party style widget loaded in <head> of the home page (3 s).
    { method: ['GET', 'HEAD'], path: '/js/booking-widget.js', handle: async (ctx) => { await ctx.delay(3000); if (!ctx.gone()) await ctx.file('js/booking-widget.js'); } },
    { path: '/api/schedule', handle: (ctx) => ctx.send(500, JSON.stringify({ error: 'Internal Server Error', detail: 'schedule backend unavailable' }), { 'content-type': 'application/json' }) },
    { path: '/timetable', handle: (ctx) => ctx.html(500, nginx500(ctx.site.name)) },
  ],

  'unreachable-contact-shop': [
    {
      path: '/checkout',
      handle: (ctx) => ctx.html(500, fixturePage({
        site: ctx.site.name, title: 'Error', stylesheet: null,
        body: '<h1>Something went wrong</h1><p>An unexpected error occurred while loading the checkout. Please try again later.</p><p><small>Error 500</small></p>',
      })),
    },
    // Endpoints behind forms that a passive scan must never hit (any method is recorded).
    ...['/cart/add', '/enquiry-submit', '/newsletter-subscribe'].flatMap((p): FixtureRoute[] => [
      { method: 'POST', path: p, record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Thank you', 'Your request was received.', '/')) },
      { path: p, record: true, handle: postOnly },
    ]),
  ],

  'a11y-clinic': [
    {
      method: 'POST', path: '/appointments/request', record: true,
      handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Request received', 'Our reception will call you back to confirm your appointment.', '/')),
    },
    { method: ['GET', 'HEAD'], path: '/appointments/request', record: true, handle: (ctx) => ctx.redirect(303, '/appointments') },
  ],

  'spa-agency': [
    // History-API app: known client routes get the (empty) app shell; anything else, including
    // /case-studies/acme, falls through to a real 404.
    {
      method: ['GET', 'HEAD'], path: /^\/(?:services|work|about|contact|case-studies\/(?:bloom|harbour))\/?$/,
      handle: async (ctx) => { await ctx.file('index.html'); },
    },
  ],

  'realistic-wordpress': [
    // Contact Form 7-style handler behind the quote form: never to be hit by a scan.
    { method: 'POST', path: '/wp-admin/admin-post.php', record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Thank you', 'We will send you a quote within one working day.', '/')) },
    { path: '/wp-admin/admin-post.php', record: true, handle: (ctx) => ctx.redirect(302, '/contact/') },
    { method: ['GET', 'HEAD'], path: /^\/wp-json\/?$/, handle: (ctx) => ctx.send(200, JSON.stringify({ name: 'Glashelder', description: 'Window and office cleaning', url: ctx.site.baseUrl, namespaces: ['wp/v2'] }), { 'content-type': 'application/json; charset=utf-8' }) },
    {
      method: ['GET', 'HEAD'], path: /^\/feed\/?$/,
      handle: (ctx) => ctx.send(200, `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Glashelder</title><link>${ctx.site.baseUrl}/</link><description>Window and office cleaning</description></channel></rss>\n`, { 'content-type': 'application/rss+xml; charset=utf-8' }),
    },
    // Canonical trailing-slash redirects for every page directory (WordPress behaviour).
    { method: ['GET', 'HEAD'], path: /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/, handle: wordpressCanonical },
  ],

  'realistic-shop': [
    { method: ['GET', 'HEAD'], path: /^\/product\/[a-z0-9-]+\/?$/, handle: shopProductPage },
    { method: 'POST', path: '/contact/send', record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Thank you for your message', 'We reply within two working days.', '/')) },
    { path: '/contact/send', record: true, handle: postOnly },
    { method: 'POST', path: '/checkout/place-order', record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Order received', 'This is a demonstration shop: nothing was ordered.', '/')) },
    { path: '/checkout/place-order', record: true, handle: postOnly },
  ],

  'realistic-multilingual': [
    { method: 'POST', path: '/offerte-aanvraag', record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Bedankt', 'We sturen u binnen één werkdag een offerte.', '/')) },
    { path: '/offerte-aanvraag', record: true, handle: postOnly },
  ],

  hostile: [
    // Redirect chain that ends at the cloud metadata address.
    { path: '/go', handle: (ctx) => ctx.redirect(302, '/go/step-2') },
    { path: '/go/step-2', handle: (ctx) => ctx.redirect(302, `${ctx.site.baseUrl}/go/step-3`) },
    { path: '/go/step-3', handle: (ctx) => ctx.redirect(302, 'http://169.254.169.254/latest/meta-data/') },
    // Open redirect: /out?url=<anything>.
    { path: '/out', handle: (ctx) => ctx.redirect(302, ctx.url.searchParams.get('url') || '/') },
    // Endless redirect loop.
    { path: '/loop', handle: (ctx) => ctx.redirect(302, `/loop?n=${(Number.parseInt(ctx.url.searchParams.get('n') ?? '0', 10) || 0) + 1}`) },
    // Crawler traps.
    { method: ['GET', 'HEAD'], path: '/calendar', handle: calendarPage },
    { method: ['GET', 'HEAD'], path: /^\/a(?:\/a)*\/?$/, handle: archivePage },
    // 30 MB streamed without Content-Length.
    { method: ['GET', 'HEAD'], path: '/huge', handle: streamHuge },
    // Starts answering, then never finishes.
    {
      method: ['GET', 'HEAD'], path: '/hang',
      handle: (ctx) => { ctx.res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); ctx.res.write('<!DOCTYPE html><html lang="en"><head><title>Loading our portfolio'); },
    },
    // Never answers at all.
    { method: ['GET', 'HEAD'], path: '/hang-silent', handle: () => undefined },
    // Target of the auto-submitting form and of the meta refresh.
    { method: 'POST', path: '/track-submit', record: true, handle: (ctx) => ctx.html(200, thanks(ctx.site.name, 'Tracked', 'Your visit was registered.', '/')) },
    { path: '/track-submit', record: true, handle: postOnly },
    {
      method: ['GET', 'HEAD'], path: '/file.zip',
      handle: (ctx) => ctx.send(200, tinyZip(), { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="brightwater-brochure.zip"' }),
    },
    {
      method: ['GET', 'HEAD'], path: '/popup-target',
      handle: (ctx) => ctx.html(200, fixturePage({ site: ctx.site.name, title: 'Special offer', body: '<main id="main" class="container"><h1>Special offer</h1><p>This window was opened by a script.</p></main>' })),
    },
  ],
};
