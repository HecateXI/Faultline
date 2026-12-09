import Link from 'next/link';
import { Check, Minus } from 'lucide-react';
import { buttonClass } from '@/components/ui/button';
import { PLANS, type PlanId } from '@/lib/plans';
import { cn } from '@/lib/cn';
import { PLAN_BLURB, PLAN_ORDER, SIGN_UP_HREF, historyLabel, scheduleLabel } from './site';

export const earlyAccessHref = (id: PlanId) => `/contact?kind=demo&plan=${id}`;

export function PlanPrice({ id, size = 'lg' }: { id: PlanId; size?: 'lg' | 'sm' }) {
  const p = PLANS[id];
  return (
    <p className="flex items-baseline gap-1.5">
      <span className={cn('tabular font-semibold tracking-[-0.04em] text-ink', size === 'lg' ? 'text-[2.5rem] leading-none' : 'text-xl')}>€{p.priceEur}</span>
      <span className="text-xs text-ink-3">{p.priceEur === 0 ? 'no card needed' : 'per month, excl. VAT'}</span>
    </p>
  );
}

function Row({ children, on = true }: { children: React.ReactNode; on?: boolean }) {
  return (
    <li className={cn('flex gap-2.5 text-sm leading-5', on ? 'text-ink-2' : 'text-ink-3')}>
      {on ? <Check size={14} strokeWidth={1.75} aria-hidden="true" className="mt-[3px] shrink-0 text-ink" /> : <Minus size={14} strokeWidth={1.75} aria-hidden="true" className="mt-[3px] shrink-0" />}
      <span>{children}</span>
    </li>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Four plan columns rendered from PLANS. Hairline-divided, one panel. */
export function PlanGrid({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }) {
  const H = headingLevel;
  return (
    <div className="grid overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:grid-cols-4">
      {PLAN_ORDER.map((id, i) => {
        const p = PLANS[id];
        return (
          <div key={id} className={cn('flex flex-col p-5 lg:p-6', i > 0 && 'border-t border-line', i === 1 && 'sm:border-l sm:border-t-0', i === 2 && 'lg:border-l lg:border-t-0', i === 3 && 'sm:border-l lg:border-t-0')}>
            <H className="eyebrow !text-ink-2">{p.name}</H>
            <div className="mt-5"><PlanPrice id={id} /></div>
            <p className="mt-4 min-h-[3.75rem] text-sm leading-5 text-ink-2">{PLAN_BLURB[id]}</p>
            {id === 'free'
              ? <Link href={SIGN_UP_HREF} className={buttonClass('secondary', 'lg', 'mt-5 w-full')}>Create a free account</Link>
              : <Link href={earlyAccessHref(id)} className={buttonClass(id === 'professional' ? 'primary' : 'secondary', 'lg', 'mt-5 w-full')}>Request early access</Link>}
            <ul className="mt-6 space-y-2.5 border-t border-line pt-5">
              <Row>{plural(p.maxSites, 'website', 'websites')}</Row>
              <Row>{p.scansPerMonth} scans per month</Row>
              <Row>Up to {p.scan.maxPages} pages per scan</Row>
              <Row on={p.schedules.length > 1}>{p.schedules.length > 1 ? `${scheduleLabel(id)} scheduled scans` : 'No scheduled scans'}</Row>
              <Row>{historyLabel(p.historyDays)} of history</Row>
              <Row on={p.pdfExport}>{p.pdfExport ? 'PDF export' : 'No PDF export'}</Row>
              <Row on={p.whiteLabelReports}>{p.whiteLabelReports ? 'White-label reports' : 'No white-label reports'}</Row>
              <Row>{plural(p.seats, 'seat', 'seats')}</Row>
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Compact one-row summary for the home page. */
export function PlanStrip() {
  return (
    <div className="grid overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:grid-cols-4">
      {PLAN_ORDER.map((id, i) => {
        const p = PLANS[id];
        return (
          <div key={id} className={cn('p-5', i > 0 && 'border-t border-line', i === 1 && 'sm:border-l sm:border-t-0', i === 2 && 'lg:border-l lg:border-t-0', i === 3 && 'sm:border-l lg:border-t-0')}>
            <h3 className="eyebrow !text-ink-2">{p.name}</h3>
            <div className="mt-4"><PlanPrice id={id} size="sm" /></div>
            <dl className="mono mt-4 space-y-1.5 border-t border-line pt-4 text-2xs">
              <div className="flex justify-between gap-3"><dt className="text-ink-3">websites</dt><dd className="tabular text-ink">{p.maxSites}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-3">scans / month</dt><dd className="tabular text-ink">{p.scansPerMonth}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-3">pages / scan</dt><dd className="tabular text-ink">{p.scan.maxPages}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-3">schedule</dt><dd className="text-ink">{scheduleLabel(id).toLowerCase()}</dd></div>
            </dl>
          </div>
        );
      })}
    </div>
  );
}
