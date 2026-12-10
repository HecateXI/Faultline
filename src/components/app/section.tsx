/**
 * Page and section headings for the signed-in app. Hierarchy comes from type and rules, not boxes:
 * a quiet breadcrumb, the title in the display face, one line of context, actions on the right.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function PageTitle({ crumbs, title, sub, actions, badges, className, compact = false }: {
  crumbs?: Array<{ href?: string; label: string }>; title: ReactNode; sub?: ReactNode; actions?: ReactNode; badges?: ReactNode; className?: string;
  /** Smaller title for long, sentence-like titles (an issue's title). */
  compact?: boolean;
}) {
  return (
    <div className={cn('mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4', className)}>
      <div className="min-w-0 max-w-full">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="text-xs font-[550] text-ink-3">
            <ol className="flex flex-wrap items-center gap-x-1.5">
              {crumbs.map((c, i) => (
                <li key={i} className="flex min-w-0 items-center gap-x-1.5">
                  {i > 0 && <span aria-hidden="true" className="text-line-strong">/</span>}
                  {c.href ? <Link href={c.href} className="inline-flex min-h-11 items-center truncate hover:text-ink lg:min-h-0">{c.label}</Link> : <span className="truncate">{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className={cn('title mt-1 leading-tight break-words text-ink', compact ? 'text-xl md:text-2xl' : 'text-2xl md:text-3xl')}>{title}</h1>
        {badges && <div className="mt-2.5 flex flex-wrap items-center gap-2">{badges}</div>}
        {sub && <div className="mt-1.5 text-sm text-ink-2">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ id, title, aside, children, className }: { id: string; title: ReactNode; aside?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="title text-lg text-ink">{title}</h2>
        {aside && <span className="[&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center lg:[&_a]:min-h-0">{aside}</span>}
      </div>
      {children && <p className="mt-0.5 max-w-[70ch] text-xs text-ink-3">{children}</p>}
    </div>
  );
}

/** Term / value rows separated by hairlines (settings, scan details). */
export function DefRow({ term, children, hint }: { term: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
      <dt className="text-sm text-ink-3">{term}{hint && <span className="mt-0.5 block text-2xs">{hint}</span>}</dt>
      <dd className="min-w-0 text-sm text-ink">{children}</dd>
    </div>
  );
}
