import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/marketing/site-footer';
import { SiteHeader } from '@/components/marketing/site-header';
import { SITE, titleTemplate } from '@/components/marketing/site';

export const metadata: Metadata = {
  title: { default: `${SITE.name}: ${SITE.tagline}`, template: titleTemplate },
  description: SITE.description,
  applicationName: SITE.name,
};

/** Marketing chrome: header, the one <main id="main"> the root skip link points at, footer. */
export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
