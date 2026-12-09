import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Badge, ConfidenceBadge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { CAPABILITIES } from '@/components/marketing/capabilities';
import { ALL_FAQ, FAQ_TEASER } from '@/components/marketing/faq-data';
import { FaqList } from '@/components/marketing/faq-list';
import { JourneyTrace } from '@/components/marketing/journey-trace';
import { Container, Eyebrow, JsonLd, Section, SectionHeader, SpecSheet } from '@/components/marketing/layout';
import { PlanStrip } from '@/components/marketing/pricing';
import { ReportDemo } from '@/components/marketing/report-demo';
import { FinalCta } from '@/components/marketing/final-cta';
import { ScanForm } from '@/components/marketing/scan-form';
import { PLAN_ORDER, SITE, pageMeta, siteUrl } from '@/components/marketing/site';
import { EvidenceVignette, RankVignette, VisitVignette } from '@/components/marketing/vignettes';
import { CATEGORY_LABELS, VIEWPORTS } from '@/engine/types';
import { FREE_SCAN_LIMITS, PLANS } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'Faultline — Find out what is broken on your website before customers do',
  description: SITE.description,
  path: '/',
  absoluteTitle: true,
});

const STEPS = [
  { n: '01', title: 'It visits your site like a customer', body: 'A real browser opens your pages at phone size and at desktop size, follows your own links, and waits politely between requests. It reads and looks. It never types, submits or signs in.', vignette: <VisitVignette /> },
  { n: '02', title: 'It records the evidence', body: 'Every problem is kept with what proves it: a screenshot with the spot marked, the address, the status code, the exact words on the page. If there is no evidence, it is not reported.', vignette: <EvidenceVignette /> },
  { n: '03', title: 'It ranks what to fix first', body: 'Issues are ordered by how badly they block someone from contacting, booking or buying, with a plain note on what to do and how hard it is likely to be.', vignette: <RankVignette /> },
];

const BOUNDARIES: Array<{ tag: 'Never' | 'Always'; title: string; body: string }> = [
  { tag: 'Never', title: 'Submits a form, books or orders', body: 'It checks that your form can be found and used. It does not send it, so no test enquiries land in your inbox.' },
  { tag: 'Never', title: 'Logs in', body: 'Only pages any visitor can open without a password are visited.' },
  { tag: 'Never', title: 'Tests for security vulnerabilities', body: 'Faultline is not a penetration test and does not probe, guess addresses or try inputs.' },
  { tag: 'Always', title: 'Respects robots.txt', body: 'If your site asks crawlers to stay out of a page, or out entirely, the scanner stays out and says so in the report.' },
  { tag: 'Always', title: 'Identifies itself', body: 'Requests carry the name FaultlineBot and a link to a page that explains it and how to block it.' },
  { tag: 'Never', title: 'Claims to know what you lost', body: 'No invented euro figures. The report describes what a customer would run into, and how sure we are.' },
];

export default function HomePage() {
  const url = siteUrl();
  const teaser = FAQ_TEASER.map((q) => ALL_FAQ.find((f) => f.q === q)).filter((f) => f !== undefined);
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@graph': [
          { '@type': 'Organization', '@id': `${url}/#org`, name: SITE.name, url, slogan: SITE.tagline, description: SITE.description },
          { '@type': 'WebSite', '@id': `${url}/#site`, name: SITE.name, url, publisher: { '@id': `${url}/#org` } },
          {
            '@type': 'SoftwareApplication', name: SITE.name, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url, description: SITE.description, publisher: { '@id': `${url}/#org` },
            offers: PLAN_ORDER.map((id) => ({ '@type': 'Offer', name: PLANS[id].name, price: String(PLANS[id].priceEur), priceCurrency: 'EUR', url: `${url}/pricing`, description: `${PLANS[id].maxSites} website(s), ${PLANS[id].scansPerMonth} scans per month, up to ${PLANS[id].scan.maxPages} pages per scan. Introductory price per month, excluding VAT.` })),
          },
        ],
      }} />

      {/* Hero */}
      <div id="scan" className="paper-grid scroll-mt-14">
        <Container className="pb-16 pt-14 sm:pt-20 lg:pb-24 lg:pt-24">
          <div className="grid gap-x-6 gap-y-12 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <Eyebrow>A crash-test for your website · read-only</Eyebrow>
              <h1 className="display mt-6 text-[2.5rem] text-ink sm:text-[3.25rem] lg:text-[4.25rem] lg:leading-[1]">
                Find out what&apos;s broken in your business. <span className="text-ink-3 lg:block">Before a customer does.</span>
              </h1>
              <p className="mt-7 max-w-[35rem] text-md leading-7 text-ink-2 sm:text-[1.0625rem]">
                Faultline visits your website the way a customer would, on a phone and on a desktop. It finds what is broken or contradictory, shows you the evidence, and tells you what to fix first.
              </p>
              <ScanForm className="mt-9 max-w-[38rem]" />
            </div>
            <div className="lg:col-span-4 lg:pt-11">
              <SpecSheet title="A free scan, exactly" rows={[
                { k: 'Pages visited', v: `up to ${FREE_SCAN_LIMITS.maxPages}` },
                { k: 'Phone screen', v: `${VIEWPORTS.mobile.width} × ${VIEWPORTS.mobile.height}` },
                { k: 'Desktop screen', v: `${VIEWPORTS.desktop.width} × ${VIEWPORTS.desktop.height}` },
                { k: 'Links checked', v: `up to ${FREE_SCAN_LIMITS.maxLinkChecks}` },
                { k: 'Time limit', v: `${FREE_SCAN_LIMITS.maxDurationMs / 1000} s` },
                { k: 'Forms submitted', v: '0' },
                { k: 'Logins attempted', v: '0' },
              ]} />
            </div>
          </div>

          <div className="mt-14 lg:mt-20">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">This is what you get back</h2>
              <p className="text-sm text-ink-2">Select an issue to see its evidence. The business is made up.</p>
            </div>
            <ReportDemo />
            <JourneyTrace className="mt-4" title="Journey trace · booking an appointment on a phone" caption="northquay-physio.example" />
          </div>
        </Container>
      </div>

      {/* How it works */}
      <Section id="how-it-works" labelledBy="how-title" tone="surface">
        <SectionHeader index="01" eyebrow="How it works" id="how-title" title="Three steps, no setup.">
          <p>You enter an address. Nothing is installed on your site and nobody needs a password. The scan takes about as long as making a coffee.</p>
        </SectionHeader>
        <ol className="mt-12 grid overflow-hidden rounded-lg border border-line bg-surface lg:mt-16 lg:grid-cols-3 lg:divide-x lg:divide-line">
          {STEPS.map((s, i) => (
            <li key={s.n} className={i > 0 ? 'border-t border-line lg:border-t-0' : undefined}>
              {s.vignette}
              <div className="p-5 lg:p-6">
                <p className="mono text-2xs text-ink-3">{s.n}</p>
                <h3 className="mt-2 text-md font-semibold tracking-[-0.015em] text-ink">{s.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-6 text-ink-2">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* What it checks */}
      <Section id="checks" labelledBy="checks-title">
        <SectionHeader index="02" eyebrow="What it checks" id="checks-title" title="Eight questions a customer never asks out loud.">
          <p>Each scan is scored in eight categories. These are the checks behind them. It is not an SEO audit and it does not look at your analytics: it looks at the site itself.</p>
        </SectionHeader>
        <div className="mt-12 grid overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
          {CAPABILITIES.map((c, i) => (
            <div key={c.category} className={[
              'p-5 lg:p-6',
              i > 0 ? 'border-t border-line' : '',
              i === 1 ? 'sm:border-t-0' : '',
              i % 2 === 1 ? 'sm:border-l' : '',
              i < 4 ? 'lg:border-t-0' : '',
              i % 4 !== 0 ? 'lg:border-l' : 'lg:border-l-0',
            ].join(' ')}>
              <p className="mono text-2xs text-ink-3">{String(i + 1).padStart(2, '0')}</p>
              <h3 className="mt-2 text-md font-semibold tracking-[-0.015em] text-ink">{CATEGORY_LABELS[c.category]}</h3>
              <p className="mt-0.5 text-sm text-ink-3">{c.question}</p>
              <ul className="mt-4 space-y-2.5 border-t border-line pt-4">
                {c.checks.map((t) => (
                  <li key={t} className="relative pl-4 text-sm leading-5 text-ink-2 before:absolute before:left-0 before:top-[0.6em] before:h-px before:w-2 before:bg-ink-3">{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-x-6 gap-y-6 rounded-lg border border-line bg-surface p-5 lg:grid-cols-12 lg:p-6">
          <div className="lg:col-span-3">
            <h3 className="text-md font-semibold tracking-[-0.015em] text-ink">How sure are we?</h3>
            <p className="mt-1.5 text-sm leading-5 text-ink-2">Every result carries one of three labels. Missing data is never counted as a pass or as a fail.</p>
          </div>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-3 lg:col-span-9">
            <div>
              <dt><ConfidenceBadge confidence="confirmed" /></dt>
              <dd className="mt-2 text-sm leading-5 text-ink-2">The scanner saw the failure itself and kept the proof. A link answered 404. A button could not be tapped.</dd>
            </div>
            <div>
              <dt><ConfidenceBadge confidence="suspected" /></dt>
              <dd className="mt-2 text-sm leading-5 text-ink-2">A strong signal that needs a human eye. Two prices differ, and only you know which one is right.</dd>
            </div>
            <div>
              <dt><Badge tone="untested">Not tested</Badge></dt>
              <dd className="mt-2 text-sm leading-5 text-ink-2">The check could not run, for example because robots.txt kept the scanner out. It is listed, and left out of the score.</dd>
            </div>
          </dl>
        </div>
      </Section>

      {/* What it does not do */}
      <Section id="limits" labelledBy="limits-title" tone="surface">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Eyebrow index="03">Boundaries</Eyebrow>
            <h2 id="limits-title" className="display mt-4 max-w-[14ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">What Faultline does not do.</h2>
            <p className="mt-5 max-w-[26rem] text-md leading-7 text-ink-2">A tool that visits other people&apos;s websites should be clear about where it stops. These limits are built into the scanner, not left to good intentions.</p>
            <Link href="/bot" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink underline-offset-4 hover:underline">Read exactly how the scanner behaves <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" /></Link>
          </div>
          <ul className="divide-y divide-line border-y border-line lg:col-span-7 lg:col-start-6">
            {BOUNDARIES.map((b) => (
              <li key={b.title} className="grid grid-cols-[4.25rem_1fr] gap-x-4 py-4 sm:grid-cols-[5.5rem_1fr]">
                <span className={`mono pt-[3px] text-2xs uppercase tracking-[0.08em] ${b.tag === 'Never' ? 'text-critical-ink' : 'text-pass-ink'}`}>{b.tag}</span>
                <div>
                  <h3 className="text-md font-medium text-ink">{b.title}</h3>
                  <p className="mt-1 max-w-[34rem] text-[0.9375rem] leading-6 text-ink-2">{b.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Who it's for */}
      <Section id="for" labelledBy="for-title">
        <SectionHeader index="04" eyebrow="Who it is for" id="for-title" title="For people who answer for a website, not people who build them.">
          <p>You do not need to know what a status code is. The report says what a customer runs into, in ordinary words, and keeps the technical detail for whoever does the fixing.</p>
        </SectionHeader>
        <div className="mt-12 grid overflow-hidden rounded-lg border border-line bg-surface lg:mt-16 lg:grid-cols-2 lg:divide-x lg:divide-line">
          {[
            { eyebrow: 'Business owners', title: 'Know before a customer tells you. Or doesn’t.', points: [
              ['See your site as a stranger on a phone sees it', 'Not the way it looks on your own laptop, logged in, with everything cached.'],
              ['Get a short list, not a 90-page audit', 'The few things that block a booking or an enquiry come first.'],
              ['Hand the evidence to whoever fixes it', 'A screenshot, an address and one sentence are enough to act on.'],
            ], href: '/use-cases', cta: 'See examples for your kind of business' },
            { eyebrow: 'Agencies and freelancers', title: 'Catch it on a client site before the client does.', points: [
              ['All client sites in one workspace', 'Labelled per client, scanned on a schedule, with a history of what changed.'],
              ['Reports under your own name', 'White-label reports on the Agency plan, shareable by link.'],
              ['A responsible way to open a conversation', 'Scan a prospect’s public site, review every finding yourself, then decide what to send.'],
            ], href: '/agencies', cta: 'How agencies use Faultline' },
          ].map((col, i) => (
            <div key={col.eyebrow} className={`flex flex-col p-6 lg:p-8 ${i > 0 ? 'border-t border-line lg:border-t-0' : ''}`}>
              <p className="eyebrow">{col.eyebrow}</p>
              <h3 className="mt-3 max-w-[20ch] text-xl font-semibold leading-7 tracking-[-0.025em] text-ink">{col.title}</h3>
              <dl className="mt-6 flex-1 divide-y divide-line border-y border-line">
                {col.points.map(([t, d]) => (
                  <div key={t} className="py-3.5">
                    <dt className="text-[0.9375rem] font-medium text-ink">{t}</dt>
                    <dd className="mt-0.5 text-sm leading-5 text-ink-2">{d}</dd>
                  </div>
                ))}
              </dl>
              <Link href={col.href} className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink underline-offset-4 hover:underline">{col.cta} <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" /></Link>
            </div>
          ))}
        </div>
      </Section>

      {/* Pricing teaser */}
      <Section id="pricing" labelledBy="pricing-title" tone="surface">
        <SectionHeader index="05" eyebrow="Pricing" id="pricing-title" title="One scan is free. Watching continuously is the product.">
          <p>Sites break quietly: a plugin update, a new banner, a price changed on one page and not the other. Paid plans re-scan on a schedule and keep the history. Prices are introductory and exclude VAT.</p>
        </SectionHeader>
        <div className="mt-12 lg:mt-16"><PlanStrip /></div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-[40rem] text-sm text-ink-2">Online checkout is not live yet. During early access, paid plans are activated by hand after a short conversation.</p>
          <Link href="/pricing" className={buttonClass('secondary', 'lg')}>Compare plans in full <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" /></Link>
        </div>
      </Section>

      {/* FAQ teaser */}
      <Section id="questions" labelledBy="faq-title">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Eyebrow index="06">Questions</Eyebrow>
            <h2 id="faq-title" className="display mt-4 max-w-[14ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">Fair things to ask first.</h2>
            <Link href="/faq" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent-ink underline-offset-4 hover:underline">All questions and answers <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" /></Link>
          </div>
          <div className="lg:col-span-7 lg:col-start-6"><FaqList items={teaser} /></div>
        </div>
      </Section>

      <FinalCta />
    </>
  );
}
