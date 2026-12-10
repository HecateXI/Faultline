import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { ThemeToggle } from '@/components/theme';
import { requireSession } from '@/server/auth';
import { signOutAction } from '../(auth)/actions';
import { BRAND } from '@/lib/brand';
import '@/components/app/app.css';

export const metadata: Metadata = { title: 'Set up', robots: { index: false, follow: false } };

export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const s = await requireSession();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-5 sm:px-8">
          <Link href={s.org ? '/app' : '/'} className="group -mx-1.5 inline-flex min-h-11 items-center rounded-sm px-1.5" aria-label={`${BRAND.name}, home`}><Logo size={22} /></Link>
          <div className="flex min-w-0 items-center gap-1">
            <Link href="/onboarding/account" className="hidden min-h-11 items-center truncate rounded-md px-2 text-sm text-ink-3 hover:text-ink sm:inline-flex md:min-h-9" title="Your account">{s.user.email}</Link>
            <form action={signOutAction}>
              <button type="submit" className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-[560] text-ink-2 hover:bg-surface-2 hover:text-ink md:min-h-9">Sign out</button>
            </form>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">{children}</main>
    </div>
  );
}
