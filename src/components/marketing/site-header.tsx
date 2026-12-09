'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { Menu, X } from 'lucide-react';
import { ThemeToggle } from '@/components/theme';
import { buttonClass } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { NAV_PRIMARY, SCAN_HREF, SIGN_IN_HREF } from './site';
import { Wordmark } from './wordmark';

const MOBILE_EXTRA = [
  { href: '/use-cases', label: 'Use cases' },
  { href: '/bot', label: 'About the scanner' },
  { href: '/contact', label: 'Contact' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Close when the route changes (adjusting state during render, not in an effect).
  if (open && openedAt !== pathname) { setOpen(false); setOpenedAt(pathname); }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); }
    };
    const mq = window.matchMedia('(min-width: 1024px)');
    const onMq = () => { if (mq.matches) setOpen(false); };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', onMq);
    panelRef.current?.querySelector<HTMLElement>('a')?.focus();
    return () => { document.removeEventListener('keydown', onKey); mq.removeEventListener('change', onMq); };
  }, [open]);

  // Tabbing out of the header closes the menu, so focus never ends up behind an open panel.
  const onBlur = (e: FocusEvent<HTMLElement>) => {
    if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
  };

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const toggle = () => { setOpenedAt(pathname); setOpen((v) => !v); };

  return (
    <header onBlur={onBlur} className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-inverse focus:px-3 focus:py-1.5 focus:text-sm focus:text-inverse-ink">Skip to content</a>
      <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center gap-8 px-4 sm:px-6">
        <Link href="/" aria-label={`${BRAND.name} home`} className="-ml-1 rounded-sm px-1 py-1"><Wordmark /></Link>
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-0.5">
            {NAV_PRIMARY.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={isActive(l.href) ? 'page' : undefined} className={cn('rounded-md px-2.5 py-1.5 text-sm transition-colors duration-150 hover:bg-surface-2 hover:text-ink', isActive(l.href) ? 'text-ink' : 'text-ink-2')}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <Link href={SIGN_IN_HREF} className="hidden rounded-md px-2.5 py-1.5 text-sm text-ink-2 transition-colors duration-150 hover:bg-surface-2 hover:text-ink sm:block">Sign in</Link>
          <ThemeToggle />
          <Link href={SCAN_HREF} className={buttonClass('primary', 'md', 'ml-2 hidden sm:inline-flex')}>Scan a website</Link>
          <button
            ref={buttonRef} type="button" aria-expanded={open} aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'} onClick={toggle}
            className="-mr-2 inline-flex size-11 items-center justify-center rounded-md text-ink transition-colors hover:bg-surface-2 lg:hidden"
          >
            {open ? <X size={18} strokeWidth={1.75} /> : <Menu size={18} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      <div id="mobile-menu" ref={panelRef} hidden={!open} className="animate-fade-in border-t border-line bg-bg lg:hidden">
        <nav aria-label="Mobile" className="mx-auto max-h-[calc(100dvh-3.5rem)] max-w-[1200px] overflow-y-auto px-4 pb-6 pt-2 sm:px-6">
          <ul className="divide-y divide-line">
            {[...NAV_PRIMARY, ...MOBILE_EXTRA].map((l) => (
              <li key={l.href}>
                <Link href={l.href} onClick={() => setOpen(false)} aria-current={isActive(l.href) ? 'page' : undefined} className="flex h-12 items-center justify-between text-md font-medium text-ink">
                  {l.label}
                  <span aria-hidden="true" className="mono text-xs text-ink-3">{l.href}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <Link href={SIGN_IN_HREF} onClick={() => setOpen(false)} className={buttonClass('secondary', 'lg', 'h-11')}>Sign in</Link>
            <Link href={SCAN_HREF} onClick={() => setOpen(false)} className={buttonClass('primary', 'lg', 'h-11')}>Scan a website</Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
