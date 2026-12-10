'use client';
/**
 * Small accessible dropdown: a button (aria-expanded/aria-controls) and a panel of items. Opens with click,
 * Enter, Space or ArrowDown; arrow keys move between items; Escape and outside clicks close it and return focus.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Menu({ trigger, triggerLabel, children, align = 'start', side = 'bottom', className, buttonClassName, panelClassName }: {
  trigger: ReactNode; triggerLabel: string; children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'start' | 'end'; side?: 'bottom' | 'top'; className?: string; buttonClassName?: string; panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const close = useCallback((focus = true) => { setOpen(false); if (focus) btn.current?.focus(); }, []);
  const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('[data-menu-item]:not([disabled])') ?? []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(false); };
    document.addEventListener('pointerdown', onDown);
    requestAnimationFrame(() => items()[0]?.focus());
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, close]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const list = items();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : e.key === 'ArrowDown' ? (i + 1) % list.length : (i - 1 + list.length) % list.length;
    list[next].focus();
  };

  return (
    <div ref={root} className={cn('relative', className)} onKeyDown={open ? onKey : undefined}>
      <button
        ref={btn} type="button" aria-haspopup="true" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={triggerLabel}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } }}
        className={buttonClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={panel} id={id}
          className={cn('app-pop absolute z-50 min-w-56 rounded-lg border border-line-strong bg-surface p-1 shadow-lg',
            side === 'bottom' ? 'top-full mt-1.5' : 'bottom-full mb-1.5', align === 'end' ? 'right-0' : 'left-0', panelClassName)}
          style={{ ['--pop-origin' as string]: `${side === 'bottom' ? 'top' : 'bottom'} ${align === 'end' ? 'right' : 'left'}` }}
          onClick={(e) => { if ((e.target as HTMLElement).closest('[data-menu-item][data-close]')) setOpen(false); }}
        >
          {typeof children === 'function' ? children(() => close()) : children}
        </div>
      )}
    </div>
  );
}

export const menuItemClass = 'flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-ink-2 outline-none transition-colors duration-(--dur-instant) hover:bg-surface-2 hover:text-ink focus-visible:bg-surface-2 focus-visible:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 lg:min-h-8';

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-2 pb-1 text-2xs font-[560] text-ink-3">{children}</div>;
}
export function MenuSeparator() {
  return <div className="my-1 h-px bg-line" role="separator" />;
}
