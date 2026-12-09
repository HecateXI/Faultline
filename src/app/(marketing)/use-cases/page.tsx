import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { FinalCta } from '@/components/marketing/final-cta';
import { Container, PageHero } from '@/components/marketing/layout';
import { SITE, pageMeta } from '@/components/marketing/site';
import { USE_CASES } from '@/components/marketing/use-cases-data';

export const metadata: Metadata = pageMeta({
  title: 'Use cases by industry',
  description: `How ${SITE.name} checks websites for restaurants, hotels, webshops, gyms, trades, recruitment, agencies and local services: the journeys it follows and the failures it can find.`,
  path: '/use-cases',
});

export default function UseCasesIndex() {
  return (
    <>
      <PageHero
        eyebrow="Use cases"
        title="The same scan, read through your kind of business."
        lead="A broken link means something different to a restaurant than to a webshop. Each page below follows the journeys that matter in one industry and shows the kind of failure a scan can surface. The examples are illustrations, not statistics."
      />
      <div className="border-t border-line bg-surface">
        <Container className="py-14 lg:py-20">
          <ul className="grid overflow-hidden rounded-lg border border-line sm:grid-cols-2">
            {USE_CASES.map((u, i) => (
              <li key={u.slug} className={['border-line', i > 0 ? 'border-t' : '', i === 1 ? 'sm:border-t-0' : '', i % 2 === 1 ? 'sm:border-l' : ''].join(' ')}>
                <Link href={`/use-cases/${u.slug}`} className="group flex h-full flex-col p-6 transition-colors duration-150 hover:bg-surface-2 focus-visible:outline-offset-[-2px] lg:p-8">
                  <span className="mono text-2xs text-ink-3">{String(i + 1).padStart(2, '0')}</span>
                  <span className="mt-2 flex items-center justify-between gap-4">
                    <span className="text-lg font-semibold tracking-[-0.02em] text-ink">{u.name}</span>
                    <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-ink" />
                  </span>
                  <span className="mt-2 max-w-[30rem] text-[0.9375rem] leading-6 text-ink-2">{u.summary}</span>
                  <span className="mono mt-5 flex flex-wrap gap-x-2 gap-y-1 text-2xs text-ink-3">
                    {u.journeys.map((j, k) => <span key={j.name}>{k > 0 && <span aria-hidden="true" className="mr-2">·</span>}{j.name}</span>)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </div>
      <FinalCta />
    </>
  );
}
