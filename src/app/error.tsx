'use client';

import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { ErrorView } from '@/components/marketing/fault/error-view';
import { Frame } from '@/components/marketing/layout';
import { BRAND } from '@/lib/brand';

/*
 * Root error boundary. It replaces everything below the root layout, including route-group layouts whose
 * own code may be what failed, so it renders a minimal frame of its own instead of the full site header.
 * Next 16 passes `retry` (re-fetch and re-render); `reset` is the fallback for older call sites.
 */
export default function RootError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <header className="border-b border-line">
        <Frame className="flex h-16 items-center">
          <Link href="/" aria-label={`${BRAND.name}, home`} className="-mx-1.5 inline-flex min-h-11 items-center rounded-sm px-1.5">
            <Logo size={22} />
          </Link>
        </Frame>
      </header>
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">
        <ErrorView error={error} retry={retry ?? reset ?? (() => window.location.reload())} />
      </main>
    </div>
  );
}
