import type { FaqItem } from '../faq-data';
import { cn } from '@/lib/cn';
import s from './faq.module.css';

/**
 * Native disclosures (details/summary): keyboard and screen-reader semantics for free, no JavaScript.
 * The mark is a plus with a slipped crossbar; open, it becomes an aligned minus: question = fault, answer = order.
 */
export function FaqList({ items, className, size = 'md' }: { items: FaqItem[]; className?: string; size?: 'md' | 'lg' }) {
  return (
    <div className={cn('border-t border-line-strong', className)}>
      {items.map((it) => (
        <details key={it.q} className={s.item}>
          <summary className={cn(s.summary, 'flex min-h-14 items-start justify-between gap-6 py-4')}>
            <span className={cn(s.q, size === 'lg' ? 'text-lg leading-7' : 'text-md leading-6', 'font-[560] text-ink')}>{it.q}</span>
            <span aria-hidden="true" className={s.mark}><span className={s.a} /><span className={s.v} /><span className={s.b} /></span>
          </summary>
          <div className={s.answer}>
            <p className="max-w-[40rem] pb-6 pr-10 text-md leading-7 text-ink-2">{it.a}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
