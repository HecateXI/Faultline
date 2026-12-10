/**
 * Homepage hero (Act 1). Server component: the headline, the lede and the scanner are server-rendered and
 * usable at once; the Fault Field is a client island in a reserved frame that starts as an SVG still and
 * comes alive after paint (never required: no WebGL, reduced motion or Save-Data keep the still).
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
        <div className="relative mx-auto grid max-w-page grid-cols-12 gap-x-6 px-gutter pb-10 pt-[clamp(1.75rem,5.5vh,4.5rem)] md:pb-16 lg:min-h-[min(calc(100svh-3.5rem),62rem)] lg:pb-[clamp(3rem,8vh,6rem)]">
          <h1
            id="hero-title"
            className="fl-hero-title display-xl relative z-10 col-span-12 text-[clamp(2.5rem,0.85rem+5.1vw,6.5rem)] leading-[0.95] text-ink lg:col-span-10 xl:col-span-9"
            style={{ '--cut-top': '61%', '--cut-bottom': '47%' } as CSSProperties}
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
              <line x1="61" y1="0" x2="47" y2="100" stroke="var(--fracture)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <line x1="61.25" y1="0" x2="47.25" y2="100" stroke="url(#fl-hero-crack)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" opacity="0.85" />
            </svg>
          </h1>

          <div className="relative z-10 col-span-12 mt-6 md:col-span-9 lg:col-span-6 lg:mt-9 xl:col-span-6">
            <p className="lede max-w-[34rem] text-pretty">
              {BRAND.name} explores your website like a real customer, discovers what goes wrong, and shows you exactly where to fix it.
            </p>
            <HeroScanner className="mt-7 max-w-[38rem] lg:mt-9" />
          </div>

          <HeroStage
            still={<StaticField />}
            debug={debug}
            tier={tier}
            className="relative z-0 col-span-12 -mx-gutter mt-4 h-[min(64vw,27rem)] overflow-hidden md:mt-8 lg:absolute lg:inset-0 lg:mx-0 lg:mt-0 lg:h-auto lg:overflow-visible"
            frameClassName="absolute left-1/2 top-1/2 w-[150%] -translate-x-1/2 -translate-y-1/2 md:w-[118%] lg:left-auto lg:right-[-5vw] lg:top-auto lg:bottom-[-1.5rem] lg:w-[min(68vw,72rem)] lg:translate-x-0 lg:translate-y-0"
          />
        </div>
      </section>
    </HeroFieldProvider>
  );
}
