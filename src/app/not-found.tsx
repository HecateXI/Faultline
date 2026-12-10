import type { Metadata } from 'next';
import { FaultSurface, faultZone } from '@/components/marketing/fault/fault-surface';
import { RequestedPath } from '@/components/marketing/fault/requested-path';
import { Roads } from '@/components/marketing/fault/roads';
import { Frame } from '@/components/marketing/layout';
import { SiteFooter } from '@/components/marketing/site-footer';
import { SiteHeader } from '@/components/marketing/site-header';
import { cn } from '@/lib/cn';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: true },
};

/* Rendered inside the root layout only (no route-group chrome), so it brings its own header, main and footer. */
export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">
        <Frame className={cn(faultZone, 'grid grid-cols-1 gap-x-gutter gap-y-10 pt-10 pb-section md:pt-16 lg:grid-cols-12 lg:items-start')}>
          <div className="min-w-0 lg:col-span-5 lg:pt-6">
            <p className="text-sm font-[560] text-ink-2">Error 404</p>
            <h1 className="display-l mt-3">This page has a fault.</h1>
            <p className="lede mt-5 max-w-[34rem] text-ink-2">
              There is nothing at this address. The page may have moved, or the link that brought you here is broken: exactly the kind of fault we look for on other people’s sites.
            </p>
            <div className="mt-5 min-h-5"><RequestedPath /></div>
          </div>
          <div className="min-w-0 lg:col-span-7 lg:row-span-2">
            <FaultSurface face="404" caption="HTTP 404 · Not Found" />
          </div>
          <Roads className="min-w-0 lg:col-span-5" />
        </Frame>
      </main>
      <SiteFooter />
    </div>
  );
}
