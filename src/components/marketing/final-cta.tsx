import type { ReactNode } from 'react';
import { Container, Eyebrow } from './layout';
import { ScanForm } from './scan-form';

/** Closing band that repeats the one primary action. */
export function FinalCta({ title = 'See what your customers see.', eyebrow = 'Free · no account · read-only' }: { title?: ReactNode; eyebrow?: string }) {
  return (
    <section aria-labelledby="cta-title" className="border-t border-line">
      <div className="paper-grid">
        <Container className="py-20 lg:py-28">
          <div className="grid gap-x-6 gap-y-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6">
              <Eyebrow>{eyebrow}</Eyebrow>
              <h2 id="cta-title" className="display mt-4 max-w-[16ch] text-[2rem] text-ink sm:text-3xl lg:text-[3.25rem]">{title}</h2>
            </div>
            <div className="lg:col-span-6"><ScanForm size="md" /></div>
          </div>
        </Container>
      </div>
    </section>
  );
}
