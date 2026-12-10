/**
 * Section tabs rendered as links (server-side state in the URL: works without JavaScript, shareable, back button
 * friendly). The active tab carries aria-current; the indicator is a 2 px rule that slides between tabs where the
 * browser supports anchor positioning, and simply moves elsewhere.
 */
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { ScrollActiveIntoView } from './scroll-active';

export function SubNav({ items, label, className }: { items: Array<{ href: string; label: string; count?: number | null; active: boolean }>; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn('app-subnav relative -mx-4 mb-8 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0', className)}>
      <ul className="flex min-w-max gap-1">
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} aria-current={it.active ? 'page' : undefined} scroll={false}
              className={cn('app-subnav-link relative inline-flex h-11 items-center gap-1.5 px-2.5 text-sm font-[560] transition-colors duration-(--dur-quick) lg:h-10',
                it.active ? 'text-ink' : 'text-ink-3 hover:text-ink')}>
              {it.label}
              {typeof it.count === 'number' && <span className={cn('tabular text-xs', it.active ? 'text-ink-2' : 'text-ink-3')}>{it.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
      <ScrollActiveIntoView active={items.find((i) => i.active)?.href} />
    </nav>
  );
}
