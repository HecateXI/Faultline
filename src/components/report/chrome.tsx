/**
 * Report chrome: the header bar, the <main> landmark and the footer around every state of a report.
 * Product reports carry our mark and a way to scan another site; white-label reports show only the
 * organisation's name and footer (no marketing chrome, no links to us).
 */
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { ThemeToggle } from '@/components/theme';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { accentVars } from '@/server/report/brand';
import type { ReportBrand } from '@/server/report/types';
import './report.css';

export function brandStyle(brand: ReportBrand): CSSProperties | undefined {
  if (brand.mode !== 'white-label' || !brand.accent) return undefined;
  const v = accentVars(brand.accent);
  return {
    '--wl-accent': v.accent, '--wl-on': v.on, '--wl-text-l': v.textLight, '--wl-text-d': v.textDark,
    '--wl-soft-l': v.softLight, '--wl-soft-d': v.softDark,
  } as CSSProperties;
}

export function ReportShell({ brand, children, print = false, live = false, footer }: { brand: ReportBrand; children: ReactNode; print?: boolean; live?: boolean; footer?: ReactNode }) {
  const style = brandStyle(brand);
  return (
    <div
      className={cn('fl-report flex min-h-dvh flex-col text-base', style && 'fl-brand')} style={style}
      data-print={print ? '' : undefined} data-theme={print ? 'light' : undefined}
    >
      {!print && <ReportHeader brand={brand} live={live} />}
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">{children}</main>
      {footer}
    </div>
  );
}

function ReportHeader({ brand, live }: { brand: ReportBrand; live: boolean }) {
  return (
    <header className="fl-report-header relative z-20 border-b border-line print:hidden" style={{ viewTransitionName: 'fl-report-header' }}>
      <div className="mx-auto flex h-14 max-w-page items-center justify-between gap-4 px-gutter">
        {brand.mode === 'white-label' ? (
          <span className="title min-w-0 truncate text-md text-ink">{brand.name}</span>
        ) : (
          <Link href="/" className="group -mx-2 inline-flex h-11 items-center rounded-md px-2" aria-label={`${BRAND.name} home`}>
            <Logo size={20} state={live ? 'scanning' : 'idle'} />
          </Link>
        )}
        <div className="flex items-center gap-1">
          {brand.mode === 'product' && (
            <Link href="/#scan" className="hidden h-11 items-center rounded-md px-3 text-sm font-[550] text-ink-2 transition-colors duration-(--dur-quick) hover:bg-surface-2 hover:text-ink sm:inline-flex md:h-9">
              Scan another website
            </Link>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function ReportFooter({ brand, children }: { brand: ReportBrand; children?: ReactNode }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-page flex-col gap-4 px-gutter py-8 text-sm text-ink-3 md:flex-row md:items-start md:justify-between">
        {brand.mode === 'white-label' ? (
          <p className="max-w-[60ch] text-ink-2">{brand.footer ?? brand.name}</p>
        ) : (
          <p className="max-w-[60ch]">Report produced by {BRAND.name}, a read-only website check.</p>
        )}
        {children}
      </div>
    </footer>
  );
}
