import Link from 'next/link';
import { BRAND } from '@/lib/brand';
import { Container, FaultRule } from './layout';
import { FOOTER_GROUPS } from './site';
import { Wordmark } from './wordmark';

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <Container className="pb-10 pt-14 lg:pt-16">
        <div className="grid gap-x-6 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Link href="/" aria-label={`${BRAND.name} home`} className="inline-block rounded-sm"><Wordmark /></Link>
            <p className="mt-4 max-w-[22rem] text-sm leading-6 text-ink-2">{BRAND.tagline} A read-only crash-test for business websites, with evidence for everything it reports.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-4 lg:col-span-8">
            {FOOTER_GROUPS.map((g) => (
              <div key={g.title}>
                <h2 className="eyebrow">{g.title}</h2>
                <ul className="mt-4 space-y-1">
                  {g.links.map((l) => (
                    <li key={l.href}><Link href={l.href} className="inline-block py-1 text-sm text-ink-2 transition-colors duration-150 hover:text-ink">{l.label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <FaultRule className="mt-14" />
        <div className="mt-5 flex flex-col gap-2 text-xs text-ink-3 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {BRAND.name}. Early access. Prices are introductory and exclude VAT.</p>
          <p>Scans are passive: no forms submitted, no logins, no security testing.</p>
        </div>
      </Container>
    </footer>
  );
}
