import Link from 'next/link';
import { ArrowRight, Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonClass } from '@/components/ui/button';
import { PLANS, type PlanId } from '@/lib/plans';
import { cn } from '@/lib/cn';
import { PAID_PLAN_IDS, PLAN_BLURB, PLAN_IDS, SCAN_HREF, SIGN_UP_HREF, earlyAccessHref, historyLabel, plural, scheduleLabel } from './site';

export function PlanPrice({ id, size = 'lg' }: { id: PlanId; size?: 'lg' | 'sm' }) {
  const p = PLANS[id];
  return (
    <p className="flex items-baseline gap-1.5">
      <span className={cn('tabular font-semibold tracking-[-0.04em] text-ink', size === 'lg' ? 'text-[2.5rem] leading-none' : 'text-xl')}>€{p.priceEur}</span>
      <span className="text-xs text-ink-3">{p.priceEur === 0 ? 'no card, no invoice' : 'per month, excl. VAT'}</span>
    </p>
  );
}

function Row({ children, on = true }: { children: ReactNode; on?: boolean }) {
  return (
    <li className={cn('flex gap-2.5 text-sm leading-5', on ? 'text-ink-2' : 'text-ink-3')}>
      {on ? <Check size={14} strokeWidth={1.75} aria-hidden="true" className="mt-[3px] shrink-0 text-ink" /> : <Minus size={14} strokeWidth={1.75} aria-hidden="true" className="mt-[3px] shrink-0" />}
      <span>{children}</span>
    </li>
  );
}

const sitesLabel = (id: PlanId) => {
  const n = PLANS[id].maxSites;
  return id === 'studio' || id === 'agency' ? plural(n, 'client site', 'client sites') : plural(n, 'website', 'websites');
};

/** Free as a band, the paid plans as columns. All numbers come from PLANS. */
export function PlanGrid({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }) {
  const H = headingLevel;
  const free = PLANS.free;
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-line">
      <div className="grid gap-px">
        {/* Free */}
        <div className="grid gap-x-6 gap-y-5 bg-surface p-5 lg:grid-cols-12 lg:items-center lg:p-6">
          <div className="lg:col-span-3">
            <H className="eyebrow !text-ink-2">{free.name}</H>
            <div className="mt-3"><PlanPrice id="free" size="sm" /></div>
          </div>
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:col-span-6">
            <Row>{sitesLabel('free')}, {free.scansPerMonth} scans a month</Row>
            <Row>Up to {free.scan.maxPages} pages per scan</Row>
            <Row>{historyLabel(free.historyDays)} of history</Row>
            <Row on={false}>No scheduled scans</Row>
          </ul>
          <div className="flex flex-wrap gap-2 lg:col-span-3 lg:justify-end">
            <Link href={SIGN_UP_HREF} className={buttonClass('secondary', 'lg')}>Create a free account</Link>
            <Link href={SCAN_HREF} className={buttonClass('ghost', 'lg', 'px-2.5')}>or scan now<ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" /></Link>
          </div>
        </div>
        {/* Paid */}
        <div className="grid gap-px sm:grid-cols-2 lg:grid-cols-4">
          {PAID_PLAN_IDS.map((id) => {
            const p = PLANS[id];
            return (
              <div key={id} className="flex flex-col bg-surface p-5 lg:p-6">
                <H className="eyebrow !text-ink-2">{p.name}</H>
                <p className="mt-1 text-xs text-ink-3">{p.audience}</p>
                <div className="mt-5"><PlanPrice id={id} /></div>
                <p className="mt-4 text-sm leading-5 text-ink-2 sm:min-h-10">{PLAN_BLURB[id]}</p>
                <Link href={earlyAccessHref(id)} className={buttonClass('secondary', 'lg', 'mt-5 w-full')}>Request early access</Link>
                <ul className="mt-6 space-y-2.5 border-t border-line pt-5">
                  <Row>{sitesLabel(id)}</Row>
                  <Row>{p.scansPerMonth} scans per month</Row>
                  <Row>Up to {p.scan.maxPages} pages per scan</Row>
                  <Row>{scheduleLabel(id)} scheduled scans</Row>
                  <Row on={p.prospectScansPerMonth > 0}>{p.prospectScansPerMonth > 0 ? `${p.prospectScansPerMonth} prospect scans per month` : 'No prospect scans'}</Row>
                  <Row>{historyLabel(p.historyDays)} of history</Row>
                  <Row on={p.pdfExport}>{p.pdfExport ? 'PDF export' : 'No PDF export'}</Row>
                  <Row on={p.whiteLabelReports}>{p.whiteLabelReports ? 'White-label reports' : 'No white-label reports'}</Row>
                  <Row>{plural(p.seats, 'seat', 'seats')}</Row>
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Compact summary of all plans for the home page. */
export function PlanStrip() {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-line">
      <div className="grid gap-px sm:grid-cols-2 lg:grid-cols-5">
        {PLAN_IDS.map((id) => {
          const p = PLANS[id];
          return (
            <div key={id} className={cn('bg-surface p-5', id === 'free' && 'sm:col-span-2 lg:col-span-1')}>
              <h3 className="eyebrow !text-ink-2">{p.name}</h3>
              <div className="mt-4"><PlanPrice id={id} size="sm" /></div>
              <dl className="mono mt-4 space-y-1.5 border-t border-line pt-4 text-2xs">
                <div className="flex justify-between gap-3"><dt className="text-ink-3">sites</dt><dd className="tabular text-ink">{p.maxSites}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-3">scans / month</dt><dd className="tabular text-ink">{p.scansPerMonth}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-3">pages / scan</dt><dd className="tabular text-ink">{p.scan.maxPages}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-ink-3">schedule</dt><dd className="text-ink">{scheduleLabel(id).toLowerCase()}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}
