'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useInView, useReducedMotion } from '@/components/ui/motion';
import { createSpring, SPRING } from '@/lib/motion';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { Ledger, LedgerDeduction } from './data';
import s from './product.module.css';

type Rules = { points: Record<Severity, number>; referenceWeight: number; maxPerCheck: number; suspectedFactor: number; minCategories: number; minTestedChecks: number; capCritical: number; capHigh: number };

const SEV_VAR: Record<Severity, string> = { critical: 'var(--critical)', high: 'var(--high)', medium: 'var(--medium)', low: 'var(--low)' };
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * The score of a fictional site, worked out step by step with the scanner's own scoring code (the numbers are
 * computed on the server by computeScore). Four steps: start at 100, deduct, weigh, cap. The final state is
 * what renders first (and stays, without JavaScript or with reduced motion); on first view it replays once.
 */
export function ScoreLedger({ ledger, rules }: { ledger: Ledger; rules: Rules }) {
  const [autoStep, setStep] = useState(3);   // driven by the timeline
  const [userStep, setUserStep] = useState<number | null>(null); // a step the visitor picked
  const [snap, setSnap] = useState(false);
  const reduced = useReducedMotion();
  // Reduced motion: no timeline, the finished calculation shows unless the visitor picks a step.
  const step = userStep ?? (reduced ? 3 : autoStep);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { threshold: 0.3, once: true });
  const timers = useRef<number[]>([]);
  const played = useRef(false);

  const clear = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
  /** Jump to a step without transitions (used to reset before a replay). */
  const jump = useCallback((n: number) => {
    setSnap(true); setStep(n);
    timers.current.push(window.setTimeout(() => setSnap(false), 60));
  }, []);
  const play = useCallback(() => {
    clear();
    jump(0);
    [[1, 900], [2, 2500], [3, 3700]].forEach(([n, at]) => timers.current.push(window.setTimeout(() => setStep(n), at)));
  }, [jump]);

  useEffect(() => {
    if (reduced) { clear(); return; }
    if (played.current) return;
    if (!inView) {
      // offscreen: wait at the start, invisibly (next frame, so the server-rendered final state paints first)
      const raf = requestAnimationFrame(() => jump(0));
      return () => cancelAnimationFrame(raf);
    }
    const raf = requestAnimationFrame(() => { played.current = true; play(); });
    return () => cancelAnimationFrame(raf);
  }, [inView, reduced, play, jump]);
  useEffect(() => clear, []);

  const pick = (n: number) => { clear(); setUserStep(n); };
  const STEPS = ['Start at 100', 'Deduct', 'Weigh', 'Cap'];
  const capCopy = ledger.cap !== null
    ? `A ${ledger.capReason?.includes('critical') ? 'confirmed critical' : 'confirmed high-severity'} problem caps the overall score at ${ledger.cap}. A site with a problem that serious cannot look healthy, however well the rest scores.`
    : 'No confirmed critical or high problem, so no cap applies.';
  const EXPLAIN = [
    'Every category starts at 100.',
    `Each failed check takes points from its category: ${rules.points.critical} for a critical problem, ${rules.points.high} high, ${rules.points.medium} medium, ${rules.points.low} low, scaled by the check’s weight ÷ ${rules.referenceWeight}, at most ${rules.maxPerCheck} per check. A suspected check takes half. A check that could not be tested takes nothing.`,
    'The overall score is the average of the category scores, weighted by how much each category matters to a customer.',
    capCopy,
  ];

  return (
    <div ref={ref} className={s.ledger} data-step={step} data-snap={snap ? '' : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className={s.stepper} role="group" aria-label="Steps of the calculation" data-needs-js>
          {STEPS.map((label, i) => (
            <button key={label} type="button" className={s.stepBtn} aria-pressed={step === i} onClick={() => pick(i)}>
              <span className={s.stepNum} aria-hidden="true">{i + 1}</span>{label}
            </button>
          ))}
        </div>
        <button data-needs-js type="button" onClick={() => { if (reduced) { pick(3); return; } setUserStep(null); play(); }} className="inline-flex min-h-11 items-center px-2 text-sm font-[560] text-ink-2 underline-offset-4 hover:text-ink hover:underline md:min-h-10">
          Replay
        </button>
      </div>
      <p className="mt-4 min-h-[4.5rem] max-w-[46rem] text-md leading-7 text-ink" aria-live="polite">{EXPLAIN[step]}</p>

      <ol className="mt-6 border-t border-line-strong" aria-label="Category scores of the example site">
        {ledger.rows.map((r) => {
          let at = 100;
          const placed = r.deductions.map((d) => { at -= d.points; return { d, at }; });
          return (
            <li key={r.id} className={s.lrow}>
              <span className={cn(s.lLabel, 'text-md font-[560] text-ink')}>{r.label}<span className="ml-2 text-sm font-[450] text-ink-3 md:hidden">×{r.weight}</span></span>
              <span className={cn(s.lWeight, 'hidden text-sm text-ink-3 md:block')}>
                <span className="tabular">×{r.weight}</span>
                <span className={s.wBar} style={{ '--w': r.weight } as CSSProperties} aria-hidden="true" />
              </span>
              <span className={s.lBar} aria-hidden="true">
                <span className={s.track} />
                <span className={s.fill} style={{ '--score': r.score ?? 0 } as CSSProperties} />
                {placed.map(({ d, at: x }, i) => (
                  <span key={d.key}>
                    <span className={s.gap} style={{ '--at': x, '--pts': d.points, '--sev': SEV_VAR[d.severity], '--i': i } as CSSProperties} />
                    <span className={s.chip} style={{ '--at': x, '--pts': d.points, '--sev': SEV_VAR[d.severity], '--i': i } as CSSProperties} />
                  </span>
                ))}
              </span>
              <span className={cn(s.lScore, 'numeral text-2xl leading-none text-ink')}>
                <Num value={step === 0 ? 100 : r.score ?? 0} instant={snap || reduced} />
              </span>
              <span className="sr-only">
                {`, weight ${r.weight}. `}
                {r.deductions.length ? `100 minus ${r.deductions.map((d) => d.points).join(' minus ')} = ${r.score}.` : 'Nothing deducted.'}
              </span>
              {(r.deductions.length > 0 || r.untested > 0) && (
                <ul className="col-span-full mt-1 space-y-1.5 md:col-start-3 md:col-end-5">
                  {r.deductions.map((d) => <DeductionLine key={d.key} d={d} rules={rules} />)}
                  {r.untested > 0 && (
                    <li className="text-xs leading-5 text-ink-3">
                      {r.untested} check not tested (forms are never submitted in a public scan): no points either way.
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ol>

      <div className={cn(s.sum, 'grid grid-cols-1 items-end gap-x-8 gap-y-1 pt-5 md:grid-cols-[12rem_minmax(0,1fr)_auto]')} data-from="2">
        <p className="text-md font-[560] text-ink">Weighted average</p>
        <p className="diag text-ink-2 md:pb-1">
          ({ledger.rows.filter((r) => r.score !== null).map((r) => `${r.score}×${r.weight}`).join(' + ')}) ÷ {ledger.weightTotal} = {fmt(ledger.weightedSum / ledger.weightTotal)}
        </p>
        <p className="numeral pt-1 text-3xl leading-none text-ink md:text-right">
          <span className={s.struck}>{ledger.average}</span>
        </p>
      </div>
      <div className={cn(s.sum, 'mt-4 grid grid-cols-1 items-end gap-x-8 gap-y-3 border-t border-line-strong pt-5 md:grid-cols-[minmax(0,1fr)_auto]')} data-from="3">
        <div>
          <p className="text-md font-[600] text-ink">Overall score</p>
          <p className="mt-1 max-w-[36rem] text-sm leading-6 text-ink-2">
            {ledger.cap !== null ? `Capped at ${ledger.cap}, because ${ledger.capReason}.` : 'No cap applies.'}
          </p>
        </div>
        <p className="numeral text-[clamp(3.5rem,8vw,6rem)] leading-[0.85] text-ink md:text-right">
          <Num value={step >= 3 ? ledger.score : ledger.average} instant={snap || reduced} />
        </p>
      </div>
      <p className="mt-6 max-w-[46rem] text-sm leading-6 text-ink-3">
        There is no overall score at all when fewer than {rules.minCategories} categories or fewer than {rules.minTestedChecks} checks could be tested: a number built on too little evidence would be misleading.
      </p>
    </div>
  );
}

/** A number that springs to its value, or jumps there when `instant`. Screen readers get the value as text. */
function Num({ value, instant }: { value: number; instant: boolean }) {
  const spring = useRef(createSpring(value, SPRING.numeric));
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const sp = spring.current;
    if (instant) { sp.snap(value); return; } // rendered directly below, no state needed
    sp.target = value;
    let raf = 0; let last = 0;
    const loop = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t;
      const done = sp.step(dt);
      setShown(Math.round(sp.value));
      if (!done) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [value, instant]);
  return <span className="tabular"><span aria-hidden="true">{instant ? value : shown}</span><span className="sr-only">{value}</span></span>;
}

function DeductionLine({ d, rules }: { d: LedgerDeduction; rules: Rules }) {
  const base = rules.points[d.severity];
  const capped = d.raw > rules.maxPerCheck;
  const kept = Math.min(d.raw, rules.maxPerCheck);
  const verdict = d.status === 'suspected' ? 'suspected' : 'confirmed';
  let math = `${base} × ${d.weight} ÷ ${rules.referenceWeight} = ${fmt(d.raw)}`;
  if (capped) math += `, at most ${rules.maxPerCheck}`;
  if (d.status === 'suspected') math += `, suspected: half = ${fmt(kept * rules.suspectedFactor)}`;
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 text-xs leading-5">
      <span className="tabular font-[600] text-ink">−{d.points}</span>
      <span className="text-ink-2">
        <span className="text-ink">{d.title}</span>
        <span className="text-ink-3"> · {d.severity}, {verdict}</span>
        {d.note && <span className="block text-ink-3">{d.note}</span>}
        <span className="diag block text-ink-3">{math}</span>
      </span>
    </li>
  );
}
