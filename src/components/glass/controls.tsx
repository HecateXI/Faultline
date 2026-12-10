'use client';
/**
 * Glass form controls. Native inputs underneath (forms, keyboard, screen readers work without custom logic);
 * glass on top.
 * - Toggle: a glass knob on a track; the knob stretches ~20 % in the direction of travel while it moves
 *   (`liquid`), the track fills with turquoise light. role="switch".
 * - Checkbox / Radio: frosted marks; the check draws in 220 ms, the fill springs in (`press`).
 * - SegmentedControl: native radios; a frosted capsule indicator stretches between options (shared element).
 * - Slider: native range; glass thumb that squashes while dragged; the track fills with light up to the value.
 */
import { useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { useLiquidIndicator } from './hooks';

/* ------------------------------------------------------------------------------------------------ Toggle */

export function Toggle({ checked, defaultChecked = false, onCheckedChange, label, description, disabled, name, className, id: idProp }: {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (v: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** Form name: a hidden input posts "on" when checked. */
  name?: string;
  className?: string;
  id?: string;
}) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [inner, setInner] = useState(defaultChecked);
  const on = checked ?? inner;
  const [moving, setMoving] = useState(0);
  const flip = () => {
    if (disabled) return;
    const next = !on;
    if (checked === undefined) setInner(next);
    onCheckedChange?.(next);
    setMoving((m) => m + 1);
  };
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        aria-disabled={disabled || undefined}
        aria-describedby={description ? `${id}-d` : undefined}
        onClick={flip}
        className="gtoggle"
        // Alternating values restart the stretch animation on every flip without remounting (focus stays).
        data-moving={moving ? (moving % 2 ? 'a' : 'b') : undefined}
      >
        <span className="gtoggle-track" aria-hidden="true"><span className="gtoggle-knob" /></span>
        <span className="text-left">
          <span className="block font-[540]">{label}</span>
          {description && <span id={`${id}-d`} className="block text-xs text-ink-3">{description}</span>}
        </span>
      </button>
      {name && on && <input type="hidden" name={name} value="on" />}
    </span>
  );
}

/* ------------------------------------------------------------------------------------------------ Checkbox / Radio */

export function Checkbox({ label, description, className, ...rest }: Omit<ComponentProps<'input'>, 'type'> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <label className={cn('gcheck', className)}>
      <input type="checkbox" aria-describedby={description ? `${id}-d` : undefined} {...rest} />
      <span className="gcheck-box" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 7.4l2.6 2.6L11 4.4" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
      </span>
      <span>
        <span className="block font-[520]">{label}</span>
        {description && <span id={`${id}-d`} className="block text-xs text-ink-3">{description}</span>}
      </span>
    </label>
  );
}

export function Radio({ label, description, className, ...rest }: Omit<ComponentProps<'input'>, 'type'> & { label: ReactNode; description?: ReactNode }) {
  const id = useId();
  return (
    <label className={cn('gcheck', className)} data-radio="">
      <input type="radio" aria-describedby={description ? `${id}-d` : undefined} {...rest} />
      <span className="gcheck-box" aria-hidden="true" />
      <span>
        <span className="block font-[520]">{label}</span>
        {description && <span id={`${id}-d`} className="block text-xs text-ink-3">{description}</span>}
      </span>
    </label>
  );
}

/** A labelled group of Radio options (native radios: arrow keys move the selection). */
export function RadioGroup({ legend, name, options, value, defaultValue, onValueChange, className }: {
  legend: ReactNode; name: string; options: Array<{ value: string; label: ReactNode; description?: ReactNode; disabled?: boolean }>;
  value?: string; defaultValue?: string; onValueChange?: (v: string) => void; className?: string;
}) {
  return (
    <fieldset className={cn('flex flex-col gap-1', className)}>
      <legend className="mb-1 text-sm font-[560] text-ink">{legend}</legend>
      {options.map((o) => (
        <Radio
          key={o.value} name={name} value={o.value} label={o.label} description={o.description} disabled={o.disabled}
          {...(value !== undefined ? { checked: value === o.value, onChange: () => onValueChange?.(o.value) } : { defaultChecked: defaultValue === o.value, onChange: () => onValueChange?.(o.value) })}
        />
      ))}
    </fieldset>
  );
}

/* ------------------------------------------------------------------------------------------------ Segmented */

export function SegmentedControl({ label, name, options, value, defaultValue, onValueChange, className, size = 'md' }: {
  /** Accessible name of the group. */
  label: string;
  name?: string;
  options: Array<{ value: string; label: ReactNode; icon?: ReactNode }>;
  value?: string;
  defaultValue?: string;
  onValueChange?: (v: string) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const autoName = useId();
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value ?? '');
  const current = value ?? inner;
  const reduced = useReducedMotion();
  const list = useRef<HTMLDivElement>(null);
  const ind = useRef<HTMLSpanElement>(null);
  useLiquidIndicator(list, ind, current, reduced);
  return (
    <div ref={list} role="radiogroup" aria-label={label} className={cn('gseg lg lg-clear lg-capsule', className)}>
      <span ref={ind} className="gseg-ind" aria-hidden="true" />
      {options.map((o) => {
        const on = o.value === current;
        return (
          <label key={o.value} className={cn('gseg-item', size === 'sm' && 'min-h-8 px-3 text-sm')} data-ind-key={o.value} data-checked={on ? '' : undefined}>
            <input
              type="radio" name={name ?? autoName} value={o.value} checked={on}
              onChange={() => { if (value === undefined) setInner(o.value); onValueChange?.(o.value); }}
            />
            {o.icon}{o.label}
          </label>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ Slider */

export function Slider({ label, min = 0, max = 100, step = 1, value, defaultValue, onValueChange, format = (v) => String(v), className, name, id: idProp }: {
  label: string;
  min?: number; max?: number; step?: number;
  value?: number; defaultValue?: number;
  onValueChange?: (v: number) => void;
  format?: (v: number) => string;
  className?: string;
  name?: string;
  id?: string;
}) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const [inner, setInner] = useState(defaultValue ?? min);
  const v = value ?? inner;
  const pct = ((v - min) / (max - min || 1)) * 100;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-sm font-[560] text-ink">{label}</label>
        <output htmlFor={id} className="tabular text-sm text-ink-2">{format(v)}</output>
      </div>
      <input
        id={id} name={name} type="range" min={min} max={max} step={step} value={v}
        aria-valuetext={format(v)}
        onChange={(e) => { const n = Number(e.target.value); if (value === undefined) setInner(n); onValueChange?.(n); }}
        className="gslider"
        style={{ ['--val' as string]: `${pct}%` }}
      />
    </div>
  );
}
