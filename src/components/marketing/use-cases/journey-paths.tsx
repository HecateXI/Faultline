'use client';

import { useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import s from './use-cases.module.css';

export interface Journey { name: string; steps: string[]; risk: string; faultAt?: number }

/**
 * An industry's critical journeys as paths. The chosen path is drawn whole, then fractures at the step where it
 * typically breaks: the connector splits, the rest of the path slips and is marked as not reached. "Intact"
 * shows the path as it should work. Without JavaScript the first journey renders, already broken.
 */
export function JourneyPaths({ journeys, industry }: { journeys: Journey[]; industry: string }) {
  const [active, setActive] = useState(0);
  const [broken, setBroken] = useState(true);
  const j = journeys[active];
  const fault = Math.min(j.faultAt ?? j.steps.length - 1, j.steps.length - 1);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex flex-wrap gap-1" role="group" aria-label={`Journeys for ${industry}`} data-needs-js>
          {journeys.map((x, i) => (
            <button key={x.name} type="button" className={s.jBtn} aria-pressed={i === active} onClick={() => { setActive(i); setBroken(true); }}>
              {x.name}
            </button>
          ))}
        </div>
        <div className={s.toggle} role="group" aria-label="Show the path" data-needs-js>
          <button type="button" aria-pressed={!broken} onClick={() => setBroken(false)}>As it should work</button>
          <button type="button" aria-pressed={broken} onClick={() => setBroken(true)}>Where it breaks</button>
        </div>
      </div>

      <figure className="mt-10 md:mt-14" aria-labelledby="jp-cap">
        <ol key={`${active}-${broken ? 'b' : 'w'}`} className={s.path} data-broken={broken ? '' : undefined} style={{ '--n': j.steps.length } as CSSProperties}>
          {j.steps.map((step, i) => {
            const after = broken && i > fault;
            const isFault = broken && i === fault;
            return (
              <li key={step} className={s.step} data-after={after ? '' : undefined} data-fault={isFault ? '' : undefined} style={{ '--i': i } as CSSProperties}>
                {i > 0 && <span className={cn(s.seg, isFault && s.segBroken)} aria-hidden="true"><span /><span /></span>}
                <span className={s.node} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <span className={s.stepName}>
                  {step}
                  {isFault && <span className="sr-only"> (where it can break)</span>}
                  {after && <span className="sr-only"> (not reached)</span>}
                </span>
                {isFault && <p className={s.risk}>{j.risk}</p>}
              </li>
            );
          })}
        </ol>
        <figcaption id="jp-cap" className="mt-10 max-w-[44rem] border-t border-line pt-4 text-sm leading-6 text-ink-2">
          <span className="font-[600] text-ink">{j.name}:</span> {j.steps.join(', then ')}. A scan follows every step it can reach without sending anything.
          {broken ? ' The break shown is an illustration of where this journey often fails, not a finding.' : ''}
        </figcaption>
      </figure>
    </div>
  );
}
