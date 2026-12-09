import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import { FinalCta } from '@/components/marketing/final-cta';
import { JourneyTrace } from '@/components/marketing/journey-trace';
import { Container, Eyebrow, Section, SectionHeader } from '@/components/marketing/layout';
import { ScanForm } from '@/components/marketing/scan-form';
import { SITE, pageMeta } from '@/components/marketing/site';
import { USE_CASES, useCaseBySlug } from '@/components/marketing/use-cases-data';
import { CATEGORY_LABELS } from '@/engine/types';

export const dynamicParams = false;
export function generateStaticParams() { return USE_CASES.map((u) => ({ slug: u.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const u = useCaseBySlug((await params).slug);
  if (!u) return {};
  return pageMeta({ title: u.metaTitle, description: u.metaDescription, path: `/use-cases/${u.slug}` });
}

export default async function UseCasePage({ params }: { params: Promise<{ slug: string }> }) {
  const u = useCaseBySlug((await params).slug);
  if (!u) notFound();
  const idx = USE_CASES.indexOf(u);
  const next = USE_CASES[(idx + 1) % USE_CASES.length];
  return (
    <>
      <div className="paper-grid">
        <Container className="pb-14 pt-12 lg:pb-20 lg:pt-16">
          <Link href="/use-cases" className="inline-flex items-center gap-1.5 text-sm text-ink-2 transition-colors hover:text-ink"><ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />All use cases</Link>
          <div className="mt-8 grid gap-x-6 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <Eyebrow>{u.name}</Eyebrow>
              <h1 className="display mt-5 max-w-[20ch] text-[2.25rem] text-ink sm:text-3xl lg:text-[3.25rem]">{u.headline}</h1>
              <p className="mt-6 max-w-[36rem] text-md leading-7 text-ink-2 sm:text-[1.0625rem]">{u.lead}</p>
              <ScanForm className="mt-8 max-w-[38rem]" />
            </div>
          </div>
          <JourneyTrace className="mt-10 lg:mt-14" title={u.trace.title} caption="Illustration — fictional business" steps={u.trace.steps} />
        </Container>
      </div>

      <Section labelledBy="journeys-title" tone="surface">
        <SectionHeader index="01" eyebrow="Journeys" id="journeys-title" title="The paths a customer takes on this kind of site.">
          <p>{SITE.name} follows each of these as far as a visitor can go by looking and navigating. It stops before anything that would send, book, order or pay.</p>
        </SectionHeader>
        <ol className="mt-12 grid overflow-hidden rounded-lg border border-line lg:mt-16 lg:grid-cols-3 lg:divide-x lg:divide-line">
          {u.journeys.map((j, i) => (
            <li key={j.name} className={`p-6 ${i > 0 ? 'border-t border-line lg:border-t-0' : ''}`}>
              <p className="mono text-2xs text-ink-3">{String(i + 1).padStart(2, '0')}</p>
              <h3 className="mt-2 text-md font-semibold tracking-[-0.015em] text-ink">{j.name}</h3>
              <p className="mono mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-2xs text-ink-2">
                {j.steps.map((s, k) => <span key={s} className="inline-flex items-center gap-1.5">{k > 0 && <ArrowRight size={11} strokeWidth={1.75} aria-hidden="true" className="text-ink-3" />}<span className="rounded-xs border border-line bg-surface-2 px-1.5 py-0.5">{s}</span></span>)}
              </p>
              <p className="eyebrow mt-5">Where it tends to break</p>
              <p className="mt-1.5 text-[0.9375rem] leading-6 text-ink-2">{j.risk}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section labelledBy="failures-title">
        <SectionHeader index="02" eyebrow="Example findings" id="failures-title" title="What a report can look like.">
          <p>These are illustrative examples of findings a scan can produce on a site like this, written the way the report writes them. They are not taken from a real business and they are not statistics about the industry.</p>
        </SectionHeader>
        <ul className="mt-12 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface lg:mt-16">
          {u.failures.map((f, i) => (
            <li key={f.title} className="grid gap-x-6 gap-y-2 p-5 sm:grid-cols-[2rem_1fr] lg:grid-cols-[2rem_minmax(0,1fr)_15rem] lg:items-start lg:p-6">
              <span className="mono hidden pt-0.5 text-2xs text-ink-3 sm:block">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0">
                <h3 className="text-md font-medium text-ink">{f.title}</h3>
                <p className="mt-1 max-w-[38rem] text-[0.9375rem] leading-6 text-ink-2">{f.detail}</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:col-start-2 lg:col-start-3 lg:justify-end lg:pt-0.5">
                <SeverityBadge severity={f.severity} />
                <ConfidenceBadge confidence={f.confidence} />
                <span className="w-full text-2xs text-ink-3 lg:text-right">{CATEGORY_LABELS[f.category]}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-4 rounded-lg border border-dashed border-line-strong p-5 lg:p-6">
          <p className="eyebrow">What a scan does not reach</p>
          <p className="mt-2 max-w-[46rem] text-[0.9375rem] leading-6 text-ink-2">{u.outOfReach}</p>
        </div>
      </Section>

      <section className="border-t border-line bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-4 py-6">
          <p className="text-sm text-ink-2">Next use case</p>
          <Link href={`/use-cases/${next.slug}`} className="inline-flex items-center gap-1.5 text-md font-medium text-ink underline-offset-4 hover:underline">{next.name}<ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" /></Link>
        </Container>
      </section>
      <FinalCta title={`Check your own ${u.slug === 'agencies-and-freelancers' ? 'client site' : 'site'} now.`} />
    </>
  );
}
