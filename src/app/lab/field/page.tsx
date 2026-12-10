import type { Metadata } from 'next';
import type { TierName } from '@/components/fault-field';
import { Hero } from '@/components/marketing/hero';
import { SiteHeader } from '@/components/marketing/site-header';
import { FieldLab } from './field-lab';

export const metadata: Metadata = {
  title: 'Fault Field lab',
  robots: { index: false, follow: false },
};

/** Internal, unlinked: the hero in page context and the engine states, for development and QA. */
export default async function FieldLabPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const view = sp.view === 'engine' ? 'engine' : 'hero';
  const tier = typeof sp.tier === 'string' && ['xl', 'l', 'm', 's'].includes(sp.tier) ? (sp.tier as TierName) : undefined;
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <SiteHeader />
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">
        {view === 'hero' ? <Hero debug tier={tier} /> : <FieldLab tier={tier} />}
        <section className="mx-auto max-w-page px-gutter py-section">
          <p className="lede max-w-prose">Scroll spacer. The hero field tilts and splits as the hero scrolls away, and stops rendering once it is off screen.</p>
          <div className="h-[120vh]" />
        </section>
      </main>
    </div>
  );
}
