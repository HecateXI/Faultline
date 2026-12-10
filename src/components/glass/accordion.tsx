'use client';
/**
 * Accordion: the open item gains a frosted glass body that grows with its content (grid-template-rows 0fr ->
 * 1fr on the `liquid` easing: no JavaScript measuring), the chevron turns, the text fades in after 140 ms.
 * Buttons with aria-expanded + labelled regions. `single` keeps at most one item open.
 * The content is server-rendered (hidden visually while closed, still in the DOM for find-in-page and SEO).
 */
import { useId, useState, type ReactNode } from 'react';
import { IconChevronDown } from '@/components/icons';
import { cn } from '@/lib/cn';

export interface AccordionItem { id: string; title: ReactNode; content: ReactNode }

export function Accordion({ items, single = false, defaultOpen = [], className, headingLevel = 3 }: {
  items: AccordionItem[];
  single?: boolean;
  defaultOpen?: string[];
  className?: string;
  headingLevel?: 2 | 3 | 4;
}) {
  const base = useId();
  const [open, setOpen] = useState<Set<string>>(() => new Set(defaultOpen));
  const flip = (id: string) => setOpen((prev) => {
    const next = new Set(single ? [] : prev);
    if (prev.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const H = `h${headingLevel}` as 'h3';
  return (
    <div className={cn('gacc', className)}>
      {items.map((it) => {
        const on = open.has(it.id);
        return (
          <div key={it.id} className="gacc-item" data-open={on ? '' : undefined}>
            <H className="m-0">
              <button type="button" className="gacc-trigger" aria-expanded={on} aria-controls={`${base}-${it.id}`} id={`${base}-${it.id}-t`} onClick={() => flip(it.id)}>
                <span>{it.title}</span>
                <IconChevronDown size={18} className="gacc-chev" />
              </button>
            </H>
            <div className="gacc-region" id={`${base}-${it.id}`} role="region" aria-labelledby={`${base}-${it.id}-t`} inert={!on}>
              <div className="gacc-inner"><div className="gacc-body">{it.content}</div></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
