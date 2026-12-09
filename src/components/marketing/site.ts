import type { Metadata } from 'next';
import { PLANS, type PlanId } from '@/lib/plans';

export const SITE = {
  name: 'Faultline',
  tagline: 'Find the problems before your customers do.',
  description:
    'Faultline visits your website the way a customer would, on a phone and on a desktop, records evidence of what is broken or contradictory, and tells you what to fix first.',
  botName: 'FaultlineBot',
} as const;

export function siteUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}

/** User-agent suffix the scanner appends to its browser user-agent (configured per deployment). */
export function botUserAgentSuffix(): string {
  return process.env.SCANNER_USER_AGENT_SUFFIX ?? `FaultlineBot/0.1 (+${siteUrl()}/bot)`;
}

export const NAV_PRIMARY = [
  { href: '/product', label: 'Product' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/agencies', label: 'Agencies' },
  { href: '/faq', label: 'FAQ' },
] as const;

export const SIGN_IN_HREF = '/login';
export const SIGN_UP_HREF = '/signup';

export const FOOTER_GROUPS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  { title: 'Product', links: [
    { href: '/product', label: 'How the report works' },
    { href: '/pricing', label: 'Pricing' },
    { href: '/agencies', label: 'For agencies' },
    { href: '/use-cases', label: 'Use cases' },
    { href: '/faq', label: 'FAQ' },
  ] },
  { title: 'Scanner', links: [
    { href: '/bot', label: 'FaultlineBot' },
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

/** Per-page metadata with canonical, Open Graph and Twitter cards. */
export function pageMeta({ title, description, path, absoluteTitle }: { title: string; description: string; path: string; absoluteTitle?: boolean }): Metadata {
  const full = absoluteTitle ? title : `${title} · ${SITE.name}`;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', siteName: SITE.name, title: full, description, url: path, locale: 'en', images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: `${SITE.name} — ${SITE.tagline}` }] },
    twitter: { card: 'summary_large_image', title: full, description, images: ['/opengraph-image'] },
  };
}

export const PLAN_ORDER: PlanId[] = ['free', 'starter', 'professional', 'agency'];

export const PLAN_BLURB: Record<PlanId, string> = {
  free: 'See what a customer sees. One site, scanned by hand when you want.',
  starter: 'One business website, checked every week without you remembering to.',
  professional: 'Several sites or a busy one, checked daily, with deeper scans.',
  agency: 'Client sites in one workspace, with reports under your own name.',
};

export function scheduleLabel(id: PlanId): string {
  const s = PLANS[id].schedules;
  if (s.includes('daily')) return 'Daily or weekly';
  if (s.includes('weekly')) return 'Weekly';
  return 'Manual only';
}

export function historyLabel(days: number): string {
  if (days >= 730) return `${Math.round(days / 365)} years`;
  if (days >= 365) return '12 months';
  if (days >= 60) return `${Math.round(days / 30)} months`;
  return `${days} days`;
}

/** Things we talk about but have not shipped. Always presented as planned, never as included. */
export const ROADMAP: Array<{ title: string; body: string }> = [
  { title: 'Authorised customer-journey tests', body: 'With your written permission and proof that you own the site, Faultline would go further than looking: sending a clearly marked test enquiry or walking a booking flow to its last step. Today every scan is passive.' },
  { title: 'Document and brochure checks', body: 'Comparing what your menu, price list or brochure PDF says with what your pages say. Today Faultline compares pages with each other only.' },
  { title: 'Email alerts', body: 'A message when a scheduled scan finds something new. Today new issues appear in your dashboard after each scan.' },
  { title: 'Integrations', body: 'Sending issues to the tools your team already works in. None exist today.' },
  { title: 'Online checkout', body: 'Paying for a plan by card on this site. Today paid plans are activated by hand during early access.' },
];
