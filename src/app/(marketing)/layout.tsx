import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/marketing/site-footer';
import { SiteHeader } from '@/components/marketing/site-header';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <SiteHeader />
      <main id="main" className="relative flex-1">
        {/* Frame lines at the edges of the 1200px grid */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 left-1/2 hidden w-full max-w-[1200px] -translate-x-1/2 border-x border-line min-[1264px]:block" />
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
