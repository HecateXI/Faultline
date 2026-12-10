import { useId } from 'react';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { RIBBON_CENTRELINE, SYMBOL_PATHS } from './symbol-geometry';

/**
 * The Nullora symbol: a ring of glass (the null, the lens, the instrument) crossed by one aurora ribbon (the
 * light that reveals). The ribbon passes in front of the ring and the ring is cut where it passes, so at 16 px
 * it reads as a calm null glyph and at 400 px as a lit glass ring with a curtain of light through it.
 * Geometry (shared with the favicon, the poster and the particle engine): ./symbol-geometry.ts.
 *
 * States (CSS-driven, server-safe, reduced-motion safe; styles in globals.css under ".logo-mark"):
 * - idle      still. Inside an element with class `group`, hovering/focusing the group sends one pulse of
 *             light along the ribbon.
 * - aligned   one pulse of light along the ribbon (the old "re-aligned" state; kept for API compatibility).
 * - scanning  light loops along the ribbon and a sweep turns around the ring (static under reduced motion).
 * - found     a short arc of the ring turns critical and the ribbon dims: a disturbance in the field.
 * Tones: `aurora` (default; ribbon in the aurora gradient, ring in currentColor) or `mono` (all currentColor,
 * for print, embossing, single-colour contexts).
 */
export type LogoState = 'idle' | 'aligned' | 'scanning' | 'found';
export type LogoTone = 'aurora' | 'mono';

/** Arc of the ring that lights up in the found state (lower right, away from the ribbon cuts). */
const FAULT_ARC = 'M24.3 21.9A10.4 10.4 0 0 1 18.4 26.1';

export function LogoMark({ size = 20, className, state = 'idle', title, tone = 'aurora' }: { size?: number; className?: string; state?: LogoState; title?: string; tone?: LogoTone }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const small = size <= 24;
  const paths = small ? SYMBOL_PATHS.small : SYMBOL_PATHS.regular;
  const grad = `${uid}r`;
  const ribbonFill = tone === 'mono' ? 'currentColor' : `url(#${grad})`;
  return (
    <svg
      width={size} height={size} viewBox="0 0 32 32" fill="currentColor" data-state={state}
      className={cn('logo-mark shrink-0', className)}
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {tone === 'aurora' && (
        <defs>
          {/* Along the ribbon: emerald tail -> turquoise body -> violet tip. Stops in the theme's aurora inks. */}
          <linearGradient id={grad} x1="3" y1="26" x2="29" y2="6" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={{ stopColor: 'var(--logo-a, var(--aurora-b))' }} />
            <stop offset="0.55" style={{ stopColor: 'var(--logo-b, var(--accent))' }} />
            <stop offset="1" style={{ stopColor: 'var(--logo-c, var(--aurora-c))' }} />
          </linearGradient>
        </defs>
      )}
      <path className="lm-ring" d={paths.ring} />
      <path className="lm-sweep" d="M16 4.6A11.4 11.4 0 0 1 25.9 10.3" fill="none" stroke="var(--accent)" strokeWidth={small ? 2.6 : 1.6} strokeLinecap="round" opacity="0" />
      <path className="lm-ribbon" d={paths.ribbon} fill={ribbonFill} />
      <path className="lm-trace" d={RIBBON_CENTRELINE} pathLength={1} fill="none" stroke={tone === 'mono' ? 'var(--accent)' : '#fff'} strokeOpacity={tone === 'mono' ? 1 : 0.85} strokeWidth={small ? 1.6 : 1.1} strokeLinecap="round" />
      <path className="lm-fault" d={FAULT_ARC} fill="none" stroke="var(--critical)" strokeWidth={small ? 3.4 : 2.6} strokeLinecap="round" />
    </svg>
  );
}

/**
 * Lockup: mark + wordmark (Mona Sans, slightly expanded). The name always comes from BRAND.name.
 * Put it inside a link with class `group` to get the hover pulse.
 */
export function Logo({ className, size = 20, state = 'idle', wordmark = true, tone = 'aurora' }: { className?: string; size?: number; state?: LogoState; wordmark?: boolean; tone?: LogoTone }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark size={size} state={state} tone={tone} />
      {wordmark && (
        <span className="font-display leading-none tracking-[-0.03em]" style={{ fontStretch: '112%', fontWeight: 560, fontSize: Math.round(size * 0.82) }}>
          {BRAND.name}
        </span>
      )}
    </span>
  );
}
