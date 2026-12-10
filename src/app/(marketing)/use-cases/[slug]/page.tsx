import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CATEGORY_ICON, IconArrowRight } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { Frame } from '@/components/marketing/layout';
import { ScanForm } from '@/components/marketing/scan-form';
import { pageMeta } from '@/components/marketing/site';
import { USE_CASES, useCaseBySlug } from '@/components/marketing/use-cases-data';
import { JourneyPaths } from '@/components/marketing/use-cases/journey-paths';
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
  const forAgencies = u.slug === 'agencies-and-freelancers';

  return (
    <>
      {/* ------------------------------------------------ intro + scan */}
      <Frame as="header" className="pb-16 pt-10 md:pt-14 lg:pb-24">
        <nav aria-label="Breadcrumb" className="text-sm text-ink-2">
          <ol className="flex flex-wrap items-center gap-x-2">
            <li><Link href="/use-cases" className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline md:min-h-0">Use cases</Link></li>
            <li aria-hidden="true" className="text-ink-3">/</li>
            <li aria-current="page" className="text-ink">{u.name}</li>
          </ol>
        </nav>
        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-10 md:mt-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="display-l max-w-[16ch] text-ink">{u.headline}</h1>
            <p className="lede mt-7 max-w-[36rem]">{u.lead}</p>
          </div>
          <div className="lg:col-span-5 lg:self-end">
            <ScanForm label="Your website address" note={forAgencies ? 'Free. Try it on a client site you look after. Phone and desktop.' : undefined} />
          </div>
        </div>
      </Frame>

      {/* ------------------------------------------------ journeys */}
      <section aria-labelledby="journeys-title" className="border-y border-line bg-surface">
        <Frame className="py-16 md:py-24">
          <h2 id="journeys-title" className="display-m max-w-[20ch] text-ink">{forAgencies ? 'The routes your work depends on.' : 'The routes a customer takes, and where they snap.'}</h2>
          <div className="mt-10 md:mt-14"><JourneyPaths journeys={u.journeys} industry={u.name} /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ illustrative failures */}
      <section aria-labelledby="fail-title" className="py-section">
        <Frame>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
            <h2 id="fail-title" className="display-m max-w-[18ch] text-ink">What a scan can turn up.</h2>
            <p className="max-w-[24rem] text-sm leading-6 text-ink-3">Illustrative examples of problems the scanner detects. Not findings from a real business, and not statistics.</p>
          </div>
          <ol className="mt-12 border-t border-line-strong">
            {u.failures.map((f, i) => {
              const Icon = CATEGORY_ICON[f.category];
              return (
                <li key={f.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 border-b border-line py-6 md:grid-cols-[3.5rem_minmax(0,6fr)_minmax(0,5fr)] md:gap-x-8">
                  <span className="numeral pt-0.5 text-2xl leading-none text-ink-3" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <SeverityBadge severity={f.severity} />
                      <ConfidenceBadge confidence={f.confidence} />
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">{Icon && <Icon size={14} className="text-ink-3" />}{CATEGORY_LABELS[f.category]}</span>
                    </div>
                    <h3 className="title mt-3 text-lg leading-snug text-ink md:text-xl">{f.title}</h3>
                  </div>
                  <p className="col-start-2 mt-2 max-w-[32rem] text-md leading-7 text-ink-2 md:col-start-3 md:mt-0 md:pt-9">{f.detail}</p>
                </li>
              );
            })}
          </ol>
        </Frame>
      </section>

      {/* ------------------------------------------------ out of reach */}
      <section aria-labelledby="reach-title" className="border-y border-line" data-theme="dark">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-6 py-20 md:py-28 lg:grid-cols-12">
          <h2 id="reach-title" className="display-s max-w-[14ch] text-ink lg:col-span-5">What it will not do.</h2>
          <p className="body-lg max-w-[36rem] lg:col-span-6 lg:col-start-7">{u.outOfReach}</p>
        </Frame>
      </section>

      {/* ------------------------------------------------ next industry */}
      <nav aria-label="Next use case" className="border-b border-line">
        <Frame>
          <Link href={`/use-cases/${next.slug}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 py-12 md:py-16">
            <span>
              <span className="block text-sm text-ink-3">Next</span>
              <span className="display-m mt-2 block text-ink transition-transform duration-(--dur-base) ease-settle group-hover:translate-x-2">{next.name}</span>
              <span className="mt-2 block max-w-[40rem] text-md text-ink-2">{next.summary}</span>
            </span>
            <IconArrowRight size={32} className="text-ink transition-transform duration-(--dur-base) ease-settle group-hover:translate-x-1.5" />
          </Link>
        </Frame>
      </nav>

      <ClosingCta title={forAgencies ? 'Start with one client site.' : 'Check your own site now.'}>
        <p>Free, without an account. You get the evidence for every problem and a list of what could not be tested.</p>
      </ClosingCta>
    </>
  );
}
