import type { ReactNode } from 'react';
import { Container, Eyebrow, Prose } from './layout';

export interface LegalSection { id: string; title: string; body: ReactNode }

/** Layout for policy drafts: a visible draft notice, a section index and long-form text. */
export function LegalPage({ eyebrow, title, lead, version, sections }: { eyebrow: string; title: string; lead: ReactNode; version: string; sections: LegalSection[] }) {
  return (
    <>
      <div className="paper-grid">
        <Container className="pb-12 pt-16 lg:pb-16 lg:pt-24">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="display mt-5 max-w-[20ch] text-[2.25rem] text-ink sm:text-3xl lg:text-[3.25rem]">{title}</h1>
          <p className="mt-6 max-w-[38rem] text-md leading-7 text-ink-2">{lead}</p>
          <div role="note" className="mt-8 flex max-w-[44rem] gap-3 rounded-md border border-dashed border-medium/60 bg-medium-soft px-4 py-3 text-sm leading-6 text-medium-ink">
            <span className="mono shrink-0 pt-px text-2xs uppercase leading-6 tracking-[0.08em]">Draft</span>
            <p><strong className="font-semibold">Draft — pending legal review.</strong> This text describes how the service works today, but it has not been reviewed by a lawyer and is not yet binding. Items in [square brackets] are placeholders to be completed. {version}</p>
          </div>
        </Container>
      </div>
      <div className="border-t border-line bg-surface">
        <Container className="py-14 lg:py-20">
          <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
            <nav aria-label="Sections" className="lg:col-span-3">
              <div className="lg:sticky lg:top-24">
                <p className="eyebrow">Contents</p>
                <ol className="mt-4 space-y-1">
                  {sections.map((s, i) => (
                    <li key={s.id}><a href={`#${s.id}`} className="inline-flex gap-2 py-1 text-sm text-ink-2 transition-colors hover:text-ink"><span className="mono tabular text-2xs leading-5 text-ink-3">{String(i + 1).padStart(2, '0')}</span>{s.title}</a></li>
                  ))}
                </ol>
              </div>
            </nav>
            <Prose className="lg:col-span-8 lg:col-start-5">
              {sections.map((s, i) => (
                <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24 [&+section]:mt-14">
                  <h2 id={`${s.id}-h`} className="!mt-0"><span className="mono mr-3 align-[0.15em] text-2xs font-normal text-ink-3">{String(i + 1).padStart(2, '0')}</span>{s.title}</h2>
                  {s.body}
                </section>
              ))}
            </Prose>
          </div>
        </Container>
      </div>
    </>
  );
}
