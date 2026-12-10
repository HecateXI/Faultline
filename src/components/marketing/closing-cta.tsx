import type { ReactNode } from 'react';
import { Frame } from './layout';
import { ScanForm } from './scan-form';

/** The last section of an inner page: one statement and the scan form (works without JavaScript). */
export function ClosingCta({ title, children, id = 'closing' }: { title: string; children?: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={`${id}-title`} className="border-t border-line py-section">
      <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
        <h2 id={`${id}-title`} className="display-l max-w-[14ch] text-ink lg:col-span-7">{title}</h2>
        <div className="lg:col-span-5 lg:pt-3">
          {children && <div className="body-lg max-w-[30rem]">{children}</div>}
          <ScanForm className={children ? 'mt-8' : undefined} formLabel="Scan a website (end of page)" />
        </div>
      </Frame>
    </section>
  );
}
