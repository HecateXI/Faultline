import type { Metadata } from 'next';
import Link from 'next/link';
import { ALL_FAQ, FAQ_GROUPS } from '@/components/marketing/faq-data';
import { FaqList } from '@/components/marketing/faq-list';
import { FinalCta } from '@/components/marketing/final-cta';
import { Container, JsonLd, PageHero } from '@/components/marketing/layout';
import { SITE, pageMeta } from '@/components/marketing/site';

export const metadata: Metadata = pageMeta({
  title: 'Questions and answers',
  description: `What a ${SITE.name} scan does and does not do to your website, how the report and score work, how plans are activated, and how to opt out of scans.`,
  path: '/faq',
});

export default function FaqPage() {
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: ALL_FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      }} />
      <PageHero eyebrow="FAQ" title="Questions worth asking before you scan." lead="Short, straight answers. If yours is not here, ask it on the contact page and a person will reply." />
      <div className="border-t border-line bg-surface">
        <Container className="py-14 lg:py-20">
          <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
            <nav aria-label="FAQ sections" className="lg:col-span-3">
              <div className="lg:sticky lg:top-24">
                <p className="eyebrow">On this page</p>
                <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 lg:block lg:space-y-1">
                  {FAQ_GROUPS.map((g) => <li key={g.id}><a href={`#${g.id}`} className="inline-block py-1 text-sm text-ink-2 transition-colors hover:text-ink">{g.title}</a></li>)}
                </ul>
                <p className="mt-8 hidden max-w-[16rem] text-sm leading-6 text-ink-2 lg:block">Still unsure? <Link href="/contact" className="text-accent-ink underline underline-offset-4">Ask a person</Link>.</p>
              </div>
            </nav>
            <div className="space-y-14 lg:col-span-8 lg:col-start-5">
              {FAQ_GROUPS.map((g, i) => (
                <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="scroll-mt-24">
                  <p className="mono text-2xs text-ink-3">{String(i + 1).padStart(2, '0')}</p>
                  <h2 id={`${g.id}-title`} className="mt-1.5 text-xl font-semibold tracking-[-0.025em] text-ink">{g.title}</h2>
                  <FaqList items={g.items} className="mt-5" />
                </section>
              ))}
            </div>
          </div>
        </Container>
      </div>
      <FinalCta />
    </>
  );
}
