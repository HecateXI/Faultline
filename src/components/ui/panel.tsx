import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Surfaces. Use a box only for real containers (a table, an evidence frame, a form); group everything else
 * with rules, alignment and type. Variants:
 * - box   hairline border on the raised paper surface, 6 px corners (default; tables and evidence).
 * - rule  no box: a strong top rule and no side borders (sections inside a page).
 * - plain no chrome (layout only).
 */
export function Panel({ children, className, as: Tag = 'section', variant = 'box' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'aside'; variant?: 'box' | 'rule' | 'plain' }) {
  const v = { box: 'rounded-lg border border-line bg-surface', rule: 'border-t border-line-strong', plain: '' }[variant];
  return <Tag className={cn(v, className)}>{children}</Tag>;
}

export function PanelHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <header className={cn('flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-2.5', className)}>
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>
        {description && <p className="truncate text-xs text-ink-3">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </header>
  );
}

/**
 * Page header for app and report pages: title in the display face (Archivo, 112 % width), one-line
 * description, actions on the right. `eyebrow` renders as a quiet text breadcrumb (not a mono label).
 */
export function PageHeader({ title, description, actions, eyebrow, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-6', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-2 text-xs font-[550] text-ink-3">{eyebrow}</div>}
        <h1 className="title text-xl leading-tight text-ink">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Empty states say what will appear here and offer exactly one next action. The icon sits on a dashed
 * outline (nothing measured yet), never in a filled tile.
 */
export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && <div className="mb-4 flex size-11 items-center justify-center rounded-md border border-dashed border-line-strong text-ink-2">{icon}</div>}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Placeholder that matches the final layout; a faint beam passes over it. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden="true" />;
}

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd className={cn('mono inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-line-strong border-b-2 bg-surface px-1 text-[10px] leading-none text-ink-2', className)}>{children}</kbd>;
}

/** Inline callout: a 2 px rule in the tone colour, soft background, no box. 'note' for limitations and disclosures. */
export function Callout({ tone = 'note', title, children, className }: { tone?: 'note' | 'critical' | 'pass' | 'medium' | 'accent'; title?: string; children: ReactNode; className?: string }) {
  const t = {
    note: 'border-line-strong bg-surface-2 text-ink-2',
    critical: 'border-critical bg-critical-soft text-critical-ink',
    pass: 'border-pass bg-pass-soft text-pass-ink',
    medium: 'border-medium bg-medium-soft text-medium-ink',
    accent: 'border-accent-ink bg-accent-soft text-accent-ink',
  }[tone];
  return (
    <div className={cn('border-l-2 px-3.5 py-2.5 text-sm', t, className)}>
      {title && <p className="mb-0.5 font-semibold text-ink">{title}</p>}
      {children}
    </div>
  );
}
