import type { Metadata } from 'next';
import Link from 'next/link';
import { IconArrowRight } from '@/components/icons';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { Frame } from '@/components/marketing/layout';
import { SITE, pageMeta } from '@/components/marketing/site';
import { USE_CASES } from '@/components/marketing/use-cases-data';
import s from '@/components/marketing/use-cases/use-cases.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Use cases',
  description: `How ${SITE.name} checks the websites of restaurants, hotels, webshops, gyms, trades, recruiters, agencies and local services: the customer journeys that matter in each, and where they tend to break.`,
  path: '/use-cases',
});

/** The first journey of each industry as a tiny path; on hover it slips at the step where it breaks. */
function MiniPath({ steps, faultAt }: { steps: string[]; faultAt?: number }) {
  const fault = faultAt ?? steps.length - 1;
  return (
    <span className={s.mini} aria-hidden="true">
      {steps.map((st, i) => (
        <span key={st} className="contents">
          {i > 0 && <span className={s.miniSeg} data-after={i > fault ? '' : undefined} />}
          <span className={s.miniNode} data-fault={i === fault ? '' : undefined} data-after={i > fault ? '' : undefined} />
        </span>
      ))}
    </span>
  );
}

export default function UseCasesPage() {
  return (
    <>
      <Frame as="header" className="pb-14 pt-16 md:pt-24 lg:pb-20">
        <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-12">
          <h1 className="display-l max-w-[13ch] text-ink lg:col-span-8">Every trade breaks in its own places.</h1>
          <p className="lede max-w-[30rem] lg:col-span-4 lg:self-end">
            A restaurant loses people at the booking button, a plumber at the phone number, a webshop on the product page. Pick yours to see the routes that matter and where they tend to snap.
          </p>
        </div>
      </Frame>

      <Frame as="section" aria-label="Industries" className="pb-section">
        <ol className="border-b border-line">
          {USE_CASES.map((u, i) => (
            <li key={u.slug} className={s.row}>
              <span className="numeral hidden text-2xl leading-none text-ink-3 lg:block" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <div className="min-w-0">
                <h2 className="display-s text-ink">
                  <Link href={`/use-cases/${u.slug}`} className={s.rowLink}><span className={s.miniName}>{u.name}</span></Link>
                </h2>
                <p className="mt-2 max-w-[34rem] text-md leading-7 text-ink-2 lg:hidden">{u.summary}</p>
              </div>
              <div className="hidden min-w-0 lg:block">
                <p className="max-w-[30rem] text-md leading-7 text-ink-2">{u.summary}</p>
                <p className="mt-3 flex items-center gap-3 text-xs text-ink-3">
                  <span className="w-28 shrink-0"><MiniPath steps={u.journeys[0].steps} faultAt={u.journeys[0].faultAt} /></span>
                  {u.journeys[0].name}
                </p>
              </div>
              <span className="self-center justify-self-end text-ink" aria-hidden="true"><IconArrowRight size={24} /></span>
            </li>
          ))}
        </ol>
        <p className="mt-6 max-w-[40rem] text-sm leading-6 text-ink-3">
          The examples on these pages are illustrative. They describe kinds of problems the scanner detects, not real businesses, and they are not statistics.
        </p>
      </Frame>

      <ClosingCta title="Or skip ahead and scan your own.">
        <p>Whatever your trade, the free scan follows the same routes a customer would, at phone and desktop size.</p>
      </ClosingCta>
    </>
  );
}
