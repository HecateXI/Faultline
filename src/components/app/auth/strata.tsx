/**
 * The quiet brand visual of the sign-in pages: fine strata (lines of a page, layers of rock) cut by one fault,
 * the far side slipped by a stratum and a half, as in the mark. Static, server-rendered SVG (no JavaScript,
 * no WebGL). One beam crosses it once on load; under reduced motion it does not. Deterministic geometry, so
 * server and client markup are identical. Decorative: aria-hidden.
 */
import { cn } from '@/lib/cn';

const W = 800, H = 1000, PITCH = 11, SLIP = 16.5, GAP = 5;
const faultX = (y: number) => 548 - 0.27 * y;
// Small deterministic "noise" so the strata look drawn, not ruled.
const wobble = (i: number, x: number) => Math.sin(x * 0.011 + i * 1.7) * 1.1 + Math.sin(x * 0.0047 + i * 0.6) * 1.6;

function stratum(i: number, x0: number, x1: number, dy: number): string {
  const y = 6 + i * PITCH + dy;
  const pts: string[] = [];
  for (let x = x0; x <= x1; x += 40) pts.push(`${x.toFixed(1)} ${(y + wobble(i, x)).toFixed(2)}`);
  pts.push(`${x1.toFixed(1)} ${(y + wobble(i, x1)).toFixed(2)}`);
  return `M${pts.join('L')}`;
}

const LINES = Array.from({ length: Math.ceil(H / PITCH) + 2 }, (_, i) => i);

export function StrataVisual({ className, beam = true }: { className?: string; beam?: boolean }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={cn('auth-strata block size-full', className)} aria-hidden="true" focusable="false">
      <g fill="none" stroke="var(--text)" strokeLinecap="butt">
        {LINES.map((i) => {
          const y = 6 + i * PITCH;
          const fx = faultX(y);
          const strong = i % 7 === 3;
          const op = strong ? 0.34 : 0.13 + ((i * 37) % 9) / 90;
          return (
            <g key={i} strokeOpacity={op} strokeWidth={strong ? 1.1 : 0.75}>
              <path d={stratum(i, -10, fx - GAP, 0)} />
              <path d={stratum(i, fx + GAP + 0.27 * SLIP, W + 10, SLIP)} />
            </g>
          );
        })}
      </g>
      {/* the fault plane: a hairline in ink, with the beam-coloured crack where it opened */}
      <path d={`M${faultX(-10)} -10 L${faultX(H + 10)} ${H + 10}`} stroke="var(--text)" strokeOpacity="0.5" strokeWidth="0.75" fill="none" />
      <path d={`M${faultX(380)} 380 L${faultX(470) + 2} 470 L${faultX(520) - 1.5} 520 L${faultX(610)} 610`} stroke="var(--accent-text)" strokeWidth="1.5" fill="none" />
      {beam && <rect className="auth-beam" x="0" y="-2" width={W} height="1.5" fill="var(--accent)" />}
    </svg>
  );
}
