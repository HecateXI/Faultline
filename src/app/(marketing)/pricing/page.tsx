import type { Metadata } from 'next';
import Link from 'next/link';
import { Check, Minus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { FaqList } from '@/components/marketing/faq-list';
import { FinalCta } from '@/components/marketing/final-cta';
import { Eyebrow, JsonLd, PageHero, Section, SectionHeader, SpecSheet } from '@/components/marketing/layout';
import { PlanGrid } from '@/components/marketing/pricing';
import { softwareApplicationLd } from '@/components/marketing/structured-data';
import { PLANNED_ROWS, PLAN_IDS, SCAN_HREF, SITE, earlyAccessHref, historyLabel, pageMeta, scheduleLabel } from '@/components/marketing/site';
import { FREE_SCAN_LIMITS, PLANS, type PlanDefinition } from '@/lib/plans';

const paidList = PLAN_IDS.filter((id) => PLANS[id].priceEur > 0).map((id) => `${PLANS[id].name} €${PLANS[id].priceEur}`).join(', ');

export const metadata: Metadata = pageMeta({
  title: 'Pricing',
  description: `A free plan and four paid plans: ${paidList} per month. Introductory pricing, excluding VAT. Every limit is listed.`,
  path: '/pricing',
});

type Cell = string | boolean;
const ROWS: Array<{ label: string; hint?: string; get: (p: PlanDefinition) => Cell }> = [
  { label: 'Websites', hint: 'Client sites on Studio and Agency', get: (p) => String(p.maxSites) },
  { label: 'Scans per month', hint: 'Started by you, by a schedule or as a re-test', get: (p) => String(p.scansPerMonth) },
  { label: 'Prospect scans per month', hint: 'Public, passive scans of sites you do not monitor', get: (p) => (p.prospectScansPerMonth > 0 ? String(p.prospectScansPerMonth) : false) },
  { label: 'Pages per scan', hint: 'Each page is visited at phone and desktop size', get: (p) => `up to ${p.scan.maxPages}` },
  { label: 'Links checked per scan', get: (p) => `up to ${p.scan.maxLinkChecks}` },
  { label: 'Time limit per scan', get: (p) => `${Math.round(p.scan.maxDurationMs / 60000)} min` },
  { label: 'Scheduled scans', get: (p) => (p.schedules.length > 1 ? scheduleLabel(p.id) : false) },
  { label: 'Issue history', hint: 'Older scans are deleted after this', get: (p) => historyLabel(p.historyDays) },
  { label: 'PDF export', get: (p) => p.pdfExport },
  { label: 'White-label reports', hint: 'Your name and logo instead of ours', get: (p) => p.whiteLabelReports },
  { label: 'Seats', hint: 'People who can sign in to the workspace', get: (p) => String(p.seats) },
];

const PRICING_FAQ = [
  { q: 'Why are the prices called introductory?', a: `${SITE.name} is new and in early access. These prices are provisional and may change once the product and its costs are better understood. They exclude VAT.` },
  { q: 'How do I pay?', a: 'Online checkout is not live yet. Request early access, we reply personally, switch the plan on by hand and send an ordinary invoice. Plans run month to month.' },
  { q: 'What counts as a scan?', a: 'One run across one website, up to your plan’s page limit, at both phone and desktop size. It counts the same whether you start it yourself, a schedule starts it, or you re-test after a fix. Scans that fail on our side do not count.' },
  { q: 'What is a prospect scan?', a: 'On Studio and Agency, a scan of a public website you do not look after yet, for example before a first conversation with a business. It is passive like every other scan. Nothing is sent to that business: you review the result and decide what, if anything, to share.' },
  { q: 'What happens when the monthly scans are used up?', a: 'New scans cannot be started until the next calendar month begins or the plan changes. Reports and history you already have stay available.' },
  { q: 'Is the free scan on the home page the same as the Free plan?', a: `Nearly. The home page scan needs no account and visits up to ${FREE_SCAN_LIMITS.maxPages} pages; its report link works for 30 days. The Free plan adds an account, so one site and its reports are kept together and you can re-scan up to ${PLANS.free.scansPerMonth} times a month.` },
  { q: 'Do you fix the problems as well?', a: 'On request. The report is written so that your own web builder can act on it. If you would rather hand it over, a fix-it service is available and quoted individually for each job.' },
];

function CellView({ v }: { v: Cell }) {
  if (v === true) return <span className="inline-flex items-center gap-1.5 text-ink"><Check size={14} strokeWidth={1.75} aria-hidden="true" />Included</span>;
  if (v === false) return <span className="inline-flex items-center gap-1.5 text-ink-3"><Minus size={14} strokeWidth={1.75} aria-hidden="true" /><span className="sr-only">Not included</span></span>;
  return <span className="mono tabular text-xs text-ink">{v}</span>;
}

export default function PricingPage() {
  return (
    <>
      <JsonLd data={softwareApplicationLd()} />
      <PageHero
        eyebrow="Pricing · introductory, excl. VAT"
        title="Pay for the watching, not for the first look."
        lead="A single scan is free and needs no account. Plans add scheduled re-scans, deeper scans and a longer memory of what changed. Every limit below is one the product actually applies."
        aside={<SpecSheet title="Early access" rows={[
          { k: 'Online checkout', v: 'not live yet' },
          { k: 'Activation', v: 'by hand, after a reply' },
          { k: 'Billing', v: 'monthly invoice' },
          { k: 'Commitment', v: 'month to month' },
          { k: 'Currency', v: 'EUR, excl. VAT' },
        ]} />}
      />

      <Section tight labelledBy="plans-title">
        <h2 id="plans-title" className="sr-only">Plans</h2>
        <PlanGrid headingLevel="h3" />
        <p className="mt-4 max-w-[46rem] text-sm leading-6 text-ink-2">
          Online checkout is not live yet. Paid plans are activated manually during early access: choose “Request early access”, tell us about your site, and we reply personally.
        </p>
      </Section>

      <Section labelledBy="compare-title" tone="surface">
        <SectionHeader index="01" eyebrow="Compare" id="compare-title" title="Every limit, side by side.">
          <p>These numbers come straight from the product’s plan definitions, and the product enforces them. Features that are not built yet are listed separately and marked as planned.</p>
        </SectionHeader>
        <div className="mt-12 overflow-x-auto rounded-lg border border-line bg-surface lg:mt-16" tabIndex={0} role="region" aria-label="Plan comparison table, scrollable">
          <table className="w-full min-w-[880px] border-collapse text-sm">
            <caption className="sr-only">Limits and features per plan</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="w-[24%] px-4 py-3 text-left align-bottom text-xs font-medium text-ink-3 lg:px-5">Limit</th>
                {PLAN_IDS.map((id) => (
                  <th key={id} scope="col" className="border-l border-line px-4 py-3 text-left align-bottom lg:px-5">
                    <span className="eyebrow !text-ink-2">{PLANS[id].name}</span>
                    <span className="tabular mt-1 block text-md font-semibold tracking-[-0.02em] text-ink">€{PLANS[id].priceEur}<span className="ml-1 text-xs font-normal text-ink-3">/ month</span></span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label} className="border-b border-line">
                  <th scope="row" className="px-4 py-3 text-left align-top font-normal lg:px-5">
                    <span className="text-ink">{r.label}</span>
                    {r.hint && <span className="mt-0.5 block text-xs text-ink-3">{r.hint}</span>}
                  </th>
                  {PLAN_IDS.map((id) => <td key={id} className="border-l border-line px-4 py-3 align-top lg:px-5"><CellView v={r.get(PLANS[id])} /></td>)}
                </tr>
              ))}
              <tr className="border-b border-line bg-surface-2">
                <th scope="colgroup" colSpan={PLAN_IDS.length + 1} className="px-4 py-2 text-left lg:px-5"><span className="eyebrow">Planned: not built yet, not included in any plan today</span></th>
              </tr>
              {PLANNED_ROWS.map((r, i, arr) => (
                <tr key={r.label} className={i < arr.length - 1 ? 'border-b border-line' : undefined}>
                  <th scope="row" className="px-4 py-3 text-left align-top font-normal text-ink-2 lg:px-5">{r.label}</th>
                  {PLAN_IDS.map((id) => (
                    <td key={id} className="border-l border-line px-4 py-3 align-top lg:px-5">
                      {r.plans.includes(id) ? <Badge tone="untested">Planned</Badge> : <CellView v={false} />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line">
                <td className="px-4 py-3 lg:px-5" />
                {PLAN_IDS.map((id) => (
                  <td key={id} className="border-l border-line px-4 py-3 lg:px-5">
                    {id === 'free'
                      ? <Link href={SCAN_HREF} className="text-sm font-medium text-accent-ink underline underline-offset-4">Scan a website</Link>
                      : <Link href={earlyAccessHref(id)} className="text-sm font-medium text-accent-ink underline underline-offset-4">Request access<span className="sr-only"> to {PLANS[id].name}</span></Link>}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="mt-3 text-xs text-ink-3 lg:hidden">Scroll sideways to see every plan.</p>
      </Section>

      <Section labelledBy="fix-title">
        <div className="grid gap-x-6 gap-y-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Eyebrow index="02">Optional</Eyebrow>
            <h2 id="fix-title" className="display mt-4 text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">Fix-it service, on request.</h2>
          </div>
          <div className="max-w-[36rem] lg:col-span-6 lg:col-start-7 lg:pt-9">
            <p className="text-md leading-7 text-ink-2">Some owners have nobody to send the report to. If that is you, tell us which issues you want fixed and what your site is built with. We look at the job and send an individual quote. There is no fixed price list, because the work depends on the site.</p>
            <p className="mt-4 text-md leading-7 text-ink-2">It needs your separate written go-ahead and access you choose to give. It is independent of every plan, and you never need it to use {SITE.name}.</p>
            <Link href="/contact?kind=contact" className={buttonClass('secondary', 'lg', 'mt-6')}>Ask about a fix</Link>
          </div>
        </div>
      </Section>

      <Section labelledBy="pfaq-title" tone="surface">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Eyebrow index="03">Pricing questions</Eyebrow>
            <h2 id="pfaq-title" className="display mt-4 max-w-[14ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">Before you ask for access.</h2>
          </div>
          <div className="lg:col-span-7 lg:col-start-6"><FaqList items={PRICING_FAQ} /></div>
        </div>
      </Section>

      <FinalCta title="Start with the free scan." />
    </>
  );
}
