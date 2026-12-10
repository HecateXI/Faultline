import Link from 'next/link';
import { IconArrowRight } from '@/components/icons';
import { FractureDivider } from '@/components/ui/fracture-divider';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { PLANS, PLAN_ORDER } from '@/lib/plans';
import ms from '@/components/marketing/demo/mini-site.module.css';
import { ClosingScan } from './closing-scan';
import { InViewMarker } from './in-view';
import c from './closing.module.css';

/**
 * Closing beats after the monitoring act: what the scanner never does (told with the inspection motif: the
 * beam passes over the controls and leaves them untouched), who it is for with the price hint (numbers from
 * PLANS only), and the final scan form.
 */

const fmt = (n: number) => `€${n}`;
const paid = PLAN_ORDER.map((id) => PLANS[id]).filter((p) => p.priceEur > 0);
const cheapest = paid.reduce((a, b) => (b.priceEur < a.priceEur ? b : a));
const agencyPlans = PLAN_ORDER.map((id) => PLANS[id]).filter((p) => p.prospectScansPerMonth > 0).sort((a, b) => a.priceEur - b.priceEur);
const owner = PLANS.starter;
const free = PLANS.free;

/** Three strata cut by one straight fault (the mark, large). The right side has slipped; it realigns when the
 * visitor starts typing an address (CSS :focus-within). */
const faultX = (y: number) => Math.round((236 - ((y - 40) * 80) / 230) * 10) / 10;
const STRATA = [0, 1, 2].map((i) => {
  const y0 = 64 + i * 66, y1 = y0 + 50;
  return [
    `M0 ${y0} H${faultX(y0) - 3} L${faultX(y1) - 3} ${y1} H0 Z`,
    `M${faultX(y0) + 3} ${y0} H400 V${y1} H${faultX(y1) + 3} Z`,
  ] as const;
});

const CONTROLS: Array<{ kind: string; field?: string; context?: string; action: string; note: string }> = [
  { kind: 'contact form', field: 'Your message', action: 'Send', note: 'Forms are read, never sent' },
  { kind: 'patient login', field: 'Email address', action: 'Log in', note: 'Never logs in' },
  { kind: 'booking', context: 'Next free slot: Tuesday 10:30', action: 'Book now', note: 'The link is followed, nothing is booked' },
  { kind: 'payment', context: 'Deposit for your first visit', action: 'Pay deposit', note: 'Never pays or buys' },
];

export function Closing() {
  return (
    <div id="closing" className={c.closing}>
      {/* ------------------------------------------------ what it never does */}
      <section aria-labelledby="never-title" className="mx-auto w-full max-w-page px-gutter py-section">
        <div className="grid grid-cols-12 gap-x-6 gap-y-12">
          <div className="col-span-12 lg:col-span-5">
            <h2 id="never-title" className="display-m max-w-[12ch] text-ink">It looks. It never touches.</h2>
            <ul className={cn(c.never, 'mt-8')}>
              <li>Never sends a form, books, buys or logs in.</li>
              <li>Never probes for security holes. It reads public pages, respects robots.txt and opt-outs.</li>
              <li>Every problem comes with its evidence and says <strong>confirmed</strong> or <strong>suspected</strong>.</li>
              <li>What it could not check is marked <strong>Not tested</strong>: never counted as a pass or a fail.</li>
            </ul>
            <Link href="/bot" className="link mt-6 inline-flex min-h-11 items-center gap-1.5 text-sm font-[560]">How the scanner behaves<IconArrowRight size={14} aria-hidden="true" /></Link>
          </div>

          <figure className="col-span-12 m-0 lg:col-span-6 lg:col-start-7">
            <div className={c.controls} data-observe aria-hidden="true">
              <span className={c.beam} />
              {CONTROLS.map((k) => (
                <div key={k.kind} className={c.row}>
                  <div className={cn(ms.root, c.control)}>
                    {k.field && <span className={c.field}>{k.field}</span>}
                    {k.context && <span className={c.context}>{k.context}</span>}
                    <span className={cn(ms.btn, k.field ? ms.btnGreen : undefined, c.btn)}>{k.action}</span>
                  </div>
                  <span className={c.note}><span className="diag">{k.kind}</span><span className={c.noteText}>{k.note}</span></span>
                </div>
              ))}
            </div>
            <figcaption className="mt-3 text-xs font-[560] text-ink-3">Example controls from the fictional site. The scan sees them and leaves them alone.</figcaption>
          </figure>
        </div>
      </section>

      {/* ------------------------------------------------ who it is for + price hint */}
      <section aria-labelledby="who-title" className="mx-auto w-full max-w-page px-gutter pb-section">
        <FractureDivider at={0.38} slip={5} tone="strong" animate className="mb-[clamp(3rem,7vw,6rem)]" />
        <h2 id="who-title" className="display-m max-w-[20ch] text-ink">For owners, and for whoever looks after the site.</h2>
        <div className={cn(c.who, 'mt-10 lg:mt-14')}>
          <div className={c.whoRow}>
            <h3 className={c.whoTitle}>You run the business</h3>
            <p className={c.whoText}>Scan your own site for free. {owner.name} keeps watching it with {owner.schedules.includes('daily') ? 'daily' : 'weekly'} scans and a history of what changed.</p>
            <p className={c.whoPrice}><span className="numeral">{fmt(owner.priceEur)}</span><span className="text-ink-3"> a month</span></p>
            <Link href="/pricing" className={c.whoLink}>See plans<IconArrowRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className={c.whoRow}>
            <h3 className={c.whoTitle}>You look after client sites</h3>
            <p className={c.whoText}>
              Keep every client site in one account{agencyPlans.length ? <>: up to {agencyPlans.map((p) => `${p.maxSites} on ${p.name}`).join(', ')}</> : null}, each on its own schedule, with scans of prospects&apos; sites too.
            </p>
            <p className={c.whoPrice}><span className="text-ink-3">from </span><span className="numeral">{fmt(agencyPlans[0]?.priceEur ?? cheapest.priceEur)}</span><span className="text-ink-3"> a month</span></p>
            <Link href="/agencies" className={c.whoLink}>For agencies<IconArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
        <p className="mt-6 max-w-[60ch] text-sm leading-6 text-ink-2">
          {free.name} plan: {fmt(free.priceEur)} for {free.maxSites} site and {free.scansPerMonth} scans a month. Paid plans from {fmt(cheapest.priceEur)} a month. Introductory prices, excluding VAT.{' '}
          <Link href="/pricing" className="link py-3.5">Compare plans</Link>
        </p>
      </section>

      {/* ------------------------------------------------ the final scan */}
      <section aria-labelledby="final-title" className={cn(c.final, 'border-t border-line')}>
        <div className="mx-auto grid w-full max-w-page grid-cols-12 gap-x-6 px-gutter py-section">
          <div className="col-span-12 lg:col-span-7">
            <h2 id="final-title" className="display-l max-w-[13ch] text-ink">See what your customers see.</h2>
            <p className="lede mt-6 max-w-[32rem]">One address. {BRAND.name} visits it on a phone and a desktop and shows you what to fix first.</p>
            <ClosingScan className="mt-9 max-w-[38rem]" />
          </div>
          <div className="col-span-5 hidden lg:block" aria-hidden="true">
            <svg viewBox="0 0 400 300" className={c.strata}>
              {STRATA.map(([l, r], i) => (
                <g key={i}>
                  <path d={l} className={c.stratum} />
                  <path d={r} className={cn(c.stratum, c.slipped)} />
                </g>
              ))}
              <path d={`M${faultX(30)} 30 L${faultX(290)} 290`} className={c.faultLine} />
            </svg>
          </div>
        </div>
      </section>
      <InViewMarker scope="closing" />
    </div>
  );
}
