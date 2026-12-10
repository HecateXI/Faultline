import { cn } from '@/lib/cn';

/**
 * A hairline rule with one fault: the line breaks at `at` (0-1 of the width) and continues `slip` px lower.
 * The crack itself is a short slanted segment. With `animate`, the crack draws as it scrolls into view
 * (CSS scroll-driven animation where supported; static elsewhere and under reduced motion). Zero JS.
 * Use between acts or major sections, at most once per screen. Decorative by default.
 */
export function FractureDivider({ at = 0.62, slip = 4, tone = 'line', animate = false, className, decorative = true }: {
  at?: number; slip?: number; tone?: 'line' | 'strong' | 'ink' | 'accent' | 'critical'; animate?: boolean; className?: string; decorative?: boolean;
}) {
  const color = { line: 'var(--border)', strong: 'var(--border-strong)', ink: 'var(--text)', accent: 'var(--accent)', critical: 'var(--critical)' }[tone];
  const crackColor = tone === 'line' || tone === 'strong' ? 'var(--text-3)' : color;
  const a = Math.max(0.05, Math.min(0.95, at));
  const w = 22 + slip * 3;
  return (
    <div
      role={decorative ? undefined : 'separator'} aria-hidden={decorative || undefined}
      data-animate={animate || undefined}
      className={cn('fracture-divider flex w-full items-start', className)} style={{ height: slip + 1 }}
    >
      <span className="block h-px" style={{ flex: `${a} 1 0%`, background: color }} />
      <svg width={w} height={slip + 1} viewBox={`0 0 ${w} ${slip + 1}`} className="block shrink-0 overflow-visible" aria-hidden="true">
        <path className="fd-crack" d={`M0 0.5 H${w * 0.34} L${w * 0.5} ${slip * 0.35 + 0.5} L${w * 0.56} ${slip * 0.3 + 0.5} L${w * 0.66} ${slip + 0.5} H${w}`} pathLength={1} fill="none" stroke={crackColor} strokeWidth="1" />
      </svg>
      <span className="block h-px" style={{ flex: `${1 - a} 1 0%`, background: color, marginTop: slip }} />
    </div>
  );
}
