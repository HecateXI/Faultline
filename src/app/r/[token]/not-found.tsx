/**
 * Unknown, malformed and expired report links all land here with the same words, so a link never reveals
 * whether a report exists.
 */
import Link from 'next/link';
import { ReportFooter, ReportShell } from '@/components/report/chrome';
import { ButtonLink } from '@/components/ui/button';
import { FractureDivider } from '@/components/ui/fracture-divider';
import { IconArrowRight } from '@/components/icons';
import { BRAND } from '@/lib/brand';

export default function ReportNotFound() {
  const brand = { mode: 'product' as const, name: BRAND.name, accent: null, footer: null };
  return (
    <ReportShell brand={brand} footer={<ReportFooter brand={brand} />}>
      <section aria-labelledby="nf-title" className="mx-auto max-w-content px-gutter pb-24 pt-16 md:pb-32 md:pt-28">
        <h1 id="nf-title" className="display-l max-w-[16ch] text-balance text-ink">This report link does not work.</h1>
        <FractureDivider at={0.3} slip={6} tone="strong" className="mt-10 max-w-[40rem]" />
        <p className="lede mt-10 max-w-[48ch]">
          The link may be mistyped, or it may have expired. Shared report links stop working after a while, and we do not say whether a report ever existed at an address.
        </p>
        <p className="mt-4 max-w-[52ch] text-md text-ink-2">If someone sent you this link, ask them for a new one. Or scan the website yourself; it usually takes under two minutes.</p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <ButtonLink href="/#scan" variant="primary" size="lg" iconRight={<IconArrowRight size={16} />}>Scan a website</ButtonLink>
          <Link href="/bot" className="link inline-flex min-h-11 items-center text-sm">How {BRAND.name} scans</Link>
        </div>
      </section>
    </ReportShell>
  );
}
