import { cn } from '@/lib/cn';

export function scoreTone(score: number | null): 'pass' | 'medium' | 'high' | 'critical' | 'untested' {
  if (score === null) return 'untested';
  if (score >= 85) return 'pass';
  if (score >= 70) return 'medium';
  if (score >= 50) return 'high';
  return 'critical';
}
export function scoreWord(score: number | null): string {
  return { pass: 'Healthy', medium: 'Needs attention', high: 'At risk', critical: 'Failing customers', untested: 'Not enough data' }[scoreTone(score)];
}
const stroke = { pass: 'stroke-pass', medium: 'stroke-medium', high: 'stroke-high', critical: 'stroke-critical', untested: 'stroke-untested' };

/**
 * Health score dial: a 270° gauge with tick marks, like an instrument. A null score renders a dashed
 * track and an em dash — missing data is never drawn as a pass or a fail.
 */
export function ScoreDial({ score, size = 132, label = 'Health', className }: { score: number | null; size?: number; label?: string; className?: string }) {
  const r = 52, c = 2 * Math.PI * r, arc = c * 0.75;
  const tone = scoreTone(score);
  const filled = score === null ? 0 : (Math.max(0, Math.min(100, score)) / 100) * arc;
  return (
    <div className={cn('relative inline-flex items-center justify-center', className)} style={{ width: size, height: size }} role="img" aria-label={score === null ? `${label}: not enough data` : `${label}: ${score} out of 100`}>
      <svg viewBox="0 0 120 120" width={size} height={size} className="-rotate-[225deg]">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="6" strokeLinecap="butt" className="stroke-surface-3" strokeDasharray={score === null ? '2 5' : `${arc} ${c}`} />
        {score !== null && (
          <circle cx="60" cy="60" r={r} fill="none" strokeWidth="6" strokeLinecap="butt" className={cn(stroke[tone], 'transition-[stroke-dasharray] duration-700 ease-out')} strokeDasharray={`${filled} ${c}`} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-[2rem] font-semibold leading-none tracking-[-0.04em] text-ink" style={{ fontSize: size * 0.27 }}>{score === null ? '—' : score}</span>
        <span className="eyebrow mt-1">{score === null ? 'no score' : '/ 100'}</span>
      </div>
    </div>
  );
}

/** Tiny trend line for tables and stat tiles. `values` oldest → newest; nulls are gaps. */
export function Sparkline({ values, width = 96, height = 28, className }: { values: Array<number | null>; width?: number; height?: number; className?: string }) {
  const pts = values.map((v, i) => (v === null ? null : { x: values.length === 1 ? width / 2 : (i / (values.length - 1)) * (width - 4) + 2, y: height - 3 - (v / 100) * (height - 6) }));
  const segs: string[] = []; let cur = '';
  for (const p of pts) { if (!p) { if (cur) segs.push(cur); cur = ''; } else cur += `${cur ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }
  if (cur) segs.push(cur);
  const last = [...pts].reverse().find(Boolean);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn('text-ink-2', className)} aria-hidden="true">
      {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />)}
      {last && <circle cx={last.x} cy={last.y} r="2.25" className="fill-ink" />}
    </svg>
  );
}
