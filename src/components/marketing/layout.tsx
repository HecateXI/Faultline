import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1200px] px-4 sm:px-6', className)}>{children}</div>;
}

/** A marketing section: hairline above, generous vertical rhythm, content on the 1200px grid. */
export function Section({ children, className, id, tone = 'bg', labelledBy, tight }: { children: ReactNode; className?: string; id?: string; tone?: 'bg' | 'surface'; labelledBy?: string; tight?: boolean }) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cn('scroll-mt-14 border-t border-line', tone === 'surface' && 'bg-surface', className)}>
      <Container className={tight ? 'py-14 lg:py-20' : 'py-20 lg:py-28'}>{children}</Container>
    </section>
  );
}

/** Mono index + label, e.g. "02 — How it works". */
export function Eyebrow({ index, children, className }: { index?: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn('eyebrow flex items-center gap-2.5', className)}>
      {index && <span className="tabular text-ink-2">{index}</span>}
      {index && <span aria-hidden="true" className="h-px w-5 bg-line-strong" />}
      <span>{children}</span>
    </p>
  );
}

/** Two-column section header: heading left, supporting paragraph right. */
export function SectionHeader({ index, eyebrow, title, id, children, className }: { index?: string; eyebrow: string; title: ReactNode; id?: string; children?: ReactNode; className?: string }) {
  return (
    <header className={cn('grid gap-x-6 gap-y-5 lg:grid-cols-12', className)}>
      <div className="lg:col-span-6">
        <Eyebrow index={index}>{eyebrow}</Eyebrow>
        <h2 id={id} className="display mt-4 max-w-[18ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">{title}</h2>
      </div>
      {children && <div className="max-w-[34rem] text-md leading-7 text-ink-2 lg:col-span-5 lg:col-start-8 lg:pt-9 [&_a]:text-accent-ink [&_a]:underline [&_a]:underline-offset-4 [&_p+p]:mt-4">{children}</div>}
    </header>
  );
}

/** Inner-page hero: one h1, a lead paragraph, optional aside on the right. */
export function PageHero({ eyebrow, title, lead, aside, children }: { eyebrow: string; title: ReactNode; lead: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  return (
    <div className="paper-grid">
      <Container className="pb-14 pt-16 lg:pb-20 lg:pt-24">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className={aside ? 'lg:col-span-7' : 'lg:col-span-9'}>
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1 className="display mt-5 max-w-[20ch] text-[2.25rem] text-ink sm:text-3xl lg:text-[3.25rem]">{title}</h1>
            <p className="mt-6 max-w-[36rem] text-md leading-7 text-ink-2 sm:text-[1.0625rem]">{lead}</p>
            {children && <div className="mt-8">{children}</div>}
          </div>
          {aside && <div className="lg:col-span-4 lg:col-start-9 lg:pt-10">{aside}</div>}
        </div>
      </Container>
    </div>
  );
}

/** Mono key/value sheet used in heroes: real limits and facts, not decoration. */
export function SpecSheet({ title, rows, className }: { title: string; rows: Array<{ k: string; v: ReactNode }>; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-line bg-surface', className)}>
      <p className="eyebrow border-b border-line px-4 py-2.5">{title}</p>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.k} className="flex items-baseline justify-between gap-4 px-4 py-2.5">
            <dt className="text-sm text-ink-2">{r.k}</dt>
            <dd className="mono tabular text-right text-xs text-ink">{r.v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Long-form text for legal and policy pages. */
export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn(
      'max-w-[40rem] text-[0.9375rem] leading-7 text-ink-2',
      '[&_h2]:mt-14 [&_h2]:scroll-mt-20 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_h2]:text-ink [&_h2:first-child]:mt-0',
      '[&_h3]:mt-8 [&_h3]:text-md [&_h3]:font-semibold [&_h3]:text-ink',
      '[&_p]:mt-4 [&_ul]:mt-4 [&_ul]:space-y-2 [&_ul]:pl-0 [&_li]:relative [&_li]:pl-5',
      "[&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-[0.8em] [&_li]:before:h-px [&_li]:before:w-2.5 [&_li]:before:bg-line-strong [&_li]:before:content-['']",
      '[&_a]:text-accent-ink [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-medium [&_strong]:text-ink',
      '[&_code]:rounded-xs [&_code]:border [&_code]:border-line [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.8125rem] [&_code]:text-ink',
      className,
    )}>{children}</div>
  );
}

/** The fault-line motif as a divider: a level trace with a single offset step. */
export function FaultRule({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 1200 12" preserveAspectRatio="none" className={cn('block h-3 w-full text-line-strong', className)}>
      <path d="M0 3H760L772 9H1200" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
