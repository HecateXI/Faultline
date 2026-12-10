import type { MetadataRoute } from 'next';
import { siteUrl } from '@/components/marketing/site';
import { USE_CASES } from '@/components/marketing/use-cases-data';

/* Every public marketing page. No lastModified: we do not track per-page edit dates, and a made-up date helps no one. */
const PAGES: Array<{ path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }> = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/product', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/agencies', priority: 0.8, changeFrequency: 'monthly' },
  { path: '/use-cases', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/faq', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/bot', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/security', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/contact', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/privacy', priority: 0.2, changeFrequency: 'yearly' },
  { path: '/terms', priority: 0.2, changeFrequency: 'yearly' },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const url = siteUrl();
  return [
    ...PAGES.map((p) => ({ url: `${url}${p.path === '/' ? '' : p.path}`, priority: p.priority, changeFrequency: p.changeFrequency })),
    ...USE_CASES.map((u) => ({ url: `${url}/use-cases/${u.slug}`, priority: 0.6, changeFrequency: 'monthly' as const })),
  ];
}
