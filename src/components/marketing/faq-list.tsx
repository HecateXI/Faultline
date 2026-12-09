import { Plus } from 'lucide-react';
import type { FaqItem } from './faq-data';
import { cn } from '@/lib/cn';

/** Native disclosure list: works without JavaScript and with the keyboard. */
export function FaqList({ items, className }: { items: FaqItem[]; className?: string }) {
  return (
    <div className={cn('divide-y divide-line border-y border-line', className)}>
      {items.map((it) => (
        <details key={it.q} className="group">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-4 text-md font-medium text-ink transition-colors duration-150 hover:text-accent-ink [&::-webkit-details-marker]:hidden">
            <span>{it.q}</span>
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" className="mt-1 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-45" />
          </summary>
          <p className="max-w-[38rem] pb-5 pr-8 text-[0.9375rem] leading-7 text-ink-2">{it.a}</p>
        </details>
      ))}
    </div>
  );
}
