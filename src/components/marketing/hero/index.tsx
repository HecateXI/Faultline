/**
 * Homepage hero (Act 1). Server component: the headline, the lede and the scanner are server-rendered and
 * usable at once; the Fault Field is a client island in a reserved frame that starts as an SVG still and
 * comes alive after paint (never required: no WebGL, reduced motion or Save-Data keep the still).
 *
 * Composition (lg+): the headline is a wide band across the top; the scanner sits low on the left; the
 * sculpture fills the lower right and bleeds off the edge, so the page reads as paper with one object on it.
 * Below lg the field follows the scanner as a cropped close-up of the block (never above the input).
 */
import type { CSSProperties } from 'react';
import type { TierName } from '@/components/fault-field';
import { StaticField } from '@/components/fault-field/static-field';
import { BRAND } from '@/lib/brand';
import { HeroFieldProvider, HeroStage } from './hero-field';
import { HeroScanner } from './hero-scanner';
import './hero.css';

const HEADLINE = 'Find the cracks before your customers do.';

export function Hero({ debug = false, tier }: { debug?: boolean; tier?: TierName } = {}) {
  return (
    <HeroFieldProvider>
      <section id="scan" aria-labelledby="hero-title" className="fl-hero relative isolate scroll-mt-16 overflow-x-clip">
        <div className="relative mx-auto grid max-w-page grid-cols-12 content-start gap-x-6 px-gutter pb-8 pt-[clamp(1.75rem,6vh,4.75rem)] md:pb-14 lg:min-h-[min(calc(100svh-3.5rem),60rem)] lg:pb-[clamp(2.5rem,7vh,5.5rem)]">
          <h1
            id="hero-title"
            className="fl-hero-title display-xl relative z-10 col-span-12 text-balance text-[clamp(2.5rem,0.85rem+5.1vw,6.5rem)] leading-[0.95] text-ink"
            style={{ '--cut-top': '57%', '--cut-bottom': '45%' } as CSSProperties}
          >
            <span className="fl-hero-title__a">{HEADLINE}</span>
            <span className="fl-hero-title__b" aria-hidden="true">{HEADLINE}</span>
            <svg className="fl-hero-title__crack" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="fl-hero-crack" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: 'var(--spectral-4)' }} />
                  <stop offset="0.35" style={{ stopColor: 'var(--spectral-5)' }} />
                  <stop offset="0.6" style={{ stopColor: 'var(--spectral-1)' }} />
                  <stop offset="1" style={{ stopColor: 'var(--spectral-2)' }} />
                </linearGradient>
              </defs>
              <line x1="57" y1="0" x2="45" y2="100" stroke="var(--fracture)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <line x1="57.25" y1="0" x2="45.25" y2="100" stroke="url(#fl-hero-crack)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.85" />
            </svg>
          </h1>

          <div className="relative z-10 col-span-12 mt-5 sm:mt-7 md:col-span-11 lg:col-span-5 lg:mt-10 xl:mt-12">
            <p className="lede max-w-[33rem] text-pretty">
              {BRAND.name} explores your website like a real customer, discovers what goes wrong, and shows you exactly where to fix it.
            </p>
            <HeroScanner className="mt-6 max-w-[40rem] sm:mt-8 lg:max-w-[36rem]" />
          </div>

          <HeroStage
            still={<StaticField />}
            debug={debug}
            tier={tier}
            className="fl-hero-stage relative z-0 col-span-12 -mx-gutter mt-2 h-[min(62vw,26rem)] overflow-hidden md:mt-6 lg:absolute lg:inset-0 lg:mx-0 lg:mt-0 lg:h-auto lg:overflow-visible"
            frameClassName="fl-hero-frame absolute left-1/2 top-1/2 w-[128%] -translate-x-1/2 -translate-y-1/2 sm:w-[112%] md:w-[106%] lg:left-auto lg:right-[-4vw] lg:top-auto lg:bottom-[clamp(0rem,2vh,1.5rem)] lg:w-[min(62vw,70rem)] lg:translate-x-0 lg:translate-y-0"
          />
        </div>
      </section>
    </HeroFieldProvider>
  );
}
