'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SeverityGlyph } from '@/components/ui/badge';
import { useAnimationGate, useReducedMotion } from '@/components/ui/motion';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import { DAYS, SITES, lastEvent, openAt, scanDays, scoreAt, worstAt, type WsSite } from './workspace-data';
import s from './agencies.module.css';

/**
 * Eight fictional client sites in one workspace, drawn as recorder traces over eight weeks. A sweep runs across
 * the weeks: every scan leaves a tick, a score change steps the trace, and on one site a scan finds a critical
 * fault that a re-test four days later clears. Choose a site to read its state at the sweep's position.
 *
 * Motion: one rAF loop, only while on screen, the tab is visible and motion is allowed (useAnimationGate), and
 * pausable. Reduced motion, or no JavaScript: the full eight weeks are drawn, still.
 */

const SWEEP_MS = 15000;
const HOLD_MS = 2600;
const SEV_COLOR: Record<Severity, string> = { critical: 'var(--critical)', high: 'var(--high)', medium: 'var(--medium)', low: 'var(--low)' };
const SEV_WORD: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

const W = DAYS * 10; // viewBox width: 10 units per day
const H = 40;
const y = (score: number) => 4 + ((100 - score) / 60) * 30; // 100 -> 4, 40 -> 34

function tracePath(site: WsSite): { calm: string; faults: string[]; spans: Array<[number, number]> } {
  const steps = site.scores;
  let d = `M0 ${y(steps[0].score)}`;
  const faults: string[] = [];
  const spans: Array<[number, number]> = [];
  for (let i = 1; i < steps.length; i++) {
    const x = steps[i].day * 10;
    const prev = steps[i - 1].score; const next = steps[i].score;
    d += ` H${x}`;
    if (next < prev - 15) {
      // a fracture: jagged drop instead of a clean step
      const y0 = y(prev); const y1 = y(next);
      const mid = (y0 + y1) / 2;
      const end = steps[i + 1]?.day ?? DAYS;
      d += ` L${x + 3} ${mid - 3} L${x - 1} ${mid + 2} L${x + 4} ${y1}`;
      spans.push([steps[i].day, end]);
      faults.push(`M${x} ${y0} L${x + 3} ${mid - 3} L${x - 1} ${mid + 2} L${x + 4} ${y1} H${end * 10}`);
    } else {
      d += ` V${y(next)}`;
    }
  }
  d += ` H${W}`;
  return { calm: d, faults, spans };
}

export function Workspace() {
  const reduced = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const gate = useAnimationGate(rootRef);
  const [paused, setPaused] = useState(false);
  const [sweptDay, setDay] = useState(DAYS);
  const [selected, setSelected] = useState(SITES[0].id);
  const t0 = useRef<number | null>(null);
  const progress = useRef(1); // 0..1 across the sweep, kept across pauses

  const traces = useMemo(() => SITES.map((site) => ({ site, ...tracePath(site), ticks: scanDays(site) })), []);
  const running = gate && !paused && !reduced;
  const day = reduced ? DAYS : sweptDay; // reduced motion: the cursor rests at the end of the eight weeks

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (reduced) { el.style.setProperty('--c', '1'); return; } // the day shown is DAYS (see `day`)
    if (!running) return;
    let raf = 0;
    // resume from where the sweep was; a finished sweep starts again from the left
    const startP = progress.current >= 1 ? 0 : progress.current;
    t0.current = null;
    const loop = (now: number) => {
      if (t0.current === null) t0.current = now - startP * SWEEP_MS;
      const elapsed = now - t0.current;
      if (elapsed > SWEEP_MS + HOLD_MS) t0.current = now;
      const p = Math.min(1, (now - t0.current) / SWEEP_MS);
      progress.current = p;
      el.style.setProperty('--c', p.toFixed(4));
      const d = Math.floor(p * DAYS);
      setDay((prev) => (prev === d ? prev : d));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, reduced]);

  const site = SITES.find((x) => x.id === selected)!;
  const open = openAt(site, day);
  const week = Math.min(8, Math.floor(day / 7) + 1);

  return (
    <div ref={rootRef} className={s.ws} style={{ '--c': 1 } as CSSProperties}>
      <p className="sr-only">
        Illustration with eight fictional client sites, scanned weekly or daily over eight weeks. On harbourside-bakery.example, the scan in week 5 finds a critical problem; it is fixed, and a re-test four days later resolves it. Choose a site to see its state.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line pb-3">
        <p className="text-sm text-ink-2">
          <span className="font-[600] text-ink">Workspace</span>
          <span className="mx-2 text-ink-3" aria-hidden="true">·</span>
          8 client sites
          <span className="mx-2 text-ink-3" aria-hidden="true">·</span>
          <span className="tabular">Week {week} of 8</span>
        </p>
        <div className="flex items-center gap-4">
          <span className="text-xs text-ink-3">Illustration · fictional client sites</span>
          {!reduced && (
            <button type="button" onClick={() => setPaused((p) => !p)} className={s.pause} aria-pressed={paused} data-needs-js>
              {paused ? 'Play' : 'Pause'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
        <fieldset className={s.lanes}>
          <legend className="sr-only">Client sites</legend>
          <div className={s.cursorCol} aria-hidden="true"><span className={s.cursor} /></div>
          <div className={s.weeks} aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => <span key={i}>W{i + 1}</span>)}
          </div>
          {traces.map(({ site: x, calm, faults, spans, ticks }) => {
            const worst = worstAt(x, day);
            const changedAt = x.scores.filter((c) => c.day <= day).pop()!.day;
            const isSel = x.id === selected;
            return (
              <label key={x.id} className={s.lane} data-selected={isSel ? '' : undefined}>
                <input type="radio" name="ws-site" value={x.id} checked={isSel} onChange={() => setSelected(x.id)} className="sr-only" />
                <span className={s.laneLabel}>
                  <span className={s.dot} style={{ '--dot': worst ? SEV_COLOR[worst] : 'var(--pass)' } as CSSProperties} aria-hidden="true">
                    {changedAt > 0 && <span key={changedAt} className={s.pulse} />}
                  </span>
                  <span className="min-w-0 truncate">{x.host}</span>
                </span>
                <span className={s.trace} aria-hidden="true">
                  <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={s.svg}>
                    {spans.map(([a, b]) => <rect key={a} x={a * 10} y={0} width={(b - a) * 10} height={H} className={s.faultSpan} />)}
                    {ticks.map((d, i) => (
                      <line key={i} x1={d * 10} x2={d * 10} y1={H - 5} y2={H} className={x.retests?.includes(d) ? s.tickRetest : s.tick} />
                    ))}
                    <path d={`${calm} V${H - 5} H0 Z`} className={s.area} />
                    <path d={calm} className={s.line} />
                    {faults.map((f, i) => <path key={i} d={f} className={s.fault} />)}
                  </svg>
                  {x.retests?.map((d) => (
                    <span key={d} className={s.flag} data-on={day >= d ? '' : undefined} style={{ left: `${(d / DAYS) * 100}%` }}>Re-test: resolved</span>
                  ))}
                  {x.scores.filter((c, i) => i > 0 && c.score < x.scores[i - 1].score - 15).map((c) => (
                    <span key={c.day} className={s.flag} data-fault="" data-on={day >= c.day ? '' : undefined} style={{ left: `${(c.day / DAYS) * 100}%` }}>New: critical</span>
                  ))}
                </span>
              </label>
            );
          })}
        </fieldset>

        <section className={s.panel} aria-label={`State of ${site.host}`}>
          <p className="text-xs text-ink-3">{site.kind} · scanned {site.schedule}</p>
          <h3 className="title mt-1 break-words text-xl text-ink">{site.host}</h3>
          <div className="mt-5 flex items-end gap-4">
            <span className="numeral text-[3.25rem] leading-[0.85] text-ink">{scoreAt(site, day)}</span>
            <span className="pb-1 text-sm leading-5 text-ink-2">health score<br /><span className="text-ink-3">after the scan on day {Math.max(0, ...scanDays(site).filter((d) => d <= day))}</span></span>
          </div>
          <p className="mt-4 text-sm text-ink-2">{lastEvent(site, day)}</p>
          <h4 className="label mt-6">Open issues ({open.length})</h4>
          <ul className="mt-2 border-t border-line">
            {open.length === 0 && <li className="border-b border-line py-2.5 text-sm text-ink-2">None open.</li>}
            {open.map((i) => (
              <li key={i.title} className={cn('grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2.5 border-b border-line py-2.5', i.severity === 'critical' && s.critRow)}>
                <SeverityGlyph severity={i.severity} className="mt-1" />
                <span className="text-sm leading-5 text-ink">
                  {i.title}
                  <span className="block text-xs text-ink-3">{SEV_WORD[i.severity]} · open since {i.from === 0 ? 'the first scan' : `day ${i.from}`}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
