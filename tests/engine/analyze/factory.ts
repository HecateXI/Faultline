/**
 * Snapshot factory for analyzer tests: valid SiteSnapshot / PageSnapshot / ViewSnapshot objects with
 * overrides. `cleanSite()` is a small, healthy bakery site that must produce zero findings
 * (the false-positive control); tests derive failure modes from it by changing one thing at a time.
 */
import type {
  A11yViolation, ExtractedFacts, FactMention, FormRef, ImageRef, InteractiveRef, LinkCheck, LinkRef, OpeningHoursMention, PageSnapshot,
  PageType, PriceMention, SiteSnapshot, ViewSnapshot, Viewport,
} from '@/engine/types';
import { ENGINE_VERSION, VIEWPORTS } from '@/engine/types';

export const ORIGIN = 'https://clean-bakery.test';
export const url = (path: string) => (/^https?:/.test(path) ? path : `${ORIGIN}${path}`);
const slug = (path: string) => path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';

export function facts(o: Partial<ExtractedFacts> = {}): ExtractedFacts {
  return { phones: [], emails: [], addresses: [], openingHours: [], prices: [], copyrightYears: [], socialLinks: [], businessNames: [], ...o };
}
export const mention = (raw: string, normalized: string, o: Partial<FactMention> = {}): FactMention => ({ raw, normalized, context: raw, source: 'text', ...o });
export const hours = (normalized: Record<string, string> | null, o: Partial<OpeningHoursMention> = {}): OpeningHoursMention =>
  ({ raw: normalized ? Object.entries(normalized).map(([d, v]) => `${d} ${v}`).join(' | ') : 'see below', normalized, context: 'Opening hours', source: 'text', ...o });
export const price = (label: string, amount: number, o: Partial<PriceMention> = {}): PriceMention =>
  ({ raw: `€${amount}`, amount, currency: 'EUR', label, context: `${label} €${amount}`, ...o });

export function view(viewport: Viewport, o: Partial<ViewSnapshot> = {}, path = '/'): ViewSnapshot {
  const vp = VIEWPORTS[viewport];
  return {
    viewport, width: vp.width, height: vp.height,
    screenshot: { id: `shot-${viewport}-${slug(path)}`, width: vp.width, height: 2000 },
    timings: { ttfbMs: 120, domContentLoadedMs: 600, loadMs: 1500, lcpMs: 1200, cls: 0.01, transferBytes: 900_000, requestCount: 25 },
    consoleErrors: [], pageErrors: [], failedRequests: [],
    horizontalOverflowPx: 0, overflowCulprits: [], interactive: [], visibleErrorTexts: [],
    a11y: [], smallTextRatio: 0.05, hasViewportMeta: true,
    ...o,
  };
}

export function link(href: string, o: Partial<LinkRef> = {}): LinkRef {
  const kind: LinkRef['kind'] = /^mailto:/i.test(href) ? 'mailto' : /^tel:/i.test(href) ? 'tel' : href.startsWith('#') ? 'anchor' : /^javascript:/i.test(href) ? 'javascript' : href === '' ? 'empty' : 'http';
  const abs = kind === 'http' ? url(href) : href;
  return {
    rawHref: href, href: abs, kind, text: o.text ?? href, internal: kind === 'http' ? abs.startsWith(ORIGIN) : false, inNav: false,
    selector: `a[href="${href}"]`, nofollow: false, ...(kind === 'anchor' ? { anchorTargetExists: true } : {}), ...o,
  };
}

export function control(o: Partial<InteractiveRef> & { text: string }): InteractiveRef {
  return {
    selector: `a.${slug(o.text)}`, tag: 'a', role: null, href: null, rect: { x: 100, y: 300, width: 160, height: 48 },
    visible: true, disabled: false, purpose: 'other', isPrimaryCta: false, smallTapTarget: false, obstruction: null, offscreenX: false,
    deadControlHint: false, ...o,
  };
}

export const image = (src: string, o: Partial<ImageRef> = {}): ImageRef =>
  ({ src: url(src), alt: 'A photo', selector: `img[src="${src}"]`, loaded: true, visible: true, width: 600, height: 400, ...o });

export const form = (o: Partial<FormRef> = {}): FormRef => ({
  selector: 'form#contact', action: null, method: 'post', purpose: 'contact',
  fields: [{ name: 'name', type: 'text', label: 'Name', required: true }, { name: 'email', type: 'email', label: 'Email', required: true }, { name: 'message', type: 'textarea', label: 'Message', required: true }],
  hasSubmitControl: true, submitText: 'Send', ...o,
});

export const linkCheck = (target: string, o: Partial<LinkCheck> = {}): LinkCheck => ({
  url: url(target), kind: 'page', internal: url(target).startsWith(ORIGIN), status: 200, ok: true, error: null, finalUrl: url(target), method: 'HEAD', inconclusive: false, sources: [], ...o,
});

export const violation = (id: string, o: Partial<A11yViolation> = {}): A11yViolation => ({
  id, impact: 'serious', help: `Rule ${id}`, helpUrl: `https://dequeuniversity.com/rules/axe/4.10/${id}`, nodeCount: 3, sampleSelector: 'main > p', sampleHtml: '<p>sample</p>', ...o,
});

export interface PageOpts extends Partial<Omit<PageSnapshot, 'views'>> {
  /** Views to merge over the defaults; set a viewport to null to drop it. */
  views?: Partial<Record<Viewport, Partial<ViewSnapshot> | null>>;
}
export function page(path: string, o: PageOpts = {}): PageSnapshot {
  const u = url(path);
  const pageType: PageType = path === '/' ? 'home' : /contact/.test(path) ? 'contact' : /book/.test(path) ? 'booking' : /menu|price/.test(path) ? 'pricing' : /about/.test(path) ? 'about' : 'other';
  const { views: viewOverrides, ...rest } = o;
  const views: PageSnapshot['views'] = {};
  for (const vp of ['desktop', 'mobile'] as const) {
    const ov = viewOverrides?.[vp];
    if (ov === null) continue;
    views[vp] = view(vp, ov ?? {}, path);
  }
  return {
    url: u, finalUrl: u, depth: path === '/' ? 0 : 1, discoveredFrom: path === '/' ? null : url('/'), status: 200, navError: null, redirectChain: [],
    contentType: 'text/html', title: `Clean Bakery – ${path === '/' ? 'Home' : slug(path)}`, lang: 'en', metaDescription: 'Fresh bread every day',
    pageType, text: 'Fresh bread and cakes baked every morning in our shop. '.repeat(10), links: [], images: [], forms: [], jsonLd: [], facts: facts(),
    views, ...rest,
  };
}

export function site(pages: PageSnapshot[], o: Partial<SiteSnapshot> = {}): SiteSnapshot {
  return {
    target: { url: url('/'), kind: 'public' }, origin: ORIGIN, startedAt: '2026-12-09T10:00:00.000Z', finishedAt: '2026-12-09T10:01:30.000Z',
    engineVersion: ENGINE_VERSION, robots: { fetched: true, startAllowed: true, disallowedSkipped: 0, crawlDelayMs: null }, blocked: null,
    pages, linkChecks: [], documents: [], skipped: [], limitsHit: [], ...o,
  };
}

/* ------------------------------------------------------------------ the clean bakery */

const NAV = [
  link('/', { text: 'Home', inNav: true, selector: 'header nav a.home' }),
  link('/menu', { text: 'Menu', inNav: true, selector: 'header nav a.menu' }),
  link('/about', { text: 'About us', inNav: true, selector: 'header nav a.about' }),
  link('/contact', { text: 'Contact', inNav: true, selector: 'header nav a.contact' }),
  link('tel:+3291234567', { text: '09 123 45 67', inNav: true, selector: 'footer a.tel' }),
  link('mailto:hello@clean-bakery.test', { text: 'hello@clean-bakery.test', inNav: true, selector: 'footer a.mail' }),
  link('https://www.instagram.com/cleanbakery', { text: 'Instagram', inNav: true, internal: false, selector: 'footer a.instagram' }),
];
const FOOTER_FACTS = (): Partial<ExtractedFacts> => ({
  phones: [mention('09 123 45 67', '+3291234567', { source: 'link', selector: 'footer a.tel', context: '09 123 45 67' })],
  emails: [mention('hello@clean-bakery.test', 'hello@clean-bakery.test', { source: 'link', selector: 'footer a.mail', context: 'hello@clean-bakery.test' })],
  openingHours: [hours({ tue: '07:00-18:00', wed: '07:00-18:00', thu: '07:00-18:00', fri: '07:00-18:00', sat: '07:00-16:00', mon: 'closed', sun: 'closed' }, { context: 'Opening hours' })],
  addresses: [mention('Kerkstraat 12, 9000 Gent', 'kerkstraat 12 9000 gent', { context: 'Visit us: Kerkstraat 12, 9000 Gent' })],
  copyrightYears: [2026],
});
const CTA = (path: string) => control({ text: 'Order a cake', selector: 'a.cta-order', href: url('/contact'), purpose: 'contact', isPrimaryCta: true, rect: { x: 500, y: 400, width: 200, height: 56 }, elementScreenshot: { id: `el-order-${slug(path)}`, width: 200, height: 56 } });
const NAV_CONTROLS = () => NAV.filter((l) => l.kind === 'http' && l.internal).map((l) => control({ text: l.text, selector: l.selector, href: l.href, purpose: l.text === 'Contact' ? 'contact' : 'menu', rect: { x: 10, y: 10, width: 80, height: 40 } }));

function bakeryPage(path: string, extra: PageOpts = {}): PageSnapshot {
  const controls = [...NAV_CONTROLS(), CTA(path)];
  const base = facts(FOOTER_FACTS());
  return page(path, {
    links: [...NAV, link('/contact', { text: 'Order a cake', selector: 'a.cta-order' })],
    images: [image(`/img/${slug(path)}-hero.jpg`, { alt: 'Our bakery' })],
    facts: base,
    views: { desktop: { interactive: controls }, mobile: { interactive: controls.map((c) => ({ ...c, rect: { ...c.rect, x: 20, width: Math.min(c.rect.width, 350) } })) } },
    ...extra,
  });
}

export function cleanSite(): SiteSnapshot {
  const jsonLd = [{ '@context': 'https://schema.org', '@type': 'Bakery', name: 'Clean Bakery', telephone: '+32 9 123 45 67', email: 'hello@clean-bakery.test' }];
  const home = bakeryPage('/', { jsonLd, facts: facts({ ...FOOTER_FACTS(), openingHours: [...FOOTER_FACTS().openingHours!, hours({ tue: '07:00-18:00', sat: '07:00-16:00' }, { source: 'jsonld', context: 'Structured data (Bakery)' })] }) });
  const menu = bakeryPage('/menu', { facts: facts({ ...FOOTER_FACTS(), prices: [price('Sourdough loaf', 4.5), price('Croissant', 1.8), price('Birthday cake', 32)] }) });
  const about = bakeryPage('/about');
  const contact = bakeryPage('/contact', { forms: [form({ action: url('/contact/send') })] });
  return site([home, menu, about, contact], {
    linkChecks: [
      linkCheck('/contact/send', { status: 405, ok: false, inconclusive: true }),
      linkCheck('https://www.instagram.com/cleanbakery', { kind: 'external', internal: false, status: 200, ok: true }),
    ],
  });
}

/** Deep clone so a test can mutate a fresh copy. */
export const clone = <T>(x: T): T => structuredClone(x);
export const pageAt = (s: SiteSnapshot, path: string) => s.pages.find((p) => p.url === url(path))!;
