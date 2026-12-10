import Link from 'next/link';
import { LogoMark } from '@/components/brand/logo';
import { IconArrowRight } from '@/components/icons';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { Frame } from './layout';
import { FOOTER_GROUPS, SCAN_HREF } from './site';
import s from './site-footer.module.css';

/**
 * Footer. The page ends on a plate whose top edge has slipped along one fault (the brand mark at page
 * scale); the crack draws in as it scrolls into view (CSS scroll-driven where supported, static otherwise).
 * Hovering the mark re-aligns its strata. Real links only.
 */
export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer data-site-footer className="relative mt-auto">
      <FaultEdge />
      <div className="bg-surface">
        <Frame className="pb-10 pt-12 md:pt-16">
          <div className="grid grid-cols-1 gap-x-8 gap-y-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Link href="/" aria-label={`${BRAND.name}, home`} className="group inline-flex min-h-11 items-center gap-3 rounded-sm text-ink">
                <LogoMark size={40} />
                <span className="font-display text-[1.375rem] leading-none font-[650] tracking-[-0.03em]" style={{ fontStretch: '118%' }}>{BRAND.name}</span>
              </Link>
              <p className="display-s mt-8 max-w-[17ch] text-ink">{BRAND.tagline}</p>
              <p className="mt-4 max-w-[30rem] text-md leading-7 text-ink-2">
                A read-only crash-test for business websites. It visits like a customer, keeps the evidence and ranks what to fix first.
              </p>
              <Link href={SCAN_HREF} className="group/f mt-6 inline-flex min-h-11 items-center gap-2 text-md font-[560] text-accent-ink underline-offset-4 hover:underline">
                Scan your site for free
                <IconArrowRight size={16} className="transition-transform duration-(--dur-base) ease-standard group-hover/f:translate-x-1" />
              </Link>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 lg:col-span-7 lg:pt-2">
              {FOOTER_GROUPS.map((g) => (
                <div key={g.title}>
                  <h2 className="label">{g.title}</h2>
                  <ul className="mt-3">
                    {g.links.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} className="inline-flex min-h-11 items-center text-base text-ink-2 transition-colors duration-(--dur-quick) hover:text-ink md:min-h-9">
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          <div className="mt-16 flex flex-col gap-3 border-t border-line pt-6 text-sm text-ink-3 md:flex-row md:items-center md:justify-between">
            <p>© {year} {BRAND.name}. Early access: prices are introductory and exclude VAT.</p>
            <p>Scans are passive: no forms submitted, no logins, no security testing.</p>
          </div>
        </Frame>
      </div>
    </footer>
  );
}

/** The footer plate's top edge: level, a short slanted crack, then 14 px lower. Decorative. */
function FaultEdge({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn(s.edge, 'flex h-[26px] w-full items-stretch', className)}>
      <div className="relative" style={{ flex: '0.62 1 0%' }}>
        <div className="absolute inset-x-0 bottom-0 top-[5px] border-t border-line-strong bg-surface" />
      </div>
      <svg width="34" height="26" viewBox="0 0 34 26" className="block shrink-0 overflow-visible">
        <path d="M0 5.5 H10 L17.5 12.5 L19.5 11.5 L26 19.5 H34 V26 H0 Z" fill="var(--surface)" />
        <path d="M0 5.5 H10 M26 19.5 H34" fill="none" stroke="var(--border-strong)" strokeWidth="1" />
        <path className={s.crack} d="M10 5.5 L17.5 12.5 L19.5 11.5 L26 19.5" pathLength={1} fill="none" stroke="var(--text-2)" strokeWidth="1.25" />
      </svg>
      <div className="relative" style={{ flex: '0.38 1 0%' }}>
        <div className="absolute inset-x-0 bottom-0 top-[19px] border-t border-line-strong bg-surface" />
      </div>
    </div>
  );
}
