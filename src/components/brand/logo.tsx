import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';

/**
 * The mark: three strata (lines of a page, layers of rock) cut by one fault; the right side has slipped.
 * States (CSS-driven, server-safe, reduced-motion safe; styles in globals.css under ".logo-mark"):
 * - idle      the right block has slipped 4.5 units down the fault. Inside an element with class `group`, hovering the group re-aligns it.
 * - aligned   the strata line up (order restored). Same as the hover state.
 * - scanning  aligned, and a beam sweeps across the mark (loops; static under reduced motion).
 * - found     the fault opens further and the crack lights in Beam cyan.
 * Monochrome via currentColor; the beam and crack use the accent.
 */
export type LogoState = 'idle' | 'aligned' | 'scanning' | 'found';

/* 32-unit grid. Strata 4.5 high on a 9.25 pitch; the fault runs from (20.5, 0) to (12.5, 32), gap 2.2.
   The right block slips ALONG the fault plane (dx = -dy / 4), so the gap never changes width. */
const LEFT = ['2.5,2 18.9,2 17.775,6.5 2.5,6.5', '2.5,11.25 16.587,11.25 15.462,15.75 2.5,15.75', '2.5,20.5 14.275,20.5 13.15,25 2.5,25'];
const RIGHT = ['21.1,2 29.5,2 29.5,6.5 19.975,6.5', '18.788,11.25 29.5,11.25 29.5,15.75 17.663,15.75', '16.475,20.5 29.5,20.5 29.5,25 15.35,25'];

export function LogoMark({ size = 20, className, state = 'idle', title }: { size?: number; className?: string; state?: LogoState; title?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 32 32" fill="currentColor" data-state={state}
      className={cn('logo-mark shrink-0', className)}
      aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <g className="lm-l">{LEFT.map((p) => <polygon key={p} points={p} />)}</g>
      <g className="lm-r">{RIGHT.map((p) => <polygon key={p} points={p} />)}</g>
      <path className="lm-crack" d="M20.5 0 12.5 32" fill="none" stroke="var(--accent)" strokeWidth="1.25" />
      <rect className="lm-beam" x="-1.5" y="0" width="1.5" height="32" fill="var(--accent)" />
    </svg>
  );
}

/**
 * Lockup: mark + wordmark (Archivo Expanded). The name always comes from BRAND.name (it is a codename).
 * Put it inside a link with class `group` to get the hover re-alignment.
 */
export function Logo({ className, size = 20, state = 'idle', wordmark = true }: { className?: string; size?: number; state?: LogoState; wordmark?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark size={size} state={state} />
      {wordmark && (
        <span className="font-display text-[15px] leading-none font-[650] tracking-[-0.025em]" style={{ fontStretch: '118%', fontSize: Math.round(size * 0.8) }}>
          {BRAND.name}
        </span>
      )}
    </span>
  );
}
