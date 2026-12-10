import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { ThemeToggle } from '@/components/theme';
import { BRAND } from '@/lib/brand';
import '@/components/app/app.css';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Sign-in pages (Liquid Aurora). The shared aurora stage (root layout) is the brand visual: the form sits on a
 * frosted pane on the left, and the right side stays open to the light, with the promise on a small floating
 * glass card. No visual of our own to load: the pages are plain server-rendered forms and work without
 * JavaScript; without WebGL the stage shows its static poster.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-shell grid min-h-dvh lg:grid-cols-[minmax(0,min(46vw,600px))_minmax(0,1fr)]">
      <div className="auth-pane flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" className="group -mx-1.5 inline-flex min-h-11 items-center rounded-sm px-1.5" aria-label={`${BRAND.name}, home`}>
            <Logo size={22} />
          </Link>
          <ThemeToggle />
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 items-start justify-center px-4 pt-4 pb-12 outline-none sm:px-8 lg:items-center lg:px-12 lg:pt-0">
          <div className="auth-card w-full max-w-[420px]">{children}</div>
        </main>
        <footer className="flex flex-wrap gap-x-5 gap-y-1 px-5 pb-6 text-xs text-ink-3 sm:px-8 lg:px-12">
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Privacy</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Terms</Link>
          <Link href="/security" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Security</Link>
          <Link href="/contact" className="inline-flex min-h-11 items-center hover:text-ink lg:min-h-0">Contact</Link>
        </footer>
      </div>

      <aside className="relative hidden min-h-dvh flex-col justify-end p-10 lg:flex xl:p-14" aria-label={`About ${BRAND.name}`}>
        <div className="auth-promise max-w-[34rem] rounded-2xl p-7 xl:p-8">
          <p className="display-s max-w-[18ch] text-ink">{BRAND.tagline}</p>
          <ul className="mt-6 grid gap-x-6 gap-y-3 text-sm text-ink-2 xl:grid-cols-3">
            <li className="border-t border-line-strong/60 pt-2.5">Visits your website the way a customer would, on a phone and on a desktop.</li>
            <li className="border-t border-line-strong/60 pt-2.5">Keeps the evidence for every problem: screenshots, addresses, quoted text.</li>
            <li className="border-t border-line-strong/60 pt-2.5">Read-only. It never submits forms, logs in or buys anything.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
