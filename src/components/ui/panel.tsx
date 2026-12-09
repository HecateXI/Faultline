import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A bordered surface. Square-ish corners, hairline border, no drop shadow by default. */
export function Panel({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'aside' }) {
  return <Tag className={cn('rounded-lg border border-line bg-surface', className)}>{children}</Tag>;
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

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-5">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-lg font-semibold tracking-[-0.02em] text-ink">{title}</h1>
        {description && <p className="mt-0.5 max-w-2xl text-sm text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Empty states explain what belongs here and offer the one next action. */
export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && <div className="mb-4 flex size-10 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-2">{icon}</div>}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-ink-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton h-4', className)} aria-hidden="true" />;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="mono inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-line-strong bg-surface-2 px-1 text-[10px] text-ink-2">{children}</kbd>;
}

/** Inline callout. tone 'note' for limitations and disclosures. */
export function Callout({ tone = 'note', title, children, className }: { tone?: 'note' | 'critical' | 'pass' | 'medium'; title?: string; children: ReactNode; className?: string }) {
  const t = { note: 'border-line bg-surface-2 text-ink-2', critical: 'border-critical/30 bg-critical-soft text-critical-ink', pass: 'border-pass/30 bg-pass-soft text-pass-ink', medium: 'border-medium/30 bg-medium-soft text-medium-ink' }[tone];
  return (
    <div className={cn('rounded-md border px-3 py-2.5 text-sm', t, className)}>
      {title && <p className="mb-0.5 font-medium text-ink">{title}</p>}
      {children}
    </div>
  );
}
