import type { CSSProperties } from 'react';
import { PLAN_ORDER, PLANNED_FEATURES, PLANS } from '@/lib/plans';
import { cn } from '@/lib/cn';
import { EXAMPLE } from '@/components/marketing/demo/example';
import { MonitorDirector } from './monitor-director';
import m from './monitor.module.css';

/**
 * Act 5, "Stay ahead of the next problem": a seismograph of twelve weekly scans of the fictional site. The
 * line is flat while nothing changes; a site update makes it slip (a problem is new), it stays slipped while
 * the problem is still open, closes when a later scan confirms the fix, and slips again when it comes back.
 * These are the issue states the scan service really records (new, still open, resolved, reopened; an
 * unevaluated check never resolves anything). Illustrative and labelled as such.
 *
 * One server-rendered ordered list carries the meaning (a horizontal chart from 768 px, a vertical trace
 * below). The SVG trace is decorative. The director (client) draws it with scroll on large screens.
 */

type State = 'quiet' | 'new' | 'open' | 'resolved' | 'back' | 'untested';
interface Scan { week: number; state: State; displaced?: boolean; updateBefore?: boolean; title?: string; text?: string; row?: number; right?: boolean }

const SCANS: Scan[] = [
  { week: 1, state: 'quiet' }, { week: 2, state: 'quiet' }, { week: 3, state: 'quiet' },
  { week: 4, state: 'new', displaced: true, updateBefore: true, title: 'New', text: '“Book now” leads to an error page. Found by the first scan after a site update.', row: 0 },
  { week: 5, state: 'open', displaced: true, title: 'Still open', text: 'Seen again, with fresh evidence. It stays at the top of the list.', row: 1 },
  { week: 6, state: 'resolved', title: 'Resolved', text: 'Checked again: the button works.', row: 2 },
  { week: 7, state: 'quiet' },
  { week: 8, state: 'untested' },
  { week: 9, state: 'quiet' },
  { week: 10, state: 'back', displaced: true, updateBefore: true, title: 'Came back', text: 'Another update broke it again. It reopens as the same problem, not a new one.', row: 0, right: true },
  { week: 11, state: 'resolved', title: 'Resolved', text: 'Fixed again, and checked again.', row: 1, right: true },
  { week: 12, state: 'quiet' },
];
const N = SCANS.length;

/* ---------------------------------------------------------------- the trace (viewBox 1200 x 120) */
const BASE = 48, SLIP = 26;
const UPDATES = [300, 900];             // site updates, between weeks 3/4 and 9/10
const FIXES = [550, 1050];              // fixes, between weeks 5/6 and 10/11
const AMP: Record<State, number> = { quiet: 0.55, new: 2.3, open: 1.3, resolved: 1.1, back: 2.3, untested: 0 };

function rand(i: number) { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); }
function offsetAt(x: number) { return (x > UPDATES[0] && x < FIXES[0]) || (x > UPDATES[1] && x < FIXES[1]) ? SLIP : 0; }

/** Points of the line from x0 to x1: a faint noise floor, and a short reading at every scan. */
function points(x0: number, x1: number) {
  const pts: Array<[number, number]> = [];
  for (let x = x0; x <= x1; x += 10) {
    const b = BASE + offsetAt(x === x0 ? x + 1 : x === x1 ? x - 1 : x);
    const scan = SCANS.find((s) => Math.abs(x - (s.week - 0.5) * 100) < 18);
    let y = b + (rand(x) - 0.5) * 1.6;
    if (scan) {
      const d = x - (scan.week - 0.5) * 100;
      const a = AMP[scan.state];
      y = b + Math.sin(d * 0.55) * 7 * a * (1 - Math.abs(d) / 20);
    }
    pts.push([x, Math.round(y * 10) / 10]);
  }
  return pts;
}
const path = (pts: Array<[number, number]>) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
const SEGMENTS: Array<{ from: number; to: number; slipped: boolean }> = [
  { from: 0, to: 300, slipped: false }, { from: 300, to: 550, slipped: true }, { from: 550, to: 900, slipped: false },
  { from: 900, to: 1050, slipped: true }, { from: 1050, to: 1200, slipped: false },
];

/* ---------------------------------------------------------------- plan facts (from PLANS only) */
function list(names: string[]) { return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`; }
const weeklyOnly = PLAN_ORDER.filter((id) => PLANS[id].schedules.includes('weekly') && !PLANS[id].schedules.includes('daily')).map((id) => PLANS[id].name);
const daily = PLAN_ORDER.filter((id) => PLANS[id].schedules.includes('daily')).map((id) => PLANS[id].name);
const alertsPlanned = PLANNED_FEATURES.find((f) => /email alert/i.test(f));

const STATE_LABEL: Record<State, string> = { quiet: 'No change', new: 'New', open: 'Still open', resolved: 'Resolved', back: 'Came back', untested: 'Not tested' };

export function Monitor() {
  return (
    <section id="monitoring" data-theme="dark" aria-labelledby="monitor-title" className={cn(m.act, 'relative scroll-mt-16')}>
      <div className="mx-auto w-full max-w-page px-gutter py-section">
        <div className="grid grid-cols-12 gap-x-6">
          <h2 id="monitor-title" className="display-l col-span-12 max-w-[15ch] text-ink lg:col-span-9">Stay ahead of the next problem.</h2>
          <p className="lede col-span-12 mt-6 max-w-[36rem] md:col-span-8 md:col-start-5 lg:col-span-6 lg:col-start-6 lg:mt-8">
            Websites change: an update, a new page, a new booking tool. On a paid plan the same visit runs on a schedule, and every scan is compared with the one before.
          </p>
        </div>

        <div className="mt-14 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-t border-line-strong pt-3 lg:mt-20">
          <p className="text-xs font-[560] text-ink-3">{EXAMPLE.short}: twelve weekly scans of {EXAMPLE.name}. Illustrative timeline.</p>
          <ul className={m.legend} aria-label="Legend">
            {(['new', 'open', 'resolved', 'back', 'untested'] as const).map((s) => (
              <li key={s}><span className={m.mark} data-state={s} aria-hidden="true" />{STATE_LABEL[s]}</li>
            ))}
          </ul>
        </div>

        <div className={m.chart} data-chart>
          <div className={m.band} data-band aria-hidden="true">
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className={m.trace}>
              {SEGMENTS.map((s) => (
                <path key={s.from} d={path(points(s.from, s.to))} className={s.slipped ? m.lineSlip : m.line} vectorEffect="non-scaling-stroke" />
              ))}
              {UPDATES.map((x) => (
                <g key={x}>
                  <path d={`M${x - 3} ${BASE} L${x + 4} ${BASE + SLIP}`} className={m.faultSpec1} vectorEffect="non-scaling-stroke" />
                  <path d={`M${x - 5} ${BASE} L${x + 2} ${BASE + SLIP}`} className={m.faultSpec2} vectorEffect="non-scaling-stroke" />
                  <path d={`M${x - 4} ${BASE} L${x + 3} ${BASE + SLIP}`} className={m.fault} vectorEffect="non-scaling-stroke" />
                </g>
              ))}
              {FIXES.map((x) => <path key={x} d={`M${x} ${BASE + SLIP} L${x} ${BASE}`} className={m.close} vectorEffect="non-scaling-stroke" />)}
            </svg>
            {UPDATES.map((x) => (
              <span key={x} className={m.update} style={{ left: `${(x / 1200) * 100}%` }}><span className="diag">site update</span></span>
            ))}
            <span className={m.head} data-head />
          </div>

          <ol className={m.scans} aria-label={`Twelve weekly scans of the example site ${EXAMPLE.name}`}>
            {SCANS.map((s) => {
              const vars = { '--i': s.week - 1, '--row': s.row ?? 0, '--y': BASE + (s.displaced ? SLIP : 0) } as CSSProperties;
              return (
                <li key={s.week} className={m.scan} style={vars} data-state={s.state} data-displaced={s.displaced || undefined} data-scan={s.week}>
                  {s.updateBefore && <span className={m.updateNote}>Site updated before this scan</span>}
                  <span className={cn('diag', m.week)}>Week {s.week}</span>
                  <span className={m.marker} aria-hidden="true" />
                  {s.title ? (
                    <span className={cn(m.callout, s.right && m.calloutRight)} data-callout>
                      <span className={m.state}>{s.title}</span>
                      <span className={m.text}>{s.text}</span>
                    </span>
                  ) : s.state === 'untested' ? (
                    <span className={m.quietText}><span className={m.untestedTag}>Not tested</span><span className={m.untestedText}>: one check could not run. Counted as neither a pass nor a fail.</span></span>
                  ) : (
                    <span className={m.quietText}>No change</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <dl className={m.facts}>
          <div><dt>On a schedule</dt><dd>Weekly scans on {list(weeklyOnly)}. Daily or weekly on {list(daily)}.</dd></div>
          <div><dt>Resolved means re-checked</dt><dd>A problem is only marked resolved when a later scan checked it again. If that check could not run, it stays open.</dd></div>
          {alertsPlanned && <div><dt>Alerts</dt><dd>{alertsPlanned}: <span className="text-ink">Planned</span>.</dd></div>}
        </dl>
      </div>
      <MonitorDirector />
    </section>
  );
}
