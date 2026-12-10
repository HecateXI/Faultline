import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { FaqList } from '@/components/marketing/faq/faq-list';
import { ArrowLink, Frame, JsonLd } from '@/components/marketing/layout';
import { Compare, FullTable } from '@/components/marketing/pricing/compare';
import { PlanFinder } from '@/components/marketing/pricing/plan-finder';
import { softwareApplicationLd } from '@/components/marketing/structured-data';
import { PAID_PLAN_IDS, PLANNED_ROWS, SITE, pageMeta } from '@/components/marketing/site';
import { FREE_SCAN_LIMITS, PLANNED_FEATURES, PLANS } from '@/lib/plans';

const paidList = PAID_PLAN_IDS.map((id) => `${PLANS[id].name} €${PLANS[id].priceEur}`).join(', ');

export const metadata: Metadata = pageMeta({
  title: 'Pricing',
  description: `A free plan and four paid plans: ${paidList} per month, introductory and excluding VAT. Answer three questions to see which one fits, and compare every limit.`,
  path: '/pricing',
});

const TERMS = [
  { k: 'Online checkout', v: 'Not live yet. Paid plans are switched on by hand after we reply to you.' },
  { k: 'Billing', v: 'Monthly, by ordinary invoice. Prices exclude VAT.' },
  { k: 'Prices', v: 'Introductory. They may change while the product is in early access.' },
];

const checkoutPlanned = PLANNED_FEATURES.find((f) => /^online checkout/i.test(f));

const PRICING_FAQ = [
  { q: 'Why are the prices called introductory?', a: `${SITE.name} is new and in early access. These prices are provisional and may change once the product and its costs are better understood. They exclude VAT.` },
  { q: 'How do I pay?', a: 'Online checkout is not live yet. Request early access, we reply personally, switch the plan on by hand and send an ordinary invoice each month.' },
  { q: 'What counts as a scan?', a: 'One run across one website, up to your plan’s page limit, at both phone and desktop size. It counts the same whether you start it yourself, a schedule starts it, or you re-test after a fix.' },
  { q: 'What is a prospect scan?', a: 'On Studio and Agency, a scan of a public website you do not look after yet, for example before a first conversation with a business. It is passive like every other scan. Nothing is sent to that business: you review the result and decide what, if anything, to share.' },
  { q: 'What happens when the monthly scans are used up?', a: 'New scans cannot be started until the next calendar month begins or the plan changes. Reports and history you already have stay available.' },
  { q: 'Is the free scan on the home page the same as the Free plan?', a: `Nearly. The home page scan needs no account and visits up to ${FREE_SCAN_LIMITS.maxPages} pages; its report link works for 30 days. The Free plan adds an account, so one site and its reports are kept together and you can scan it up to ${PLANS.free.scansPerMonth} times a month.` },
];

export default function PricingPage() {
  return (
    <>
      <JsonLd data={softwareApplicationLd()} />

      {/* ------------------------------------------------ intro */}
      <Frame as="header" className="grid grid-cols-1 gap-x-10 gap-y-12 pb-16 pt-16 md:pt-24 lg:grid-cols-12 lg:pb-24">
        <div className="lg:col-span-7">
          <h1 className="display-l max-w-[13ch] text-ink">Pay for the watching. The first look is free.</h1>
          <p className="lede mt-8 max-w-[34rem]">
            A scan of your site costs nothing and needs no account. Plans add scheduled re-scans, deeper scans and a longer memory of what changed.
          </p>
        </div>
        <dl className="self-end border-t border-line-strong lg:col-span-4 lg:col-start-9">
          {TERMS.map((t) => (
            <div key={t.k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 border-b border-line py-3.5">
              <dt className="text-sm font-[600] text-ink">{t.k}</dt>
              <dd className="text-sm leading-6 text-ink-2">{t.v}</dd>
            </div>
          ))}
        </dl>
      </Frame>

      {/* ------------------------------------------------ finder */}
      <section aria-labelledby="finder-title" className="border-y border-line bg-surface">
        <Frame className="py-16 md:py-24">
          <h2 id="finder-title" className="display-m max-w-[18ch] text-ink">Which plan fits what you look after?</h2>
          <div className="mt-12 md:mt-16"><PlanFinder /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ comparison */}
      <section id="compare" aria-labelledby="compare-title" className="scroll-mt-20 py-section">
        <Frame>
          <div className="grid grid-cols-1 gap-x-10 gap-y-6 lg:grid-cols-12">
            <h2 id="compare-title" className="display-m text-ink lg:col-span-6">Every limit, one at a time.</h2>
            <p className="body-lg max-w-[32rem] lg:col-span-5 lg:col-start-8 lg:pt-3">
              Open a row to see what the limit means and how the plans compare. These numbers come straight from the product’s plan definitions, and the product enforces them.
            </p>
          </div>
          <div className="mt-12 md:mt-16"><Compare /></div>
          <div className="mt-10"><FullTable /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ planned */}
      <section aria-labelledby="planned-title" className="border-t border-line py-section">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="planned-title" className="display-s max-w-[14ch] text-ink">Not built yet, so not in any plan.</h2>
            <p className="mt-5 max-w-[26rem] text-md leading-7 text-ink-2">
              These are planned. They are listed so you know where the product is going, not as part of what you pay for today.
            </p>
          </div>
          <ul className="border-t border-line-strong lg:col-span-7 lg:col-start-6">
            {PLANNED_ROWS.map((r) => (
              <li key={r.label} className="grid grid-cols-1 gap-x-6 gap-y-2 border-b border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div>
                  <p className="text-md font-[560] text-ink-2">{r.label}</p>
                  <p className="mt-0.5 text-sm text-ink-3">Meant for {r.plans.map((id) => PLANS[id].name).join(', ')}</p>
                </div>
                <Badge tone="untested">Planned</Badge>
              </li>
            ))}
            {checkoutPlanned && (
              <li className="grid grid-cols-1 gap-x-6 gap-y-2 border-b border-line py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div>
                  <p className="text-md font-[560] text-ink-2">Online checkout</p>
                  <p className="mt-0.5 text-sm text-ink-3">Until then, paid plans are activated by hand during early access.</p>
                </div>
                <Badge tone="untested">Planned</Badge>
              </li>
            )}
          </ul>
        </Frame>
      </section>

      {/* ------------------------------------------------ fix-it service */}
      <section aria-labelledby="fix-title" className="border-y border-line" data-theme="dark">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-8 py-20 md:py-28 lg:grid-cols-12">
          <h2 id="fix-title" className="display-m max-w-[12ch] text-ink lg:col-span-6">Rather hand the fixes over?</h2>
          <div className="max-w-[34rem] lg:col-span-5 lg:col-start-8 lg:pt-2">
            <p className="body-lg">
              The report is written so that you, your web builder or your agency can act on it without us. If you have nobody to send it to, a fix-it service is available on request.
            </p>
            <p className="body-lg mt-4">
              Tell us which issues and what the site is built with. We look at the job and send an individual quote: there is no fixed price list, because the work depends on the site. It needs your separate written go-ahead and access you choose to give.
            </p>
            <ArrowLink href="/contact?kind=contact" tone="accent" className="mt-6">Ask about a fix</ArrowLink>
          </div>
        </Frame>
      </section>

      {/* ------------------------------------------------ pricing questions */}
      <section aria-labelledby="pfaq-title" className="py-section">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="pfaq-title" className="display-s max-w-[12ch] text-ink">Before you ask for access.</h2>
            <p className="mt-5 text-md leading-7 text-ink-2">More in <Link href="/faq" className="link">all questions</Link>.</p>
          </div>
          <FaqList items={PRICING_FAQ} className="lg:col-span-7 lg:col-start-6" />
        </Frame>
      </section>

      <ClosingCta title="Start with the free scan.">
        <p>No account and no card. You get a report with evidence for everything it found, and a list of what it could not test.</p>
      </ClosingCta>
    </>
  );
}
