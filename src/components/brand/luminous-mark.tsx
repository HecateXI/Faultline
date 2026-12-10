import { useId } from 'react';
import { cn } from '@/lib/cn';
import { RIBBON_CENTRELINE, SYMBOL, SYMBOL_PATHS } from './symbol-geometry';

/**
 * The large, luminous Nullora mark (hero moments, the closing scene, the style guide, app icons).
 * Pure SVG, server-rendered, theme-aware (colours from --aurora-* and the .lmk tokens in globals.css):
 *   - the ring is glass: a translucent body lit from the top left, a specular rim, a darker inner edge and a
 *     thin spectral dispersion where the light exits (lower right);
 *   - the ribbon is light: the aurora gradient, a soft glow behind it, and a pulse travelling along its
 *     centreline (CSS; still under reduced motion).
 * Use from 48 px up; below that use <LogoMark/>. Decorative: aria-hidden unless `title` is given.
 */
export function LuminousMark({ size = 240, className, title, animate = true }: { size?: number; className?: string; title?: string; animate?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const p = SYMBOL_PATHS.regular;
  const { cx, cy, r, stroke } = SYMBOL.regular.ring;
  const ro = r + stroke / 2, ri = r - stroke / 2;
  const ids = { body: `${id}b`, rim: `${id}m`, disp: `${id}d`, rib: `${id}r`, glow: `${id}g`, clip: `${id}c`, inner: `${id}i` };
  return (
    <svg
      width={size} height={size} viewBox="-4 -4 40 40" className={cn('lmk', animate && 'lmk-animate', className)}
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={ids.body} x1="6" y1="5" x2="26" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--lmk-hi)', stopOpacity: 0.95 }} />
          <stop offset="0.45" style={{ stopColor: 'var(--lmk-mid)', stopOpacity: 0.55 }} />
          <stop offset="1" style={{ stopColor: 'var(--lmk-lo)', stopOpacity: 0.9 }} />
        </linearGradient>
        <linearGradient id={ids.rim} x1="8" y1="6" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0.15" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ids.inner} x1="24" y1="24" x2="10" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--lmk-hi)', stopOpacity: 0.8 }} />
          <stop offset="0.5" style={{ stopColor: 'var(--lmk-lo)', stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={ids.disp} x1="18" y1="28" x2="29" y2="17" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--aurora-iris)' }} />
          <stop offset="0.35" style={{ stopColor: 'var(--aurora-c)' }} />
          <stop offset="0.7" style={{ stopColor: 'var(--aurora-a)' }} />
          <stop offset="1" style={{ stopColor: 'var(--aurora-b)' }} />
        </linearGradient>
        <linearGradient id={ids.rib} x1="3" y1="26" x2="29" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--aurora-b)' }} />
          <stop offset="0.5" style={{ stopColor: 'var(--aurora-a)' }} />
          <stop offset="0.82" style={{ stopColor: 'var(--aurora-d)' }} />
          <stop offset="1" style={{ stopColor: 'var(--aurora-c)' }} />
        </linearGradient>
        <filter id={ids.glow} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4" /></filter>
        <clipPath id={ids.clip}><path d={p.ring} /></clipPath>
      </defs>
      {/* Ring: glass body, rim light, inner edge, dispersion (all clipped to the cut ring) */}
      <path d={p.ring} fill={`url(#${ids.body})`} />
      <g clipPath={`url(#${ids.clip})`} fill="none">
        <circle cx={cx} cy={cy} r={ro - 0.18} stroke={`url(#${ids.rim})`} strokeWidth="0.45" />
        <circle cx={cx} cy={cy} r={ri + 0.2} stroke={`url(#${ids.inner})`} strokeWidth="0.5" />
        <circle cx={cx} cy={cy} r={ro - 0.25} stroke={`url(#${ids.disp})`} strokeWidth="0.5" className="lmk-disp" />
      </g>
      {/* Ribbon: glow, body, travelling light */}
      <path d={p.ribbon} fill={`url(#${ids.rib})`} filter={`url(#${ids.glow})`} className="lmk-glow" />
      <path d={p.ribbon} fill={`url(#${ids.rib})`} />
      <path d={RIBBON_CENTRELINE} pathLength={1} fill="none" stroke="#fff" strokeWidth="0.55" strokeLinecap="round" className="lmk-pulse" />
    </svg>
  );
}
