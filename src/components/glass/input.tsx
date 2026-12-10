'use client';
/**
 * GlassInput: a frosted capsule with an optical lens edge (the scan URL field, marketing forms).
 * - Focus: the rim turns turquoise, a sweep of light crosses the field once, light pools under it (and the stage
 *   gathers its field behind it: inputs are stage focus targets automatically).
 * - Typing: the pooled light follows the caret and brightens briefly with each keystroke.
 * - Validation: `invalid` (critical rim; the message is text, rendered by Field/the parent with role="alert")
 *   and `valid` (emerald rim + a check that draws). Never colour alone.
 * - Refraction at the rim (Chromium tier B), priority 8: the field is a lens.
 * All native input props pass through (name, required, inputMode, aria-*, defaultValue...). Works without JS
 * as a plain input inside a plain form.
 */
import { useRef, useState, type ComponentProps, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { mergeRefs, useGlass } from './hooks';

export type GlassInputSize = 'md' | 'lg' | 'xl';

type Props = Omit<ComponentProps<'input'>, 'size' | 'ref'> & {
  size?: GlassInputSize;
  /** Icon inside the field, before the text. */
  leading?: ReactNode;
  /** Controls inside the field, after the text (e.g. the scan GlassButton). */
  trailing?: ReactNode;
  invalid?: boolean;
  valid?: boolean;
  /** Class for the outer capsule (layout); `className` goes to the <input>. */
  wrapperClassName?: string;
  refract?: boolean;
  ref?: Ref<HTMLInputElement>;
};

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(input: HTMLInputElement, text: string): number {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  if (!measureCtx) return 0;
  const cs = getComputedStyle(input);
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return measureCtx.measureText(input.type === 'password' ? '•'.repeat(text.length) : text).width;
}

export function GlassInput({ size = 'lg', leading, trailing, invalid, valid, wrapperClassName, className, refract = true, ref, onFocus, onBlur, onInput, onSelect, ...rest }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const pulseTimer = useRef(0);
  useGlass(wrap, { track: { radius: 140, rest: { x: 30, y: -40 } }, refract: refract ? { priority: 8, bezel: 20, magnify: 0.035, dispersion: 0.1, profile: 2.4 } : false, refractRef: body });

  const followCaret = (pulse: boolean) => {
    const el = input.current, w = wrap.current;
    if (!el || !w) return;
    const pos = el.selectionStart ?? el.value.length;
    const x = el.offsetLeft + textWidth(el, el.value.slice(0, pos)) - el.scrollLeft;
    w.style.setProperty('--gi-caret', `${Math.max(12, Math.min(w.offsetWidth - 12, x)).toFixed(0)}px`);
    if (pulse) {
      w.style.setProperty('--gi-pulse', '1');
      window.clearTimeout(pulseTimer.current);
      pulseTimer.current = window.setTimeout(() => w.style.setProperty('--gi-pulse', '0'), 140);
    }
  };

  const state = invalid ? 'invalid' : valid ? 'valid' : 'idle';
  return (
    <div
      ref={wrap}
      className={cn('ginput', wrapperClassName)}
      data-size={size}
      data-state={state}
      data-focused={focused ? '' : undefined}
      data-lg-live=""
    >
      <span className="ginput-glow" aria-hidden="true" />
      <span ref={body} className="ginput-body" aria-hidden="true" />
      <span className="ginput-sweep" aria-hidden="true" />
      {leading && <span className="ginput-lead" aria-hidden="true">{leading}</span>}
      <input
        {...rest}
        ref={mergeRefs(input, ref)}
        aria-invalid={invalid || rest['aria-invalid'] || undefined}
        className={cn('ginput-field', className)}
        onFocus={(e) => { setFocused(true); followCaret(false); onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); onBlur?.(e); }}
        onInput={(e) => { followCaret(true); onInput?.(e); }}
        onSelect={(e) => { followCaret(false); onSelect?.(e); }}
      />
      {valid && !invalid && (
        <span className="ginput-ok" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
        </span>
      )}
      {trailing && <span className="ginput-trail">{trailing}</span>}
    </div>
  );
}
