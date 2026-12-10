import { useId } from 'react';

/**
 * The static aurora: server-rendered SVG behind the WebGL canvas. It is what every visitor sees first, what
 * no-JS / no-WebGL / static-tier visitors keep, and what shows through if the GPU context is lost. Colours
 * come from the --aurora-* variables, so it follows the theme and stays within the luminance budget
 * (curtain edges <= 14 % turquoise over obsidian; pale tints over pearl).
 * Curtains: a vertical gradient (bright lower edge -> violet -> nothing) masked by stretched fractal noise,
 * which reads as rays of light rather than coloured blobs.
 */
export function StagePoster({ className }: { className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const g = `${id}g`, r = `${id}r`, b = `${id}b`, e = `${id}e`, h = `${id}h`;
  return (
    <div className={className ?? 'stage-poster'}>
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--aurora-c)', stopOpacity: 0 }} />
            <stop offset="0.5" style={{ stopColor: 'var(--aurora-c)', stopOpacity: 0.32 }} />
            <stop offset="0.86" style={{ stopColor: 'var(--aurora-a)', stopOpacity: 0.85 }} />
            <stop offset="1" style={{ stopColor: 'var(--aurora-b)', stopOpacity: 1 }} />
          </linearGradient>
          <radialGradient id={h} cx="0.5" cy="1" r="0.75">
            <stop offset="0" style={{ stopColor: 'var(--aurora-b)', stopOpacity: 0.55 }} />
            <stop offset="1" style={{ stopColor: 'var(--aurora-b)', stopOpacity: 0 }} />
          </radialGradient>
          <filter id={r} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.016 0.0011" numOctaves="2" seed="7" result="n" />
            <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.4 -0.55" result="m" />
            <feComposite in="SourceGraphic" in2="m" operator="in" result="rays" />
            <feGaussianBlur in="rays" stdDeviation="6 14" result="soft" />
            <feGaussianBlur in="SourceGraphic" stdDeviation="22" result="base" />
            <feMerge><feMergeNode in="base" /><feMergeNode in="soft" /></feMerge>
          </filter>
          <filter id={b} x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="2.5" /></filter>
          <filter id={e} x="-5%" y="-50%" width="110%" height="200%"><feGaussianBlur stdDeviation="40" /></filter>
        </defs>
        <g className="sp-curtain" filter={`url(#${r})`}>
          <path style={{ opacity: 'var(--sp-o1, 0.16)' }} fill={`url(#${g})`} d="M-100 500C180 430 420 610 760 520S1260 380 1700 470L1700 40-100 120Z" />
          <path style={{ opacity: 'var(--sp-o2, 0.11)' }} fill={`url(#${g})`} d="M-100 360C260 300 560 440 920 350S1420 290 1700 330L1700-60-100-40Z" />
          <path style={{ opacity: 'var(--sp-o3, 0.08)' }} fill={`url(#${g})`} d="M-100 640C300 570 700 700 1040 610S1500 560 1700 600L1700 380-100 420Z" />
        </g>
        <g className="sp-curtain" filter={`url(#${b})`} fill="none" strokeLinecap="round" style={{ stroke: 'var(--aurora-d)' }}>
          <path style={{ opacity: 'var(--sp-edge, 0.16)' }} strokeWidth="2" d="M-100 500C180 430 420 610 760 520S1260 380 1700 470" />
          <path style={{ opacity: 'calc(var(--sp-edge, 0.16) * 0.6)' }} strokeWidth="1.5" d="M-100 360C260 300 560 440 920 350S1420 290 1700 330" />
        </g>
        <ellipse className="sp-curtain" cx="800" cy="1060" rx="1100" ry="300" fill={`url(#${h})`} filter={`url(#${e})`} style={{ opacity: 'var(--sp-o4, 0.22)' }} />
      </svg>
    </div>
  );
}
