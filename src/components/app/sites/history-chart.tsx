/**
 * Score history for one site. Each completed scan is a reading (a square marker that links to the scan); readings
 * are joined by straight lines, and a scan without a score (failed, blocked) BREAKS the line: the gap is shown, never
 * interpolated. A drop of 5 points or more between two readings is drawn as a slip in the critical colour.
 * Gridlines are the score bands (50, 70, 85). The lines are an SVG stretched to the box (non-scaling strokes);
 * markers and labels are HTML positioned in percentages, so they stay crisp at any width. A visually hidden table
 * carries the same data for screen readers.
 */
import Link from 'next/link';
import { scoreWord } from '@/components/ui/score';
import { cn } from '@/lib/cn';
import type { HistoryPoint } from '@/server/queries/overview';
import { formatDateTime, SCAN_STATUS_LABEL, shortDate } from '../format';

const DAY = 864e5;

export function ScoreHistoryChart({ history, now, className }: { history: HistoryPoint[]; now: number; className?: string }) {
  const times = history.map((h) => Date.parse(h.at));
  const first = times.length ? Math.min(...times) : now - 7 * DAY;
  // A site first scanned today gets a one-day axis in hours, not a week of empty baseline.
  const span = now - first < 0.8 * DAY ? DAY : Math.max(7 * DAY, (now - first) * 1.06);
  const hours = span === DAY;
  const tick = (t: number) => (hours ? new Date(t).toISOString().slice(11, 16) : shortDate(new Date(t).toISOString()));
  const scored = history.filter((h) => h.score !== null).length;
  const start = now - span;
  const x = (t: number) => ((t - start) / span) * 100;
  const y = (score: number) => 100 - score; // 0..100 in % of the plot height

  // Segments between consecutive readings; a null score ends the current run.
  const segs: Array<{ x1: number; y1: number; x2: number; y2: number; drop: boolean }> = [];
  let prev: { x: number; y: number; score: number } | null = null;
  for (const h of history) {
    if (h.score === null) { prev = null; continue; }
    const p = { x: x(Date.parse(h.at)), y: y(h.score), score: h.score };
    if (prev) segs.push({ x1: prev.x, y1: prev.y, x2: p.x, y2: p.y, drop: prev.score - h.score >= 5 });
    prev = p;
  }
  const lastScored = [...history].reverse().find((h) => h.score !== null);
  const ticks = [0, 0.25, 0.5, 0.75].map((f) => start + f * span);

  return (
    <figure className={cn('min-w-0', className)}>
      <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2">
        {/* y axis */}
        <div className="relative h-56 md:h-64" aria-hidden="true">
          {[100, 85, 70, 50, 0].map((v) => <span key={v} className="diag absolute right-0 -translate-y-1/2 text-ink-3" style={{ top: `${100 - v}%` }}>{v}</span>)}
        </div>
        <div className="relative h-56 md:h-64">
          <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
            {[85, 70, 50].map((v) => <line key={v} x1="0" x2="100" y1={100 - v} y2={100 - v} stroke="var(--grid-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
            <line x1="0" x2="100" y1="100" y2="100" stroke="var(--border-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <g className="trace-reveal">
              {segs.map((s, i) => (
                <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.drop ? 'var(--critical)' : 'var(--text)'} strokeWidth={s.drop ? 2 : 1.5} vectorEffect="non-scaling-stroke" />
              ))}
              {lastScored && x(Date.parse(lastScored.at)) < 99 && (
                <line x1={x(Date.parse(lastScored.at))} x2="100" y1={y(lastScored.score!)} y2={y(lastScored.score!)} stroke="var(--text-3)" strokeWidth="1" strokeDasharray="1 3" vectorEffect="non-scaling-stroke" />
              )}
              {history.filter((h) => h.score === null).map((h) => (
                <line key={h.scanId} x1={x(Date.parse(h.at))} x2={x(Date.parse(h.at))} y1="0" y2="100" stroke="var(--untested)" strokeWidth="1" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          </svg>
          {history.length === 0 && <p className="absolute inset-0 flex items-center justify-center text-sm text-ink-3">No completed scans yet.</p>}
          {history.map((h) => {
            const left = `${x(Date.parse(h.at))}%`;
            const label = `${formatDateTime(h.at)}: ${h.score === null ? `${SCAN_STATUS_LABEL[h.status] ?? h.status}, no score` : `${h.score}, ${scoreWord(h.score).toLowerCase()}`}. Open the scan.`;
            return h.score === null ? (
              <Link key={h.scanId} href={`/app/scans/${h.scanId}`} aria-label={label} title={label}
                className="app-chart-mark absolute bottom-0 flex size-6 -translate-x-1/2 translate-y-1/2 items-center justify-center" style={{ left }}>
                <span className="size-2 border border-dashed border-untested bg-bg" />
              </Link>
            ) : (
              <Link key={h.scanId} href={`/app/scans/${h.scanId}`} aria-label={label} title={label}
                className="app-chart-mark absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left, top: `${y(h.score)}%` }}>
                <span className="size-[7px] bg-ink" />
              </Link>
            );
          })}
        </div>
      </div>
      <div className="relative mt-2 ml-10 h-4" aria-hidden="true">
        {ticks.map((t, i) => <span key={i} className={cn('diag absolute text-ink-3', i > 0 && '-translate-x-1/2')} style={{ left: `${((t - start) / span) * 100}%` }}>{tick(t)}</span>)}
        <span className="diag absolute right-0 text-ink-3">now</span>
      </div>
      <figcaption className="mt-3 ml-10 flex flex-wrap gap-x-5 gap-y-1 text-2xs text-ink-3">
        <span className="flex items-center gap-1.5"><span className="size-[7px] bg-ink" />completed scan</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-[2px] w-4 bg-critical" />dropped 5 points or more</span>
        <span className="flex items-center gap-1.5"><span className="size-2 border border-dashed border-untested" />scan without a score (gap)</span>
        <span>Bands: 85 healthy, 70 needs attention, 50 at risk{hours ? '. Times in UTC' : ''}</span>
      </figcaption>
      {scored === 1 && <p className="mt-2 ml-10 text-xs text-ink-2">One reading so far. The line starts with the next scan; a weekly or daily schedule keeps it going.</p>}
      <table className="sr-only">
        <caption>Health score per scan, oldest first</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Score</th></tr></thead>
        <tbody>{history.map((h) => <tr key={h.scanId}><td>{formatDateTime(h.at)}</td><td>{h.score ?? `no score (${SCAN_STATUS_LABEL[h.status] ?? h.status})`}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
