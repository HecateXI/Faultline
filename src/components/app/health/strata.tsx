/**
 * Health strata: one stratum per site, read like a seismograph. Each scan is a reading; the trace holds the last
 * reading until the next one and changes as a vertical step. A drop is drawn as a slip in the critical colour
 * (the fracture motif means "something got worse between two scans"). Scans without a score (failed, blocked,
 * not enough data) break the trace and leave a dashed gap: missing data is never drawn as a value. Before the
 * first scan the stratum is a dashed baseline (not monitored yet); after the last scan the hold continues to
 * "now" as a dotted line (last known reading, not a measurement).
 *
 * Server-rendered SVG; the traces reveal left to right once on load (CSS clip, none under reduced motion).
 * Each row is a link to the site; the SVG is aria-hidden and the row carries a text summary.
 */
import Link from 'next/link';
import { IconSeverity } from '@/components/icons';
import { scoreTone, scoreWord } from '@/components/ui/score';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import { plural, shortDate, timeAgo } from '../format';

export interface StratumSite {
  id: string; name: string; hostname: string; clientName?: string | null; lastScore: number | null;
  lastScan: { status: string; at: string } | null; running?: boolean;
  history: Array<{ at: string; score: number | null; status: string }>;
  open: Record<Severity, number>;
}

const H = 48, PAD = 6, VW = 1000;
const yOf = (score: number) => PAD + (1 - score / 100) * (H - PAD * 2);
const TONE_TEXT: Record<string, string> = { pass: 'text-pass', medium: 'text-medium', high: 'text-high', critical: 'text-critical', untested: 'text-untested' };
const SEVS: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const DAY = 864e5;

/**
 * Time window: from a little before the first reading to now, at least one day and at most 90 days. A workspace
 * that started monitoring today gets a one-day axis in hours rather than a week of empty baseline.
 */
export function windowFor(sites: StratumSite[], now: number): { start: number; end: number; first: number } {
  const first = Math.min(...sites.flatMap((s) => s.history.map((h) => Date.parse(h.at))), now);
  const age = now - first;
  const span = age < 0.8 * DAY ? DAY : Math.max(7 * DAY, Math.min(90 * DAY, age * 1.12));
  return { start: now - span, end: now, first };
}
const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);

function Trace({ site, win, index }: { site: StratumSite; win: { start: number; end: number }; index: number }) {
  const xOf = (t: number) => Math.max(0, Math.min(VW, ((t - win.start) / (win.end - win.start)) * VW));
  const pts = site.history.filter((h) => Date.parse(h.at) >= win.start).map((h) => ({ x: xOf(Date.parse(h.at)), score: h.score, status: h.status }));
  const segs: string[] = [];
  const slips: Array<{ x: number; y1: number; y2: number }> = [];
  const rises: Array<{ x: number; y1: number; y2: number }> = [];
  const gaps: number[] = [];
  const marks: Array<{ x: number; y: number }> = [];
  let cur = '';
  let prev: { x: number; y: number } | null = null;
  for (const p of pts) {
    if (p.score === null) { if (cur) segs.push(cur); cur = ''; prev = null; gaps.push(p.x); continue; }
    const y = yOf(p.score);
    if (!prev) cur = `M${p.x.toFixed(1)} ${y.toFixed(1)}`;
    else {
      cur += `L${p.x.toFixed(1)} ${prev.y.toFixed(1)}`;
      if (y - prev.y > 0.5) slips.push({ x: p.x, y1: prev.y, y2: y });
      else if (prev.y - y > 0.5) rises.push({ x: p.x, y1: prev.y, y2: y });
      cur += `M${p.x.toFixed(1)} ${y.toFixed(1)}`;
    }
    marks.push({ x: p.x, y });
    prev = { x: p.x, y };
  }
  if (cur) segs.push(cur);
  const firstX = pts[0]?.x ?? VW;
  const last = pts[pts.length - 1];
  const holdFrom = last && last.score !== null ? { x: last.x, y: yOf(last.score) } : null;
  const delay = `${Math.min(index, 7) * 50}ms`;
  return (
    <svg viewBox={`0 0 ${VW} ${H}`} preserveAspectRatio="none" className="block h-12 w-full overflow-visible" aria-hidden="true" focusable="false">
      {/* 85 = healthy threshold */}
      <line x1="0" x2={VW} y1={yOf(85)} y2={yOf(85)} stroke="var(--grid-line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2={VW} y1={H - 0.5} y2={H - 0.5} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      {/* not monitored yet */}
      {firstX > 2 && <line x1="0" x2={firstX} y1={H / 2} y2={H / 2} stroke="var(--untested)" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />}
      <g className="trace-reveal" style={{ ['--d' as string]: delay }}>
        {gaps.map((x, i) => <line key={`g${i}`} x1={x} x2={x} y1={PAD} y2={H - PAD} stroke="var(--untested)" strokeWidth="1" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />)}
        {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        {rises.map((r, i) => <line key={`r${i}`} x1={r.x} x2={r.x} y1={r.y1} y2={r.y2} stroke="var(--text)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        {holdFrom && holdFrom.x < VW - 2 && <line x1={holdFrom.x} x2={VW} y1={holdFrom.y} y2={holdFrom.y} stroke="var(--text-3)" strokeWidth="1" strokeDasharray="1 3" vectorEffect="non-scaling-stroke" />}
        {marks.map((m, i) => <line key={`m${i}`} x1={m.x} x2={m.x} y1={m.y - 2} y2={m.y + 2} stroke="var(--text)" strokeWidth="4" vectorEffect="non-scaling-stroke" />)}
      </g>
      {slips.map((s, i) => (
        <g key={`s${i}`} className="slip-in" style={{ ['--d' as string]: delay }}>
          <line x1={s.x} x2={s.x} y1={s.y1} y2={s.y2} stroke="var(--critical)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </svg>
  );
}

function summary(site: StratumSite, now: number): string {
  const scored = site.history.filter((h) => h.score !== null);
  const counts = SEVS.filter((s) => site.open[s] > 0).map((s) => `${site.open[s]} ${s}`).join(', ');
  const score = site.lastScore === null ? 'no score yet' : `health ${site.lastScore} of 100, ${scoreWord(site.lastScore).toLowerCase()}`;
  const trend = scored.length > 1 ? `, previous reading ${scored[scored.length - 2].score}` : '';
  const last = site.lastScan ? `, last scan ${timeAgo(site.lastScan.at, now)}` : ', not scanned yet';
  return `${site.name}: ${score}${trend}${last}. ${counts ? `Open issues: ${counts}.` : 'No open issues.'}`;
}

export function HealthStrata({ sites, now }: { sites: StratumSite[]; now: number }) {
  const win = windowFor(sites, now);
  const days = Math.round((win.end - win.start) / DAY);
  const hours = win.end - win.start <= DAY;
  const tickLabel = (t: number) => (hours ? hhmm(t) : shortDate(new Date(t).toISOString()));
  const ticks = [0.25, 0.5, 0.75].map((f) => ({ f, t: win.start + f * (win.end - win.start) }));
  const young = sites.some((s) => s.history.length > 0) && now - win.first < 3 * DAY;
  return (
    <div>
      <div className="hidden grid-cols-[minmax(0,220px)_minmax(0,1fr)_150px] gap-6 border-b border-line-strong pb-1.5 md:grid" aria-hidden="true">
        <span className="text-2xs font-[560] text-ink-3">Site</span>
        <div className="relative h-4">
          <span className="diag absolute left-0 text-ink-3">{tickLabel(win.start)}</span>
          {ticks.map((t) => <span key={t.f} className="diag absolute -translate-x-1/2 text-ink-3" style={{ left: `${t.f * 100}%` }}>{tickLabel(t.t)}</span>)}
          <span className="diag absolute right-0 text-ink-3">now</span>
        </div>
        <span className="text-right text-2xs font-[560] text-ink-3">Health · open issues</span>
      </div>
      <p className="sr-only">Health of each site over the last {hours ? '24 hours' : `${days} days`}, one row per site.</p>
      <ol className="divide-y divide-line">
        {sites.map((s, i) => {
          const tone = scoreTone(s.lastScore);
          const failedLast = s.lastScan && s.lastScan.status !== 'completed' && s.lastScan.status !== 'queued' && s.lastScan.status !== 'running';
          return (
            <li key={s.id}>
              <Link href={`/app/sites/${s.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-3 transition-colors duration-(--dur-quick) hover:bg-surface-2/60 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_150px] md:py-2.5">
                <span className="sr-only">{summary(s, now)}</span>
                <span className="min-w-0" aria-hidden="true">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-[600] text-ink group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{s.name}</span>
                    {s.running && <span className="live-dot shrink-0" title="Scanning now" />}
                  </span>
                  <span className="diag block truncate text-ink-3">{s.clientName ? `${s.clientName} · ` : ''}{s.hostname}</span>
                </span>
                <span className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto" aria-hidden="true"><Trace site={s} win={win} index={i} /></span>
                <span className="col-start-2 row-start-1 flex items-center justify-end gap-3 md:col-start-auto md:row-start-auto" aria-hidden="true">
                  <span className="flex flex-col items-end gap-0.5">
                    <span className="flex items-center gap-1">
                      {SEVS.filter((sv) => s.open[sv] > 0).slice(0, 3).map((sv) => (
                        <span key={sv} className="flex items-center gap-0.5 text-2xs text-ink-2"><IconSeverity severity={sv} size={11} className={SEV_TEXT[sv]} /><span className="tabular">{s.open[sv]}</span></span>
                      ))}
                      {SEVS.every((sv) => s.open[sv] === 0) && <span className="text-2xs text-ink-3">{s.lastScan ? 'none open' : ''}</span>}
                    </span>
                    <span className={cn('text-2xs', failedLast ? 'text-ink-3' : 'text-ink-3')}>{failedLast ? 'last scan did not finish' : s.lastScore === null ? (s.lastScan ? 'no score' : 'not scanned') : scoreWord(s.lastScore)}</span>
                  </span>
                  <span className="flex w-12 items-baseline justify-end gap-1">
                    <span className={cn('size-1.5 shrink-0 self-center', s.lastScore === null ? 'border border-dashed border-untested' : 'bg-current', TONE_TEXT[tone])} />
                    <span className="numeral text-2xl leading-none text-ink">{s.lastScore ?? '—'}</span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-2xs text-ink-3" aria-hidden="true">
        <span className="flex items-center gap-1.5"><span className="inline-block h-px w-4 bg-ink" />reading per scan</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-[2px] bg-critical" />got worse since the previous scan</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t border-dotted border-ink-3" />last known reading</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 border-t border-dashed border-untested" />no data</span>
        <span>{hours ? 'last 24 hours, UTC' : `${plural(days, 'day')} shown`}</span>
      </p>
      {young && (
        <p className="mt-3 max-w-[70ch] text-xs text-ink-2">
          Monitoring started {timeAgo(new Date(win.first).toISOString(), now)}. Each scan adds a reading to its site&apos;s stratum; with a weekly or daily schedule the strata fill in by themselves and show what changed between scans.
        </p>
      )}
    </div>
  );
}
