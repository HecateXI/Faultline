'use client';
/**
 * Tooltip: a small frosted capsule that rises 4 px after 120 ms on hover or keyboard focus, hides on leave, blur
 * and Escape. It describes its trigger (aria-describedby); never put essential information only in a tooltip.
 * The child must be a single focusable element that accepts props (button, link, GlassButton).
 */
import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';

type ChildProps = {
  'aria-describedby'?: string;
  onPointerEnter?: (e: React.PointerEvent) => void;
  onPointerLeave?: (e: React.PointerEvent) => void;
  onFocus?: (e: React.FocusEvent) => void;
  onBlur?: (e: React.FocusEvent) => void;
  ref?: React.Ref<HTMLElement>;
};

export function Tooltip({ content, children, side = 'top', delay = 120 }: { content: ReactNode; children: ReactElement<ChildProps>; side?: 'top' | 'bottom'; delay?: number }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const anchor = useRef<HTMLElement | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const show = (el: HTMLElement | null) => {
    anchor.current = el;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(true), delay);
  };
  const hide = () => { window.clearTimeout(timer.current); setOpen(false); };

  useEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const a = anchor.current, t = tip.current;
      if (!a || !t) return;
      const r = a.getBoundingClientRect();
      const w = t.offsetWidth, h = t.offsetHeight;
      const left = Math.max(8, Math.min(window.innerWidth - 8 - w, r.left + r.width / 2 - w / 2));
      const top = side === 'top' && r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8;
      setPos({ left, top });
    };
    const raf = requestAnimationFrame(place);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, { passive: true, capture: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', hide, true); };
  }, [open, side]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!isValidElement(children)) return children as ReactNode;
  const p = children.props;
  const trigger = cloneElement(children, {
    'aria-describedby': cn(p['aria-describedby'], open && `${id}-tip`) || undefined,
    onPointerEnter: (e: React.PointerEvent) => { p.onPointerEnter?.(e); if (e.pointerType !== 'touch') show(e.currentTarget as HTMLElement); },
    onPointerLeave: (e: React.PointerEvent) => { p.onPointerLeave?.(e); hide(); },
    onFocus: (e: React.FocusEvent) => { p.onFocus?.(e); if ((e.target as HTMLElement).matches(':focus-visible')) show(e.currentTarget as HTMLElement); },
    onBlur: (e: React.FocusEvent) => { p.onBlur?.(e); hide(); },
  });
  return (
    <>
      {trigger}
      {open && typeof document !== 'undefined' && createPortal(
        <div ref={tip} id={`${id}-tip`} role="tooltip" className="gtip lg lg-frost lg-capsule" data-open={pos ? '' : undefined} style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}>
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
