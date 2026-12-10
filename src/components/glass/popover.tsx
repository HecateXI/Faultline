'use client';
/**
 * Floating glass: Popover, Menu and Select. Each panel is frosted glass that stretches out of its trigger
 * (panel.ts) and returns into it. Portaled to <body>, positioned against the trigger (flips, clamps), closes on
 * outside press, Escape (focus returns to the trigger) and Tab-out.
 *
 * Accessibility: Popover = a labelled non-modal dialog; Menu = WAI-ARIA menu button (arrow keys, Home/End,
 * typeahead, Enter/Space); Select = a combobox button + listbox (arrow keys open and move, Enter/Space select,
 * typeahead), with a hidden input so it works in forms.
 */
import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconChevronDown } from '@/components/icons';
import { cn } from '@/lib/cn';
import { useGlass } from './hooks';
import { moveFocus, useAnchoredPanel, type Placement } from './panel';
import type { GlassMaterial } from './surface';

export interface TriggerProps {
  ref: Ref<HTMLButtonElement>;
  id: string;
  onClick: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  'aria-haspopup': 'dialog' | 'menu' | 'listbox';
}

function PanelShell({ id, panel, material = 'frost', className, role, label, labelledBy, children }: {
  id: string; panel: ReturnType<typeof useAnchoredPanel>; material?: GlassMaterial; className?: string;
  role?: string; label?: string; labelledBy?: string; children: ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(document.body); }, []);
  useGlass(panel.surfaceRef, { track: { radius: 60 }, refract: panel.isOpen ? { priority: 7, bezel: 18, magnify: 0.02, dispersion: 0.08 } : false }, panel.phase);
  if (!host || !panel.mounted) return null;
  return createPortal(
    <div ref={panel.panelRef} id={id} className="gpanel" role={role} aria-label={label} aria-labelledby={labelledBy} data-state={panel.phase}>
      <div ref={panel.surfaceRef} className={cn('lg', `lg-${material}`, 'gpanel-surface', className)} data-lg-live="">
        <div ref={panel.contentRef} className="gpanel-content">{children}</div>
      </div>
    </div>,
    host,
  );
}

/* ------------------------------------------------------------------------------------------------ Popover */

export function Popover({ trigger, children, label, placement = 'bottom-start', material = 'frost', className }: {
  trigger: (p: TriggerProps) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  /** Accessible name of the popover dialog. */
  label: string;
  placement?: Placement;
  material?: GlassMaterial;
  className?: string;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panel = useAnchoredPanel({
    triggerRef, placement,
    onOpened: (p) => {
      const first = p.querySelector<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
      (first ?? p.querySelector<HTMLElement>('.gpanel-surface'))?.focus({ preventScroll: true });
    },
  });
  return (
    <>
      {trigger({ ref: triggerRef, id: `${id}-t`, onClick: panel.toggle, 'aria-expanded': panel.isOpen, 'aria-controls': panel.mounted ? `${id}-p` : undefined, 'aria-haspopup': 'dialog' })}
      <PanelShell id={`${id}-p`} panel={panel} material={material} role="dialog" label={label} className={cn('min-w-56 p-4', className)}>
        {typeof children === 'function' ? children(() => panel.close()) : children}
      </PanelShell>
    </>
  );
}

/* ------------------------------------------------------------------------------------------------ Menu */

export type MenuEntry =
  | { label: ReactNode; icon?: ReactNode; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean; textValue?: string }
  | { separator: true }
  | { heading: string };

export function Menu({ trigger, items, label, placement = 'bottom-start', className }: {
  trigger: (p: TriggerProps) => ReactNode;
  items: MenuEntry[];
  label?: string;
  placement?: Placement;
  className?: string;
}) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const focusLast = useRef(false);
  const panel = useAnchoredPanel({
    triggerRef, placement,
    onOpened: (p) => moveFocus(p, '[role="menuitem"]', focusLast.current ? 'last' : 'first'),
  });
  const typeahead = useRef({ s: '', t: 0 });
  const onTriggerKey = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); focusLast.current = e.key === 'ArrowUp'; panel.open(); }
  };
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const box = panel.panelRef.current;
    if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(box, '[role="menuitem"]', 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(box, '[role="menuitem"]', -1); }
    else if (e.key === 'Home') { e.preventDefault(); moveFocus(box, '[role="menuitem"]', 'first'); }
    else if (e.key === 'End') { e.preventDefault(); moveFocus(box, '[role="menuitem"]', 'last'); }
    else if (e.key === 'Tab') { panel.close(false); }
    else if (e.key.length === 1 && /\S/.test(e.key) && box) {
      const now = performance.now();
      typeahead.current.s = now - typeahead.current.t > 600 ? e.key.toLowerCase() : typeahead.current.s + e.key.toLowerCase();
      typeahead.current.t = now;
      const match = Array.from(box.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) => (el.dataset.text ?? el.textContent ?? '').trim().toLowerCase().startsWith(typeahead.current.s));
      match?.focus();
    }
  };
  return (
    <>
      {trigger({ ref: triggerRef, id: `${id}-t`, onClick: () => { focusLast.current = false; panel.toggle(); }, onKeyDown: onTriggerKey, 'aria-expanded': panel.isOpen, 'aria-controls': panel.mounted ? `${id}-m` : undefined, 'aria-haspopup': 'menu' })}
      <PanelShell id={`${id}-p`} panel={panel} className={cn('min-w-52', className)}>
        <div role="menu" id={`${id}-m`} aria-label={label} aria-labelledby={label ? undefined : `${id}-t`} onKeyDown={onMenuKey}>
          {items.map((it, i) => {
            if ('separator' in it) return <div key={i} role="separator" className="gmenu-sep" />;
            if ('heading' in it) return <div key={i} role="presentation" className="gmenu-label">{it.heading}</div>;
            const common = {
              role: 'menuitem' as const, tabIndex: -1, className: 'gmenu-item',
              'aria-disabled': it.disabled || undefined, 'data-danger': it.danger ? '' : undefined,
              'data-text': it.textValue ?? (typeof it.label === 'string' ? it.label : undefined),
            };
            const content = <>{it.icon}<span className="min-w-0 flex-1 truncate">{it.label}</span></>;
            if (it.href && !it.disabled) return <Link key={i} {...common} href={it.href} onClick={() => panel.close(false)}>{content}</Link>;
            return (
              <button key={i} type="button" {...common} onClick={() => { if (it.disabled) return; panel.close(true); it.onSelect?.(); }}>
                {content}
              </button>
            );
          })}
        </div>
      </PanelShell>
    </>
  );
}

/* ------------------------------------------------------------------------------------------------ Select */

export interface SelectOption { value: string; label: string; hint?: string; disabled?: boolean }

export function GlassSelect({ options, value, defaultValue, onValueChange, name, label, placeholder = 'Choose', className, id: idProp, disabled }: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  /** Form field name (a hidden input carries the value). */
  name?: string;
  /** Accessible label when there is no visible <label htmlFor={id}>. */
  label?: string;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
}) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [inner, setInner] = useState(defaultValue ?? '');
  const current = value ?? inner;
  const selected = options.find((o) => o.value === current);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panel = useAnchoredPanel({
    triggerRef, placement: 'bottom-start', matchWidth: true,
    onOpened: (p) => {
      const sel = p.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
      if (sel) sel.focus({ preventScroll: true }); else moveFocus(p, '[role="option"]', 'first');
    },
  });
  const choose = (v: string) => { if (value === undefined) setInner(v); onValueChange?.(v); panel.close(true); };
  const typeahead = useRef({ s: '', t: 0 });
  const onListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const box = panel.panelRef.current;
    if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(box, '[role="option"]', 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(box, '[role="option"]', -1); }
    else if (e.key === 'Home') { e.preventDefault(); moveFocus(box, '[role="option"]', 'first'); }
    else if (e.key === 'End') { e.preventDefault(); moveFocus(box, '[role="option"]', 'last'); }
    else if (e.key === 'Tab') panel.close(false);
    else if (e.key.length === 1 && /\S/.test(e.key) && box) {
      const now = performance.now();
      typeahead.current.s = now - typeahead.current.t > 600 ? e.key.toLowerCase() : typeahead.current.s + e.key.toLowerCase();
      typeahead.current.t = now;
      Array.from(box.querySelectorAll<HTMLElement>('[role="option"]')).find((el) => (el.textContent ?? '').trim().toLowerCase().startsWith(typeahead.current.s))?.focus();
    }
  };
  useGlass(triggerRef, { track: { radius: 80, rest: { x: 30, y: -40 } } });
  return (
    <>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={panel.isOpen}
        aria-controls={panel.mounted ? `${id}-lb` : undefined}
        aria-label={label}
        disabled={disabled}
        onClick={panel.toggle}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); panel.open(); } }}
        data-lg-live=""
        className={cn('lgb lgb-secondary lgb-lg inline-flex h-11 min-w-44 items-center justify-between gap-3 rounded-full pr-3 pl-4 text-left text-base disabled:opacity-50', className)}
      >
        <span className={cn('truncate', !selected && 'text-ink-3')}>{selected?.label ?? placeholder}</span>
        <IconChevronDown size={16} className={cn('shrink-0 text-ink-3 transition-[rotate] duration-(--dur-slow) ease-standard', panel.isOpen && 'rotate-180')} />
      </button>
      <PanelShell id={`${id}-p`} panel={panel}>
        <div role="listbox" id={`${id}-lb`} aria-labelledby={label ? undefined : id} aria-label={label} onKeyDown={onListKey}>
          {options.map((o) => {
            const on = o.value === current;
            return (
              <div
                key={o.value}
                role="option"
                tabIndex={-1}
                aria-selected={on}
                aria-disabled={o.disabled || undefined}
                className="gmenu-item"
                onClick={() => !o.disabled && choose(o.value)}
                onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !o.disabled) { e.preventDefault(); choose(o.value); } }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{o.label}</span>
                  {o.hint && <span className="block truncate text-xs font-normal text-ink-3">{o.hint}</span>}
                </span>
                {on && <IconCheck size={16} className="text-accent-ink" />}
              </div>
            );
          })}
        </div>
      </PanelShell>
    </>
  );
}
