'use client';
/**
 * Tabs with a liquid indicator: a frosted capsule that stretches toward the next tab (leading edge first) and
 * settles; the selected label gains weight. WAI-ARIA tabs: roving tabindex, arrow keys / Home / End move and
 * activate (automatic activation), panels are labelled by their tab and focusable.
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useLiquidIndicator } from './hooks';

export interface TabItem { id: string; label: ReactNode; icon?: ReactNode; panel: ReactNode; disabled?: boolean }

export function Tabs({ tabs, label, value, defaultValue, onValueChange, className, listClassName, panelClassName }: {
  tabs: TabItem[];
  /** Accessible name of the tab list. */
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (id: string) => void;
  className?: string;
  listClassName?: string;
  panelClassName?: string;
}) {
  const base = useId();
  const [inner, setInner] = useState(defaultValue ?? tabs[0]?.id);
  const current = value ?? inner;
  const reduced = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  useLiquidIndicator(list, ind, current ?? null, reduced);
  const select = (id: string) => { if (value === undefined) setInner(id); onValueChange?.(id); };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const enabled = tabs.filter((t) => !t.disabled);
    const i = enabled.findIndex((t) => t.id === current);
    let next: TabItem | undefined;
    if (e.key === 'ArrowRight') next = enabled[(i + 1) % enabled.length];
    else if (e.key === 'ArrowLeft') next = enabled[(i - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (!next) return;
    e.preventDefault();
    select(next.id);
    list.current?.querySelector<HTMLElement>(`[data-ind-key="${CSS.escape(next.id)}"]`)?.focus();
  };
  const active = tabs.find((t) => t.id === current);
  return (
    <div className={className}>
      <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey} className={cn('gtabs-list lg lg-clear lg-capsule', listClassName)}>
        <span ref={ind} className="gseg-ind" aria-hidden="true" />
        {tabs.map((t) => {
          const on = t.id === current;
          return (
            <button
              key={t.id} type="button" role="tab" id={`${base}-t-${t.id}`} aria-selected={on} aria-controls={`${base}-p-${t.id}`}
              tabIndex={on ? 0 : -1} disabled={t.disabled} data-ind-key={t.id}
              onClick={() => select(t.id)} className="gseg-item"
            >
              {t.icon}{t.label}
            </button>
          );
        })}
      </div>
      {active && (
        <div key={active.id} role="tabpanel" id={`${base}-p-${active.id}`} aria-labelledby={`${base}-t-${active.id}`} tabIndex={0} className={cn('gtabs-panel mt-4', panelClassName)}>
          {active.panel}
        </div>
      )}
    </div>
  );
}
