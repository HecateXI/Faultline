import type { Metadata } from 'next';
import Link from 'next/link';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { ALL_FAQ, FAQ_GROUPS } from '@/components/marketing/faq-data';
import { FaqList } from '@/components/marketing/faq/faq-list';
import { Frame, JsonLd } from '@/components/marketing/layout';
import { SITE, pageMeta } from '@/components/marketing/site';
import { faqLd } from '@/components/marketing/structured-data';

export const metadata: Metadata = pageMeta({
  title: 'Questions and answers',
  description: `How ${SITE.name} scans a website, what the report means, how plans and payment work during early access, and what to do if your site was scanned.`,
  path: '/faq',
});

export default function FaqPage() {
  return (
    <>
      <JsonLd data={faqLd(ALL_FAQ)} />
      <Frame as="header" className="pb-12 pt-16 md:pt-24 lg:pb-16">
        <h1 className="display-l max-w-[14ch] text-ink">Straight answers, before you scan.</h1>
        <p className="lede mt-6 max-w-[36rem]">
          {ALL_FAQ.length} questions people ask about the scan, the report, the plans, and what happens when {SITE.name} visits a site.
        </p>
      </Frame>

      <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 pb-section lg:grid-cols-12">
        <nav aria-label="Topics" className="lg:col-span-3">
          <ol className="border-t border-line-strong lg:sticky lg:top-24">
            {FAQ_GROUPS.map((g, i) => (
              <li key={g.id} className="border-b border-line">
                <a href={`#${g.id}`} className="group grid min-h-12 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 py-2 text-md text-ink-2 hover:text-ink">
                  <span className="numeral text-sm text-ink-3" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span className="font-[560] transition-transform duration-(--dur-base) ease-settle group-hover:translate-x-1">{g.title}</span>
                  <span className="text-xs tabular text-ink-3">{g.items.length}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="min-w-0 space-y-20 lg:col-span-8 lg:col-start-5">
          {FAQ_GROUPS.map((g, i) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-t`} className="scroll-mt-24">
              <h2 id={`${g.id}-t`} className="display-s flex items-baseline gap-4 text-ink">
                <span className="numeral text-xl text-ink-3" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{g.title}
              </h2>
              <FaqList items={g.items} size="lg" className="mt-6" />
            </section>
          ))}
          <p className="text-md text-ink-2">Something else? <Link href="/contact" className="link">Write to a person</Link>; we reply by email.</p>
        </div>
      </Frame>

      <ClosingCta title="The quickest answer is your own report.">
        <p>Free and without an account. It shows what a customer runs into, with evidence, and what could not be tested.</p>
      </ClosingCta>
    </>
  );
}
