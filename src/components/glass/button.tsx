'use client';
/**
 * GlassButton: a capsule of liquid glass that behaves like a physical control.
 *
 * - Light: the specular gathers toward the cursor as it approaches (proximity, not just hover) and a glint runs
 *   along the rim on the side facing it; on hover/focus one bead of light travels around the perimeter.
 * - Magnetic: the capsule leans toward the cursor on the `magnetic` spring (6 px; 10 px for `activate`).
 * - Press: the surface compresses toward the point of contact on the `press` spring (one rebound), its
 *   thickness shadow deepens and the rim dims; on release a ring of light ripples out from that point and the
 *   stage receives `ui:ripple` (activate 1.4, primary 0.8).
 * - Status: `loading` (label fades, width kept, a travelling light runs inside and around: indeterminate, never
 *   a percentage), `success` (emerald rim closes around the capsule, a check draws, 1.1 s), `error` (a 3 px
 *   two-step shake, critical rim, 1.3 s). The parent owns the status and the message text; pass `statusText` to
 *   announce it to screen readers.
 * Variants: `activate` (turquoise glass: THE scan action, one per view), `primary` (pearl glass in Nocturne,
 * smoked glass in Pearl), `secondary` (regular glass with refraction), `ghost`, `danger`.
 * Renders a <button>, or a Next <Link> when `href` is given. Reduced motion: no pull, no ripple, presses snap.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type Ref } from 'react';
import { emitStageEvent } from '@/components/stage/bus';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { glass } from './engine/controller';
import { announce, mergeRefs, useGlass, useIsoLayoutEffect } from './hooks';

export type GlassButtonVariant = 'activate' | 'primary' | 'secondary' | 'ghost' | 'danger';
export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl';
export type GlassButtonStatus = 'idle' | 'loading' | 'success' | 'error';

interface OwnProps {
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  /** Leading / trailing icon (16-18 px). Trailing icons nudge 2 px on hover. */
  icon?: ReactNode;
  iconRight?: ReactNode;
  /** Square/round icon-only button. Requires aria-label. */
  iconOnly?: boolean;
  status?: GlassButtonStatus;
  /** Shorthand for status="loading" (compatible with ui/Button). */
  loading?: boolean;
  /** Announced (polite; errors assertive) when the status changes to success or error. */
  statusText?: string;
  /** Magnetic travel in px; true = variant default (activate 10, primary 6), false/0 = off. */
  magnetic?: boolean | number;
  /** Stage ripple strength on release; true = variant default. */
  ripple?: boolean | number;
  /** Refraction for the glass body (secondary/ghost only). Default true for secondary. */
  refract?: boolean;
}

type ButtonProps = OwnProps & Omit<ComponentProps<'button'>, 'ref'> & { href?: undefined; ref?: Ref<HTMLButtonElement> };
type LinkProps = OwnProps & Omit<ComponentProps<typeof Link>, 'ref'> & { href: ComponentProps<typeof Link>['href']; ref?: Ref<HTMLAnchorElement>; disabled?: boolean };

export function GlassButton(props: ButtonProps | LinkProps) {
  const {
    variant = 'secondary', size = 'lg', icon, iconRight, iconOnly = false, status: statusProp, loading, statusText,
    magnetic = true, ripple = true, refract, className, children, ref, ...rest
  } = props as OwnProps & { className?: string; children?: ReactNode; ref?: Ref<HTMLElement>; [k: string]: unknown };
  const reduced = useReducedMotion();
  const el = useRef<HTMLElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const rim = useRef<SVGSVGElement>(null);
  const ripples = useRef<HTMLSpanElement>(null);
  const pressPoint = useRef<{ x: number; y: number } | null>(null);
  const [pressed, setPressed] = useState(false);

  const status: GlassButtonStatus = loading ? 'loading' : statusProp ?? 'idle';
  const [phase, setPhase] = useState<GlassButtonStatus>(status);
  useEffect(() => {
    setPhase(status);
    if (status === 'success' || status === 'error') {
      if (statusText) announce(statusText, status === 'error' ? 'assertive' : 'polite');
      const t = window.setTimeout(() => setPhase('idle'), status === 'success' ? 1100 : 1300);
      return () => window.clearTimeout(t);
    }
  }, [status, statusText]);

  const magnetPx = magnetic === false ? 0 : typeof magnetic === 'number' ? magnetic : variant === 'activate' ? 10 : variant === 'primary' ? 6 : 0;
  const rippleStrength = ripple === false ? 0 : typeof ripple === 'number' ? ripple : variant === 'activate' ? 1.4 : variant === 'primary' ? 0.8 : 0;
  const wantsRefract = refract ?? variant === 'secondary';
  useGlass(el, {
    track: { magnetic: magnetPx, radius: variant === 'activate' ? 160 : 90, rest: { x: 50, y: -35 } },
    refract: wantsRefract && (variant === 'secondary' || variant === 'ghost') ? { priority: variant === 'secondary' ? 3 : 1, bezel: 16, magnify: 0.05, dispersion: 0.08, profile: 2.2 } : false,
    refractRef: body,
  }, `${variant}:${magnetPx}:${wantsRefract}`);

  // Perimeter light geometry follows the real size (no viewBox stretching).
  useIsoLayoutEffect(() => {
    const host = el.current, svg = rim.current;
    if (!host || !svg) return;
    const place = () => {
      const w = host.offsetWidth, h = host.offsetHeight;
      if (!w || !h) return;
      const r = parseFloat(getComputedStyle(host).borderTopLeftRadius) || h / 2;
      for (const rect of Array.from(svg.querySelectorAll('rect'))) {
        rect.setAttribute('x', '0.75'); rect.setAttribute('y', '0.75');
        rect.setAttribute('width', String(Math.max(0, w - 1.5))); rect.setAttribute('height', String(Math.max(0, h - 1.5)));
        const rr = String(Math.min(r, h / 2, w / 2));
        rect.setAttribute('rx', rr); rect.setAttribute('ry', rr);
      }
    };
    place();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    ro?.observe(host);
    return () => ro?.disconnect();
  }, []);

  const busy = phase === 'loading';
  const disabled = Boolean((rest as { disabled?: boolean }).disabled);

  const release = (fire: boolean) => {
    const host = el.current;
    if (!host) return;
    glass.press(host, false);
    setPressed(false);
    const p = pressPoint.current;
    pressPoint.current = null;
    if (!fire || reduced || busy || disabled) return;
    const r = host.getBoundingClientRect();
    const x = p ? p.x : r.left + r.width / 2, y = p ? p.y : r.top + r.height / 2;
    const layer = ripples.current;
    if (layer) {
      const lx = x - r.left, ly = y - r.top;
      const reach = Math.max(Math.hypot(lx, ly), Math.hypot(r.width - lx, ly), Math.hypot(lx, r.height - ly), Math.hypot(r.width - lx, r.height - ly));
      const dot = document.createElement('span');
      dot.className = 'gbtn-ripple';
      dot.style.left = `${lx}px`; dot.style.top = `${ly}px`;
      dot.style.setProperty('--gb-ripple-scale', String(((reach / 8) * 1.15).toFixed(2)));
      dot.addEventListener('animationend', () => dot.remove(), { once: true });
      layer.appendChild(dot);
    }
    if (rippleStrength > 0) emitStageEvent('ui:ripple', { x, y, strength: rippleStrength, tone: variant === 'danger' ? 'critical' : 'accent' });
  };

  const handlers = {
    onPointerDown: (e: RPointerEvent<HTMLElement>) => {
      (rest as { onPointerDown?: (e: RPointerEvent<HTMLElement>) => void }).onPointerDown?.(e);
      if (e.button !== 0 || busy || disabled || !el.current) return;
      pressPoint.current = { x: e.clientX, y: e.clientY };
      glass.press(el.current, true, pressPoint.current);
      setPressed(true);
    },
    onPointerUp: (e: RPointerEvent<HTMLElement>) => { (rest as { onPointerUp?: (e: RPointerEvent<HTMLElement>) => void }).onPointerUp?.(e); if (pressPoint.current) release(true); },
    onPointerLeave: (e: RPointerEvent<HTMLElement>) => { (rest as { onPointerLeave?: (e: RPointerEvent<HTMLElement>) => void }).onPointerLeave?.(e); if (pressPoint.current) release(false); },
    onPointerCancel: () => { if (pressPoint.current) release(false); },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      (rest as { onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void }).onKeyDown?.(e);
      if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !busy && !disabled && el.current) { glass.press(el.current, true); setPressed(true); }
    },
    onKeyUp: (e: KeyboardEvent<HTMLElement>) => {
      (rest as { onKeyUp?: (e: KeyboardEvent<HTMLElement>) => void }).onKeyUp?.(e);
      if ((e.key === 'Enter' || e.key === ' ') && pressed) release(true);
    },
    onBlur: (e: React.FocusEvent<HTMLElement>) => { (rest as { onBlur?: (e: React.FocusEvent<HTMLElement>) => void }).onBlur?.(e); if (pressed) release(false); },
  };

  const classes = cn('gbtn', `gbtn-${variant}`, `gbtn-${size}`, iconOnly && 'gbtn-icon', className);
  const inner = (
    <>
      {variant === 'activate' && <span className="gbtn-halo" aria-hidden="true" />}
      <span ref={body} className="gbtn-body" aria-hidden="true" />
      <span ref={ripples} className="gbtn-ripples" aria-hidden="true" />
      <svg ref={rim} className="gbtn-rim" aria-hidden="true" focusable="false">
        <rect className="gb-glow" pathLength={100} />
        <rect className="gb-core" pathLength={100} />
      </svg>
      <span className="gbtn-label">
        {icon && <span data-gb-icon="left" className="inline-flex" aria-hidden="true">{icon}</span>}
        {children}
        {iconRight && <span data-gb-icon="right" className="inline-flex" aria-hidden="true">{iconRight}</span>}
      </span>
      <span className="gbtn-status" aria-hidden="true">
        <span className="gb-track" />
        <svg className="gb-mark gb-ok" viewBox="0 0 20 20" fill="none"><path d="M5 10.5l3.2 3.2L15 7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" pathLength={1} /></svg>
      </span>
    </>
  );
  const common = {
    className: classes,
    'data-phase': phase,
    'data-pressed': pressed ? '' : undefined,
    'data-lg-live': '',
    'aria-busy': busy || undefined,
    ...handlers,
  };

  if ('href' in props && props.href !== undefined) {
    const { href, disabled: linkDisabled, ...linkRest } = rest as unknown as LinkProps;
    return (
      <Link
        {...(linkRest as Omit<LinkProps, 'href'>)}
        {...common}
        href={href}
        ref={mergeRefs(el as React.RefObject<HTMLAnchorElement | null>, ref as Ref<HTMLAnchorElement>)}
        aria-disabled={linkDisabled || undefined}
        tabIndex={linkDisabled ? -1 : (linkRest as { tabIndex?: number }).tabIndex}
        onClick={(e) => { if (linkDisabled || busy) { e.preventDefault(); return; } (linkRest as { onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void }).onClick?.(e); }}
      >
        {inner}
      </Link>
    );
  }
  const btnRest = rest as Omit<ButtonProps, keyof OwnProps>;
  return (
    <button
      {...btnRest}
      {...common}
      ref={mergeRefs(el as React.RefObject<HTMLButtonElement | null>, ref as Ref<HTMLButtonElement>)}
      type={btnRest.type ?? 'button'}
      // Busy keeps focus (no `disabled`), but ignores activation.
      aria-disabled={busy || undefined}
      onClick={(e) => { if (busy) { e.preventDefault(); return; } btnRest.onClick?.(e); }}
    >
      {inner}
    </button>
  );
}
