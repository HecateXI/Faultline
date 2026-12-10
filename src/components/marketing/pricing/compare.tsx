import { IconChevronDown } from '@/components/icons';
import { PLANS, PLAN_ORDER } from '@/lib/plans';
import { cn } from '@/lib/cn';
import { DIMENSIONS, barLength, type Dimension, type DimValue } from './data';
import s from './pricing.module.css';

/**
 * The comparison, one dimension at a time: each row shows the five values (from md up) and expands into
 * what the limit means plus a bar for every plan on a shared scale. Native <details>: works without
 * JavaScript, with the keyboard and with screen readers. The full table sits behind its own disclosure.
 */
export function Compare() {
  return (
    <div>
      <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1.5fr)_repeat(5,minmax(0,1fr))_44px] items-end gap-x-4 border-b border-line-strong pb-3 md:grid">
        <span className="label">Limit</span>
        {PLAN_ORDER.map((id) => (
          <span key={id} className="text-sm font-[600] text-ink">{PLANS[id].name}<span className="tabular block text-xs font-normal text-ink-3">€{PLANS[id].priceEur}</span></span>
        ))}
        <span />
      </div>
      <div className="border-t border-line-strong md:border-t-0">
        {DIMENSIONS.map((d) => <DimensionRow key={d.id} d={d} />)}
      </div>
    </div>
  );
}

function Cell({ d, v }: { d: Dimension; v: DimValue }) {
  if (d.kind === 'bool') {
    return v.on
      ? <span className="inline-flex items-center gap-2 text-sm text-ink"><span aria-hidden="true" className="size-2 bg-ink" />Included</span>
      : <span className="inline-flex items-center gap-2 text-sm text-ink-3"><span aria-hidden="true" className="h-px w-3 bg-current" />No</span>;
  }
  return <span className={cn('tabular text-sm', v.n === 0 ? 'text-ink-3' : 'text-ink')}>{v.text}</span>;
}

function DimensionRow({ d }: { d: Dimension }) {
  const values = PLAN_ORDER.map((id) => ({ id, v: d.get(PLANS[id]) }));
  return (
    <details className={s.dim}>
      <summary className="grid min-h-14 grid-cols-[minmax(0,1fr)_44px] items-center gap-x-4 py-2 md:grid-cols-[minmax(0,1.5fr)_repeat(5,minmax(0,1fr))_44px]">
        <span className={cn(s.dimLabel, 'text-md font-[560] text-ink transition-colors duration-(--dur-quick)')}>{d.label}</span>
        {values.map(({ id, v }) => (
          <span key={id} className="hidden md:block"><span className="sr-only">{PLANS[id].name}: </span><Cell d={d} v={v} /></span>
        ))}
        <span className="flex size-11 items-center justify-center justify-self-end text-ink-3">
          <IconChevronDown size={18} className={s.dimChevron} />
        </span>
      </summary>
      <div className={cn(s.dimBody, 'grid gap-x-10 gap-y-6 pb-8 pt-2 md:grid-cols-12')}>
        <p className="max-w-[34rem] text-md leading-7 text-ink-2 md:col-span-5">{d.explain}</p>
        <ul className="space-y-2.5 md:col-span-7">
          {values.map(({ id, v }, i) => {
            const len = d.kind === 'number' && v.n !== undefined ? barLength(d, v.n) : d.kind === 'bool' ? (v.on ? 1 : 0) : schedLen(PLANS[id].schedules);
            return (
              <li key={id} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4 sm:grid-cols-[7.5rem_minmax(0,1fr)_9rem]">
                <span className="text-sm text-ink-2">{PLANS[id].name}</span>
                <span className="flex h-4 items-center" aria-hidden="true">
                  {len > 0
                    ? <span className={s.bar} style={{ width: `${Math.max(3, len * 100)}%`, ['--i' as string]: i }} />
                    : <span className={s.barZero} />}
                </span>
                <span className="col-start-2 text-sm text-ink sm:col-start-auto sm:text-right"><Cell d={d} v={v} /></span>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}

const schedLen = (s: ReadonlyArray<string>) => (s.includes('daily') ? 1 : s.includes('weekly') ? 0.55 : 0);

/** Every limit as one accessible table, behind a disclosure. */
export function FullTable() {
  return (
    <details className="group border-y border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-md font-[560] text-ink [&::-webkit-details-marker]:hidden">
        <span>Show every limit as one table</span>
        <IconChevronDown size={18} className="text-ink-3 transition-transform duration-(--dur-base) group-open:rotate-180" />
      </summary>
      <div className="relative overflow-x-auto pb-6" role="region" aria-label="All plan limits, scrollable table" tabIndex={0}>
        <table className="tbl min-w-[760px]">
          <caption className="sr-only">Limits per plan. Prices in euro per month, excluding VAT, introductory.</caption>
          <thead>
            <tr>
              <th scope="col">Limit</th>
              {PLAN_ORDER.map((id) => <th key={id} scope="col">{PLANS[id].name} · €{PLANS[id].priceEur}</th>)}
            </tr>
          </thead>
          <tbody>
            {DIMENSIONS.map((d) => (
              <tr key={d.id}>
                <th scope="row" className="py-2.5 pr-3 text-left font-[560] text-ink">{d.label}</th>
                {PLAN_ORDER.map((id) => <td key={id} className="tabular text-ink">{d.get(PLANS[id]).text}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
