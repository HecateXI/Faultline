'use client';
/**
 * Dialog and Sheet on the native <dialog> element: top layer, the page becomes inert, Escape closes (the
 * `cancel` event), focus moves in and returns to the trigger. The glass surface stretches out of the element
 * that opened it (`morphFrom`), the backdrop dims to the theme's scrim with a 6 px blur, page scroll is locked.
 * `side="bottom"` = a sheet rising from the bottom edge (phones); `side="right"` = a side sheet.
 * Material: frost by default; use smoke over busy scenes.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconClose } from '@/components/icons';
import { cn } from '@/lib/cn';
import { GlassButton } from './button';
import { useGlass } from './hooks';
import { morphFrom } from './panel';
import type { GlassMaterial } from './surface';

export function Dialog({ open, onOpenChange, title, description, children, side = 'center', material = 'frost', className, footer, origin }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: 'center' | 'bottom' | 'right';
  material?: GlassMaterial;
  className?: string;
  /** Element to grow out of (default: the element focused when the dialog opened). */
  origin?: HTMLElement | null;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closing = useRef(false);
  useGlass(surface, { track: { radius: 80 }, refract: open ? { priority: 8, bezel: 24, magnify: 0.015, dispersion: 0.08 } : false }, open);

  useEffect(() => {
    const d = ref.current, s = surface.current;
    if (!d || !s) return;
    if (open && !d.open) {
      opener.current = origin ?? (document.activeElement as HTMLElement | null);
      closing.current = false;
      d.showModal();
      const root = document.documentElement;
      const gap = window.innerWidth - root.clientWidth;
      root.style.overflow = 'hidden';
      if (gap > 0) document.body.style.paddingRight = `${gap}px`;
      requestAnimationFrame(() => d.setAttribute('data-shown', ''));
      const from = opener.current && opener.current !== document.body ? opener.current.getBoundingClientRect() : null;
      if (from && side === 'center') morphFrom(s, content.current, from, { radiusTo: 30 });
      else s.animate([{ transform: side === 'right' ? 'translateX(24px)' : 'translateY(32px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    } else if (!open && d.open && !closing.current) {
      closing.current = true;
      d.removeAttribute('data-shown');
      const finish = () => {
        d.close();
        document.documentElement.style.overflow = '';
        document.body.style.paddingRight = '';
        opener.current?.focus?.({ preventScroll: true });
      };
      const from = opener.current?.isConnected ? opener.current.getBoundingClientRect() : null;
      if (from && side === 'center') morphFrom(s, content.current, from, { reverse: true, radiusTo: 30 }).then(finish);
      else s.animate([{ opacity: 1 }, { opacity: 0, transform: side === 'right' ? 'translateX(16px)' : 'translateY(20px)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.then(finish, finish);
    }
  }, [open, side, origin]);

  useEffect(() => () => { document.documentElement.style.overflow = ''; document.body.style.paddingRight = ''; }, []);

  return (
    <dialog
      ref={ref}
      className="gdialog"
      data-side={side === 'center' ? undefined : side}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      onCancel={(e) => { e.preventDefault(); onOpenChange(false); }}
      onClick={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}
    >
      <div ref={surface} className={cn('lg', `lg-${material}`, 'lg-round gdialog-surface', className)} data-lg-live="">
        <div ref={content}>
          <h2 id={`${id}-title`} className="display-s pr-12 text-ink">{title}</h2>
          {description && <p id={`${id}-desc`} className="mt-2 text-md text-ink-2">{description}</p>}
          {children && <div className="mt-5">{children}</div>}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
        </div>
        <GlassButton variant="ghost" size="md" iconOnly aria-label="Close" className="gdialog-close" onClick={() => onOpenChange(false)}>
          <IconClose size={18} />
        </GlassButton>
      </div>
    </dialog>
  );
}
