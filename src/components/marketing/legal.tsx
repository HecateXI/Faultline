import type { ReactNode } from 'react';
import { DraftNotice, Frame, Prose } from './layout';

export interface LegalSection { id: string; title: string; body: ReactNode }

/** A legal text that has not had legal review: labelled as a draft at the top, with a contents list. */
export function LegalPage({ title, lead, version, sections }: { title: string; lead: ReactNode; version: string; sections: LegalSection[] }) {
  return (
    <>
      <Frame as="header" className="pb-10 pt-16 md:pt-24">
        <p className="text-sm text-ink-3">{version}</p>
        <h1 className="display-l mt-3 max-w-[16ch] text-ink">{title}</h1>
        <div className="lede mt-6 max-w-[40rem]">{lead}</div>
        <div className="mt-8">
          <DraftNotice>Draft, pending legal review. This text describes how the product works today in plain words; it is not yet a reviewed legal document and may change before it is final.</DraftNotice>
        </div>
      </Frame>
      <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 border-t border-line pb-section pt-12 lg:grid-cols-12">
        <nav aria-label="Contents" className="lg:col-span-3">
          <ol className="lg:sticky lg:top-24">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="grid min-h-11 grid-cols-[1.75rem_minmax(0,1fr)] items-center text-sm text-ink-2 hover:text-ink md:min-h-9">
                  <span className="tabular text-ink-3">{i + 1}.</span>{s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <Prose className="min-w-0 lg:col-span-7 lg:col-start-5 [&_section>*+*]:mt-4 [&_section:first-child>h2]:mt-0">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-t`} className="scroll-mt-24">
              <h2 id={`${s.id}-t`}>{i + 1}. {s.title}</h2>
              {s.body}
            </section>
          ))}
        </Prose>
      </Frame>
    </>
  );
}
