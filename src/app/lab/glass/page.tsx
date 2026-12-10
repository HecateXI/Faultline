import type { Metadata } from 'next';
import { GlassSiteNav } from '@/components/glass/nav';
import { Button, ButtonLink } from '@/components/ui/button';
import { BRAND } from '@/lib/brand';
import { ButtonsDemo, ControlsDemo, EngineReadout, LensDemo, MaterialsDemo, ScanFieldDemo, Wall } from './lab';

export const metadata: Metadata = {
  title: 'Liquid Glass lab',
  robots: { index: false, follow: false },
};

/**
 * Internal, unlinked: the Liquid Glass engine over the stage and over busy content, for development and QA.
 * QA switches: ?glass=css|refract|full (tier), ?quality=low|medium|high (stage), ?motion=reduce.
 */
export default function GlassLabPage() {
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <GlassSiteNav />
      <main id="main" tabIndex={-1} className="relative flex-1 outline-none">
        <section data-aurora="scan" className="relative mx-auto w-full max-w-page px-gutter pt-10 pb-10 md:pt-14">
          <p className="label">Lab: {BRAND.name} Liquid Glass engine</p>
          <h1 className="display-l mt-3 max-w-[14ch] text-ink">Glass that bends the light behind it</h1>
          <p className="lede mt-5 max-w-prose">
            Refraction at the curved rim, a slight lens in the middle, colour dispersion where the light exits, a glint
            that follows your cursor. Every surface below sits over real content, so you can see it work.
          </p>
          <div className="relative mt-8 -mx-gutter overflow-hidden px-gutter py-10">
            <Wall className="absolute inset-0" />
            <ScanFieldDemo />
          </div>
        </section>

        <section data-aurora="evidence" className="mx-auto w-full max-w-page px-gutter py-14">
          <h2 className="display-s text-ink">Five materials</h2>
          <p className="mt-2 max-w-prose text-md text-ink-2">Clear and optical show the scene; frosted and smoked keep text readable over anything. Iridescent marks the one selected thing in a view.</p>
          <MaterialsDemo />
        </section>

        <section data-aurora="symbol" className="mx-auto w-full max-w-page px-gutter py-14">
          <h2 className="display-s text-ink">A lens you can move</h2>
          <p className="mt-2 max-w-prose text-md text-ink-2">Drag the optical lens across the report fragment (or focus it and use the arrow keys).</p>
          <LensDemo />
        </section>

        <section data-aurora="scan" className="mx-auto w-full max-w-page px-gutter py-14">
          <h2 className="display-s text-ink">Buttons</h2>
          <ButtonsDemo />
          <div className="mt-10">
            <h3 className="text-md font-[560] text-ink">Server-rendered Button (CSS glass, no client code)</h3>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button variant="primary" size="lg">Primary</Button>
              <Button variant="accent" size="lg">Accent</Button>
              <Button variant="secondary" size="lg">Secondary</Button>
              <Button variant="ghost" size="lg">Ghost</Button>
              <Button variant="danger" size="lg">Delete site</Button>
              <Button variant="secondary" size="lg" loading>Saving</Button>
              <ButtonLink href="#controls" variant="secondary" size="xl">Link, xl</ButtonLink>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button variant="primary" size="md">App primary</Button>
              <Button variant="secondary" size="md">App secondary</Button>
              <Button variant="ghost" size="md">App ghost</Button>
              <Button variant="secondary" size="sm">Small</Button>
              <Button variant="secondary" size="md" disabled>Disabled</Button>
            </div>
          </div>
        </section>

        <section id="controls" data-aurora="monitor" className="mx-auto w-full max-w-page px-gutter py-14">
          <h2 className="display-s text-ink">Controls</h2>
          <ControlsDemo />
        </section>

        <section data-aurora="quiet" className="mx-auto w-full max-w-page px-gutter pt-6 pb-24">
          <EngineReadout />
          <div className="h-[60vh]" aria-hidden="true" />
        </section>
      </main>
    </div>
  );
}
