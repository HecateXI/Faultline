import type { MetadataRoute } from 'next';
import { siteUrl } from '@/components/marketing/site';

/* Public marketing pages are crawlable. The app, staff tools, private report links, the API and internal
   design surfaces are not (report links are also noindex on the page itself). The extra allow keeps
   /apple-icon.png crawlable: "/app" is a prefix rule and the longer allow wins. */
export default function robots(): MetadataRoute.Robots {
  const url = siteUrl();
  return {
    rules: [{ userAgent: '*', allow: ['/', '/apple-icon.png'], disallow: ['/app', '/admin', '/r', '/api', '/lab', '/styleguide'] }],
    sitemap: `${url}/sitemap.xml`,
    host: url,
  };
}
