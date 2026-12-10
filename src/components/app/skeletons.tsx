/**
 * Route-level loading states that match the final layouts (same title block, same rows), so nothing jumps when
 * the data arrives. The beam passes over the placeholders (.skeleton); it stands still under reduced motion.
 */
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/panel';
import { cn } from '@/lib/cn';

export function TitleSkeleton({ badges = false, actions = false }: { badges?: boolean; actions?: boolean }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4" aria-hidden="true">
      <div>
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-2.5 h-8 w-64 max-w-[70vw]" />
        {badges ? <div className="mt-3 flex gap-2"><Skeleton className="h-5 w-24" /><Skeleton className="h-5 w-20" /><Skeleton className="h-5 w-20" /></div> : <Skeleton className="mt-2.5 h-3.5 w-48" />}
      </div>
      {actions && <Skeleton className="h-8 w-28" />}
    </div>
  );
}

export function RowsSkeleton({ rows = 6, className, tall = false }: { rows?: number; className?: string; tall?: boolean }) {
  return (
    <ul className={cn('divide-y divide-line border-y border-line', className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className={cn('flex items-center gap-4', tall ? 'py-4' : 'py-3')}>
          <Skeleton className="size-3.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <Skeleton className={cn('h-3.5', ['w-3/5', 'w-2/5', 'w-1/2', 'w-[45%]', 'w-[55%]'][i % 5])} />
            <Skeleton className="mt-2 h-2.5 w-1/3" />
          </div>
          <Skeleton className="hidden h-3 w-20 sm:block" />
        </li>
      ))}
    </ul>
  );
}

export function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
