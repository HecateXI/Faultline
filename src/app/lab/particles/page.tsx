import type { Metadata } from 'next';
import { BRAND } from '@/lib/brand';
import { ParticleLab } from './lab';

export const metadata: Metadata = {
  title: 'Particle engine lab',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Internal, unlinked: every formation, transition and event of the particle engine, with live numbers.
 * QA query params: ?formation=<name> start on a formation (no entrance), ?auto=1 hero autoplay, ?panel=0 hide
 * the controls, ?scan=1 bind the field to stage scan events. Stage params (?quality=, ?motion=reduce) apply.
 */
export default async function ParticleLabPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  return (
    <main id="main" tabIndex={-1} className="relative outline-none">
      <ParticleLab brand={BRAND.name} formation={one('formation')} auto={one('auto') === '1'} panel={one('panel') !== '0'} scan={one('scan') === '1'} />
    </main>
  );
}
