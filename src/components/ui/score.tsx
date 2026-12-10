import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type ScoreTone = 'pass' | 'medium' | 'high' | 'critical' | 'untested';

export function scoreTone(score: number | null): ScoreTone {
  if (score === null) return 'untested';
  if (score >= 85) return 'pass';
  if (score >= 70) return 'medium';
  if (score >= 50) return 'high';
  return 'critical';
}
export function scoreWord(score: number | null): string {
  return { pass: 'Healthy', medium: 'Needs attention', high: 'At risk', critical: 'Failing customers', untested: 'Not enough data' }[scoreTone(score)];
}
const toneVar: Record<ScoreTone, string> = { pass: 'var(--pass)', medium: 'var(--medium)', high: 'var(--high)', critical: 'var(--critical)', untested: 'var(--untested)' };
/** Band thresholds drawn as long ticks on every instrument (they are the scoreWord boundaries). */
const BANDS = [0, 50, 70, 85, 100];

const polar = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  // Rounded so server and client render identical attributes (floating point differs across engines).
  return [Math.round((60 + r * Math.cos(a)) * 1000) / 1000, Math.round((60 + r * Math.sin(a)) * 1000) / 1000] as const;
};

/**
 * Health score as a diagnostic instrument: 51 ticks over a 270-degree scale, filled up to the score in the
 * band colour, long ticks at the band thresholds (50, 70, 85), and a pointer at the reading.
 * A null score renders a sparse, dashed scale and an em dash: missing data is never drawn as pass or fail.
 * Server-safe. Pass `numeral` (e.g. <AnimatedNumber value={score} from={0} />) to animate the figure.
 */
export function ScoreDial({ score, size = 132, label = 'Health', className, numeral, showWord = false }: { score: number | null; size?: number; label?: string; className?: string; numeral?: ReactNode; showWord?: boolean }) {
  const tone = scoreTone(score);
  const v = score === null ? null : Math.max(0, Math.min(100, Math.round(score)));
  const start = 135, sweep = 270;
  // Fewer ticks on small instruments so the scale stays legible.
  const step = size < 96 ? 5 : 2;
  const ticks = Array.from({ length: 100 / step + 1 }, (_, i) => i * step);
  const reading = v === null ? null : start + (v / 100) * sweep;
  const dial = (
    <div
      className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}
      role="img" aria-label={v === null ? `${label}: not enough data` : `${label}: ${v} out of 100, ${scoreWord(v).toLowerCase()}`}
    >
      <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" className="absolute inset-0">
        {ticks.map((t) => {
          const deg = start + (t / 100) * sweep;
          const band = BANDS.includes(t);
          const [x1, y1] = polar(deg, band ? 40.5 : 44.5);
          const [x2, y2] = polar(deg, 51);
          const on = v !== null && t <= v;
          if (v === null && t % (step * 2) !== 0) return null;
          return (
            <line
              key={t} x1={x1} y1={y1} x2={x2} y2={y2}
              stroke={on ? toneVar[tone] : 'var(--border-strong)'} strokeWidth={band ? 1.6 : size < 96 ? 1.6 : 1.15}
              strokeDasharray={v === null ? '1.5 1.5' : undefined} strokeLinecap="butt"
            />
          );
        })}
        {/* bezel: a steel hairline, open at the bottom like the scale */}
        <path d={`M${polar(start, 56).join(' ')} A56 56 0 1 1 ${polar(start + sweep, 56).join(' ')}`} fill="none" stroke="var(--border-strong)" strokeWidth="0.75" />
        {reading !== null && (() => {
          // The reading: a graphite needle across the scale, with a short tail past the bezel.
          const [x1, y1] = polar(reading, 37);
          const [x2, y2] = polar(reading, 58.5);
          return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--text)" strokeWidth="1.75" strokeLinecap="butt" />;
        })()}
      </svg>
      <div className="relative flex flex-col items-center justify-center pt-[4%]">
        <span className="numeral leading-none text-ink" style={{ fontSize: size * 0.3 }}>{numeral ?? (v === null ? '—' : v)}</span>
        {size >= 80 && <span className="diag mt-1.5 text-ink-3" style={{ fontSize: Math.max(10, Math.round(size * 0.075)) }}>{v === null ? 'no score' : '/100'}</span>}
      </div>
    </div>
  );
  if (!showWord) return <div className={cn('inline-flex', className)}>{dial}</div>;
  return (
    <div className={cn('inline-flex flex-col items-center', className)}>
      {dial}
      <span className="-mt-[6%] text-xs font-[560] text-ink-2" aria-hidden="true">{scoreWord(v)}</span>
    </div>
  );
}

/**
 * Category score as a measured track: label, value at the end, 3 px track filled in the band colour, band
 * thresholds as hairline ticks. Untested: dashed empty track and "not tested".
 */
export function ScoreMeter({ label, score, icon, className }: { label: ReactNode; score: number | null; icon?: ReactNode; className?: string }) {
  const tone = scoreTone(score);
  const v = score === null ? null : Math.max(0, Math.min(100, Math.round(score)));
  return (
    <div className={cn('py-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2 text-ink">{icon && <span className="text-ink-3">{icon}</span>}<span className="truncate">{label}</span></span>
        <span className={cn('tabular shrink-0', v === null ? 'diag text-ink-3' : 'font-[560] text-ink')}>{v === null ? 'not tested' : v}</span>
      </div>
      <div className="relative mt-1.5 h-[3px]" aria-hidden="true">
        {v === null
          ? <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-line-strong" />
          : <>
              <div className="absolute inset-0 bg-surface-3" />
              <div className="absolute inset-y-0 left-0" style={{ width: `${v}%`, background: toneVar[tone] }} />
              {[50, 70, 85].map((b) => <div key={b} className="absolute -top-[2px] -bottom-[2px] w-px bg-ink-3/45" style={{ left: `${b}%` }} />)}
            </>}
      </div>
    </div>
  );
}

/** Tiny trend line for tables and stat tiles. `values` oldest → newest; nulls are gaps (never interpolated). */
export function Sparkline({ values, width = 96, height = 28, className }: { values: Array<number | null>; width?: number; height?: number; className?: string }) {
  const pts = values.map((v, i) => (v === null ? null : { x: values.length === 1 ? width / 2 : (i / (values.length - 1)) * (width - 6) + 3, y: height - 3 - (Math.max(0, Math.min(100, v)) / 100) * (height - 6) }));
  const segs: string[] = []; let cur = '';
  for (const p of pts) { if (!p) { if (cur) segs.push(cur); cur = ''; } else cur += `${cur ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; }
  if (cur) segs.push(cur);
  const last = [...pts].reverse().find(Boolean);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn('text-ink-2', className)} aria-hidden="true">
      {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="miter" strokeLinecap="square" />)}
      {last && <rect x={last.x - 2} y={last.y - 2} width="4" height="4" className="fill-ink" />}
    </svg>
  );
}
