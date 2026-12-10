import type { Metadata } from 'next';
import { BRAND } from '@/lib/brand';
import { PLANNED_FEATURES, PLANS, PLAN_ORDER, type PlanId } from '@/lib/plans';

/** Everything the marketing site says about itself. The brand name is a codename: render it from BRAND only. */
export const SITE = {
  name: BRAND.name,
  tagline: BRAND.tagline,
  botName: BRAND.botName,
  description: `${BRAND.name} visits your website the way a customer would, on a phone and on a desktop, records evidence of what is broken or contradictory, and tells you what to fix first.`,
} as const;

export function siteUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}

/** Token the scanner adds to its User-Agent (same source as src/engine/collect/browser.ts). */
export function botUserAgentToken(): string {
  return process.env.SCANNER_USER_AGENT_SUFFIX?.trim() || `${BRAND.botName}/0.1 (+${siteUrl()}/bot)`;
}

export interface NavLink { href: string; label: string }

/** Header navigation (desktop). The mobile sheet adds NAV_SECONDARY. */
export const NAV_PRIMARY: readonly NavLink[] = [
  { href: '/product', label: 'Product' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/agencies', label: 'Agencies' },
  { href: '/use-cases', label: 'Use cases' },
  { href: '/faq', label: 'FAQ' },
];
export const NAV_SECONDARY: readonly NavLink[] = [
  { href: '/bot', label: `About ${BRAND.botName}` },
  { href: '/security', label: 'Security' },
  { href: '/contact', label: 'Contact' },
];

export const SIGN_IN_HREF = '/login';
export const SIGN_UP_HREF = '/signup';
export const SCAN_HREF = '/#scan';

export const FOOTER_GROUPS: Array<{ title: string; links: NavLink[] }> = [
  { title: 'Product', links: [
    { href: '/product', label: 'How the report works' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/agencies', label: 'For agencies' },
    { href: '/use-cases', label: 'Use cases' },
    { href: '/faq', label: 'Questions' },
  ] },
  { title: 'The scanner', links: [
    { href: '/bot', label: BRAND.botName },
    { href: '/bot#opt-out', label: 'Opt out of scans' },
    { href: '/security', label: 'Security' },
  ] },
  { title: 'Company', links: [
    { href: '/contact', label: 'Contact' },
    { href: '/contact?kind=demo', label: 'Book a demo' },
    { href: '/privacy', label: 'Privacy (draft)' },
    { href: '/terms', label: 'Terms (draft)' },
  ] },
  { title: 'Account', links: [
    { href: SIGN_IN_HREF, label: 'Sign in' },
    { href: SIGN_UP_HREF, label: 'Create an account' },
  ] },
];

export const titleTemplate = `%s · ${BRAND.name}`;

/** Per-page metadata with canonical, Open Graph and Twitter cards. */
export function pageMeta({ title, description, path, absoluteTitle }: { title: string; description: string; path: string; absoluteTitle?: boolean }): Metadata {
  const full = absoluteTitle ? title : `${title} · ${BRAND.name}`;
  const image = { url: '/opengraph-image', width: 1200, height: 630, alt: `${BRAND.name}: ${BRAND.tagline}` };
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: BRAND.name, title: full, description, url: path, locale: 'en', images: [image] },
    twitter: { card: 'summary_large_image', title: full, description, images: [image.url] },
  };
}

/* ------------------------------------------------------------------ plans (display helpers over PLANS) */

/** Plans in display order, straight from src/lib/plans.ts. */
export const PLAN_IDS: readonly PlanId[] = PLAN_ORDER;
export const PAID_PLAN_IDS: readonly PlanId[] = PLAN_ORDER.filter((id) => PLANS[id].priceEur > 0);

export const PLAN_BLURB: Record<PlanId, string> = {
  free: 'See what a customer sees. One site, re-scanned by hand when you want.',
  starter: 'One business website, re-scanned every week without anyone remembering to.',
  professional: 'A busy site or a few of them, scanned daily and more deeply.',
  studio: 'For a freelancer looking after up to ten client sites.',
  agency: 'Client sites in one workspace, with reports under your own name.',
};

export function scheduleLabel(id: PlanId): string {
  const s = PLANS[id].schedules;
  if (s.includes('daily')) return 'Daily or weekly';
  if (s.includes('weekly')) return 'Weekly';
  return 'By hand only';
}

export function historyLabel(days: number): string {
  if (days >= 730) return `${Math.round(days / 365)} years`;
  if (days > 365) return `${Math.round(days / 30.4)} months`;
  if (days === 365) return '12 months';
  if (days >= 60) return `${Math.round(days / 30)} months`;
  return `${days} days`;
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const earlyAccessHref = (id: PlanId) => `/contact?kind=demo&plan=${id}`;

export const euro = (n: number) => `€${n}`;

/**
 * Planned features from src/lib/plans.ts, with the plans each one is meant for (plan names mentioned in the
 * text; none mentioned = every paid plan). Online checkout is handled separately: it is not a plan feature.
 */
export const PLANNED_ROWS: Array<{ label: string; plans: PlanId[] }> = PLANNED_FEATURES
  .filter((f) => !/^online checkout/i.test(f))
  .map((f) => {
    const named = PLAN_ORDER.filter((id) => new RegExp(`\\b${PLANS[id].name}\\b`).test(f));
    const label = f.replace(/\s+on\s+[A-Z]\w+(?:\s+and\s+[A-Z]\w+)?\s*$/, '').replace(/\s*\((?:[A-Z]\w+(?:,\s*)?)+\)\s*$/, '');
    return { label, plans: named.length ? named : [...PAID_PLAN_IDS] };
  });

/** Things we talk about but have not shipped. Always presented as planned, never as included. */
export const ROADMAP: Array<{ title: string; body: string }> = [
  { title: 'Authorised customer-journey tests', body: `With your written permission and proof that the site is yours, ${BRAND.name} would go one step further than looking: sending a clearly marked test enquiry and confirming that it arrives. Today every scan is passive and nothing is ever submitted.` },
  { title: 'Email alerts', body: 'A message when a scheduled scan finds something new, sent only after the problem has been seen a second time. Today new issues appear in your dashboard after each scan.' },
  { title: 'Daily key-page check', body: 'A short daily look at your home, contact and booking or checkout pages on the Starter and Studio plans, between the weekly full scans.' },
  { title: 'Documents and approved facts', body: 'Comparing your pages with facts you have confirmed and with your own price lists or brochures. Today pages are compared with each other only.' },
  { title: 'Online checkout', body: 'Paying for a plan by card on this site. Today paid plans are activated by hand during early access.' },
];
