import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/button';
import { IconArrowRight } from '@/components/icons';
import { BrandPreview } from '@/components/marketing/agencies/brand-preview';
import { Workspace } from '@/components/marketing/agencies/workspace';
import s from '@/components/marketing/agencies/agencies.module.css';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { FaqList } from '@/components/marketing/faq/faq-list';
import { Frame } from '@/components/marketing/layout';
import { SITE, earlyAccessHref, euro, historyLabel, pageMeta, scheduleLabel } from '@/components/marketing/site';
import { PLANS, type PlanId } from '@/lib/plans';

const AGENCY_PLANS: PlanId[] = ['studio', 'agency'];

export const metadata: Metadata = pageMeta({
  title: 'For agencies and freelancers',
  description: `Client websites in one workspace, re-scanned on a schedule, with reports under your own name. ${PLANS.studio.name} (${euro(PLANS.studio.priceEur)}) and ${PLANS.agency.name} (${euro(PLANS.agency.priceEur)}) per month, introductory, excluding VAT.`,
  path: '/agencies',
});

const ROWS: Array<{ label: string; get: (id: PlanId) => string }> = [
  { label: 'Price per month', get: (id) => `${euro(PLANS[id].priceEur)}` },
  { label: 'Client sites', get: (id) => `${PLANS[id].maxSites}` },
  { label: 'Scans a month', get: (id) => `${PLANS[id].scansPerMonth}` },
  { label: 'Prospect scans a month', get: (id) => `${PLANS[id].prospectScansPerMonth}` },
  { label: 'Pages per scan', get: (id) => `up to ${PLANS[id].scan.maxPages}` },
  { label: 'Re-scans', get: (id) => scheduleLabel(id) },
  { label: 'History', get: (id) => historyLabel(PLANS[id].historyDays) },
  { label: 'Team seats', get: (id) => `${PLANS[id].seats}` },
  { label: 'Reports under your name', get: (id) => (PLANS[id].whiteLabelReports ? 'Yes' : 'No') },
  { label: 'PDF export', get: (id) => (PLANS[id].pdfExport ? 'Yes' : 'No') },
];

const AGENCY_FAQ = [
  { q: 'Do my clients see the name of the scanner?', a: `Not on a white-label report. The header carries your name and colour and the footer carries your text. The scanner still identifies itself to websites as ${SITE.name}'s bot while it visits, so site owners can always see who called.` },
  { q: 'How do I show a client their report?', a: 'Share a private report link. It opens without an account, expires after 30 days by default and can be withdrawn at any time.' },
  { q: 'Is a prospect scan allowed?', a: 'It looks at a public website the way a visitor would: no forms are sent, no logins, no load testing, and robots.txt is respected. Site owners can opt out of all scans. What you do with the result is your decision; nothing goes to the business unless you send it.' },
  { q: `What if I need more than ${PLANS.agency.maxSites} client sites?`, a: 'Tell us how many. During early access plans are switched on by hand, so a larger setup is a conversation, not a form.' },
];

export default function AgenciesPage() {
  return (
    <>
      {/* ------------------------------------------------ intro */}
      <Frame as="header" className="pb-12 pt-16 md:pt-24">
        <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-12">
          <h1 className="display-l max-w-[13ch] text-ink lg:col-span-8">Every client site, in one quiet view.</h1>
          <div className="lg:col-span-4 lg:self-end">
            <p className="lede max-w-[30rem]">
              {PLANS.studio.name} and {PLANS.agency.name} keep your clients’ websites in one workspace. Each one is re-scanned on schedule, so you see what broke, what got fixed and what came back, without opening ten sites by hand.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ButtonLink href={earlyAccessHref('agency')} variant="primary" size="lg" className="max-md:h-11" iconRight={<IconArrowRight size={16} />}>Book a demo</ButtonLink>
              <ButtonLink href="#plans" variant="ghost" size="lg" className="max-md:h-11">See the two plans</ButtonLink>
            </div>
          </div>
        </div>
      </Frame>

      {/* ------------------------------------------------ workspace visual */}
      <section aria-labelledby="ws-title" className="border-y border-line bg-surface">
        <Frame className="py-12 md:py-16">
          <h2 id="ws-title" className="sr-only">The workspace</h2>
          <Workspace />
        </Frame>
      </section>

      {/* ------------------------------------------------ white label */}
      <section aria-labelledby="wl-title" className="py-section">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="wl-title" className="display-m max-w-[11ch] text-ink">Reports under your own name.</h2>
            <p className="body-lg mt-6 max-w-[30rem]">
              On {PLANS.studio.name} and {PLANS.agency.name}, the reports you share carry your name in the header, your colour and a footer line you write. The evidence, the method and the honesty rules stay the same.
            </p>
            <p className="mt-5 max-w-[30rem] text-sm leading-6 text-ink-3">
              Your colour is adjusted where needed so text stays readable in light and dark. Reports can also be saved as PDF.
            </p>
          </div>
          <div className="lg:col-span-6 lg:col-start-7"><BrandPreview /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ prospect scans */}
      <section aria-labelledby="prospect-title" className="border-t border-line py-section">
        <Frame>
          <h2 id="prospect-title" className="display-m max-w-[18ch] text-ink">Look before the first conversation.</h2>
          <p className="body-lg mt-6 max-w-[36rem]">
            A prospect scan is a scan of a public website you do not look after yet, for example a business you would like to work with. It is as passive as every other scan.
          </p>
          <ol className={`${s.path} mt-14 grid grid-cols-1 gap-y-10 lg:grid-cols-3 lg:gap-x-10`}>
            <span className={s.pathLine} aria-hidden="true" />
            {[
              { t: 'Scan the public site', b: 'The scanner visits a few pages like a visitor would. No forms, no logins, robots.txt respected.' },
              { t: 'Review every finding', b: 'You read the report first: the evidence, what is confirmed, what is only suspected, what could not be tested.' },
              { t: 'Decide what to share', b: 'Nothing is sent to the business. If you reach out, what you say and when is up to you.' },
            ].map((x, i) => (
              <li key={x.t} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-4 lg:block">
                <span className={s.stop} data-end={i === 2 ? '' : undefined} aria-hidden="true">{i + 1}</span>
                <div className="lg:mt-6">
                  <h3 className="title text-xl text-ink">{x.t}</h3>
                  <p className="mt-2 max-w-[22rem] text-md leading-7 text-ink-2">{x.b}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-14 max-w-[44rem] border-l-2 border-line-strong pl-5">
            <p className="text-md font-[600] text-ink">Early access</p>
            <p className="mt-1 text-sm leading-6 text-ink-2">
              The prospect-scan allowance is part of both plans, but starting one from the workspace is not switched on yet. Until it is, ask us and we can start it for you and pass on the private report link.
            </p>
          </div>
        </Frame>
      </section>

      {/* ------------------------------------------------ plans */}
      <section id="plans" aria-labelledby="plans-title" className="scroll-mt-20 border-y border-line py-section" data-theme="dark">
        <Frame>
          <h2 id="plans-title" className="display-m max-w-[16ch] text-ink">Two plans for client work.</h2>
          <p className="body-lg mt-5 max-w-[34rem]">Monthly, introductory and excluding VAT. Online checkout is not live: we reply personally and switch the plan on by hand.</p>
          <div className="relative mt-12 overflow-x-auto" role="region" aria-label="Studio and Agency compared, scrollable" tabIndex={0}>
            <table className="w-full min-w-[34rem] border-collapse text-left">
              <caption className="sr-only">{PLANS.studio.name} and {PLANS.agency.name} compared</caption>
              <thead>
                <tr className="border-b border-line-strong">
                  <th scope="col" className="w-[40%] pb-5 align-bottom text-sm font-[500] text-ink-3">Limit</th>
                  {AGENCY_PLANS.map((id) => (
                    <th key={id} scope="col" className="pb-5 align-bottom">
                      <span className="display-s block text-ink">{PLANS[id].name}</span>
                      <span className="mt-1 block text-sm font-[450] text-ink-2">{PLANS[id].audience}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r, i) => (
                  <tr key={r.label} className="border-b border-line">
                    <th scope="row" className="py-3.5 pr-4 text-sm font-[500] text-ink-2">{r.label}</th>
                    {AGENCY_PLANS.map((id) => (
                      <td key={id} className={`py-3.5 pr-4 text-ink ${i === 0 ? 'numeral text-3xl' : 'text-md tabular'}`}>{r.get(id)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-[40%_1fr_1fr] sm:gap-x-0">
            <span className="hidden sm:block" />
            {AGENCY_PLANS.map((id) => (
              <div key={id} className="sm:pr-4">
                <ButtonLink href={earlyAccessHref(id)} variant={id === 'agency' ? 'accent' : 'secondary'} size="lg" className="w-full max-md:h-11 sm:w-auto">
                  Request {PLANS[id].name}
                </ButtonLink>
              </div>
            ))}
          </div>
        </Frame>
      </section>

      {/* ------------------------------------------------ questions */}
      <section aria-labelledby="afaq-title" className="py-section">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <h2 id="afaq-title" className="display-s max-w-[12ch] text-ink lg:col-span-4">Agency questions.</h2>
          <FaqList items={AGENCY_FAQ} className="lg:col-span-7 lg:col-start-6" />
        </Frame>
      </section>

      <ClosingCta title="Try it on one client site first.">
        <p>The free scan needs no account. Run it on a site you look after and read the report before you decide anything.</p>
      </ClosingCta>
    </>
  );
}
