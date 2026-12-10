import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { StrataVisual } from '@/components/app/auth/strata';
import { ThemeToggle } from '@/components/theme';
import { BRAND } from '@/lib/brand';
import '@/components/app/app.css';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Sign-in pages: the form on paper, and the brand visual (strata cut by a fault) beside it. The visual is a
 * static SVG with one CSS beam; the pages work fully without JavaScript.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="relative h-24 overflow-hidden border-b border-line bg-surface-2 lg:hidden" aria-hidden="true">
          <StrataVisual beam={false} />
        </div>
        <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" className="group -mx-1.5 inline-flex min-h-11 items-center rounded-sm px-1.5" aria-label={`${BRAND.name}, home`}>
            <Logo size={22} />
          </Link>
          <ThemeToggle />
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 items-start justify-center px-5 pt-6 pb-16 outline-none sm:px-8 lg:items-center lg:px-12 lg:pt-0">
          <div className="w-full max-w-[400px]">{children}</div>
        </main>
        <footer className="flex flex-wrap gap-x-5 gap-y-1 px-5 pb-6 text-xs text-ink-3 sm:px-8 lg:px-12">
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Privacy</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Terms</Link>
          <Link href="/security" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Security</Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Contact</Link>
        </footer>
      </div>

      <aside className="relative hidden min-h-dvh flex-col overflow-hidden border-l border-line bg-surface-2 lg:flex" aria-label={`About ${BRAND.name}`}>
        <div className="relative min-h-0 flex-1"><StrataVisual /></div>
        <div className="relative border-t border-line-strong bg-surface-2 px-12 pt-9 pb-12">
          <p className="display-s max-w-[18ch] text-ink">{BRAND.tagline}</p>
          <ul className="mt-6 grid max-w-xl gap-x-8 gap-y-2.5 text-sm text-ink-2 xl:grid-cols-3">
            <li className="border-t border-line-strong pt-2.5">Visits your website the way a customer would, on a phone and on a desktop.</li>
            <li className="border-t border-line-strong pt-2.5">Keeps the evidence for every problem: screenshots, addresses, quoted text.</li>
            <li className="border-t border-line-strong pt-2.5">Read-only. It never submits forms, logs in or buys anything.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
