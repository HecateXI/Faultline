import type { Metadata } from 'next';
import Link from 'next/link';
import { IconArrowRight } from '@/components/icons';
import { ContactForm, type ContactKind } from '@/components/marketing/forms/contact-form';
import { Frame, JsonLd } from '@/components/marketing/layout';
import { organizationLd } from '@/components/marketing/structured-data';
import { PAID_PLAN_IDS, SITE, euro, historyLabel, pageMeta, scheduleLabel } from '@/components/marketing/site';
import { PLANS, type PlanId } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'Contact and early access',
  description: `Ask a question, request early access to a paid plan or book a demo of ${SITE.name}. A person reads every message and replies by email.`,
  path: '/contact',
});

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const ROUTES = [
  { href: '/bot#opt-out', label: 'Stop the scanner visiting your site', hint: 'Opt-out form and robots.txt lines' },
  { href: '/faq', label: 'Read the questions and answers', hint: 'Scans, reports, plans, privacy' },
  { href: '/#scan', label: 'Scan a website now', hint: 'Free, without an account' },
];

export default async function ContactPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const kind: ContactKind = first(sp.kind) === 'demo' ? 'demo' : 'contact';
  const planParam = first(sp.plan);
  const plan = planParam && (PAID_PLAN_IDS as readonly string[]).includes(planParam) ? (planParam as PlanId) : null;
  const plans = PAID_PLAN_IDS.map((id) => ({ id, label: `${PLANS[id].name}, ${euro(PLANS[id].priceEur)} per month` }));

  const title = kind === 'demo'
    ? plan ? `Early access to ${PLANS[plan].name}.` : 'A demo, or early access.'
    : 'Write to a person.';
  const lead = kind === 'demo'
    ? 'Online checkout is not live yet, so paid plans are switched on by hand after we reply. Tell us a little about your sites; we answer by email to agree the details or a time to talk.'
    : 'Questions about a report, the scanner, pricing or the fix-it service. A person reads every message and replies by email.';

  return (
    <Frame className="pb-section pt-14 md:pt-20">
      <JsonLd data={organizationLd(true)} />
      <h1 className="display-l max-w-[16ch] text-ink">{title}</h1>
      <p className="lede mt-6 max-w-[38rem]">{lead}</p>

      <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-14 md:mt-16 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <ContactForm key={`${kind}-${plan ?? ''}`} initialKind={kind} initialPlan={plan} plans={plans} />
        </div>

        <aside className="min-w-0 lg:col-span-4 lg:col-start-9" aria-label="Details and other routes">
          {plan && (
            <section aria-labelledby="plan-sum" className="border-t-2 border-ink pt-5">
              <h2 id="plan-sum" className="title text-xl text-ink">{PLANS[plan].name}</h2>
              <p className="mt-1 text-sm text-ink-2">{PLANS[plan].audience}</p>
              <dl className="mt-4 border-t border-line text-sm">
                {[
                  ['Price', `${euro(PLANS[plan].priceEur)} a month, excl. VAT, introductory`],
                  ['Sites', String(PLANS[plan].maxSites)],
                  ['Scans', `${PLANS[plan].scansPerMonth} a month`],
                  ['Re-scans', scheduleLabel(plan)],
                  ['History', historyLabel(PLANS[plan].historyDays)],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 border-b border-line py-2.5">
                    <dt className="text-ink-3">{k}</dt><dd className="text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-5 text-ink-3">Compare every limit on the <Link href="/pricing#compare" className="link">pricing page</Link>.</p>
            </section>
          )}

          <section aria-labelledby="routes" className={plan ? 'mt-12' : ''}>
            <h2 id="routes" className="text-sm font-[600] text-ink">Perhaps you were looking for</h2>
            <ul className="mt-3 border-t border-line">
              {ROUTES.map((r) => (
                <li key={r.href} className="border-b border-line">
                  <Link href={r.href} className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-3.5">
                    <span>
                      <span className="block text-md font-[560] text-ink">{r.label}</span>
                      <span className="block text-sm text-ink-3">{r.hint}</span>
                    </span>
                    <IconArrowRight size={16} className="text-ink-3 transition-transform duration-(--dur-base) ease-settle group-hover:translate-x-1 group-hover:text-ink" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </Frame>
  );
}
