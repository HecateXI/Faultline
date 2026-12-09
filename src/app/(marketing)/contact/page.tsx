import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ContactForm, type ContactKind } from '@/components/marketing/contact-form';
import { Container, Eyebrow } from '@/components/marketing/layout';
import { PAID_PLAN_IDS, SITE, pageMeta } from '@/components/marketing/site';
import { PLANS, type PlanId } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'Contact and demo requests',
  description: `Ask a question, request early access to a paid plan or book a demo of ${SITE.name}. A person reads every message and replies by email.`,
  path: '/contact',
});

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ContactPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const kind: ContactKind = first(sp.kind) === 'demo' ? 'demo' : 'contact';
  const planParam = first(sp.plan);
  const plan = planParam && (PAID_PLAN_IDS as readonly string[]).includes(planParam) ? (planParam as PlanId) : null;
  const plans = PAID_PLAN_IDS.map((id) => ({ id, label: `${PLANS[id].name}, €${PLANS[id].priceEur} per month` }));

  const title = kind === 'demo'
    ? plan ? `Request early access to ${PLANS[plan].name}.` : 'Book a demo or request early access.'
    : 'Talk to a person.';
  const lead = kind === 'demo'
    ? 'Online checkout is not live yet, so paid plans are switched on by hand. Tell us a little about your sites and when a call would suit you. We reply by email to agree a time: there is no booking calendar to fight with.'
    : 'Questions about a report, the scanner, pricing or the fix-it service. A person reads every message and replies by email.';

  return (
    <div className="paper-grid">
      <Container className="pb-20 pt-14 lg:pb-28 lg:pt-20">
        <div className="grid gap-x-6 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Eyebrow>{kind === 'demo' ? 'Early access' : 'Contact'}</Eyebrow>
            <h1 className="display mt-5 max-w-[16ch] text-[2.25rem] text-ink sm:text-3xl lg:text-[3rem]">{title}</h1>
            <p className="mt-6 max-w-[30rem] text-md leading-7 text-ink-2">{lead}</p>

            {plan && (
              <dl className="mono mt-8 max-w-[26rem] divide-y divide-line rounded-lg border border-line bg-surface text-xs">
                <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-ink-3">plan</dt><dd className="text-ink">{PLANS[plan].name}</dd></div>
                <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-ink-3">price</dt><dd className="tabular text-ink">€{PLANS[plan].priceEur} / month, excl. VAT</dd></div>
                <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-ink-3">sites</dt><dd className="tabular text-ink">{PLANS[plan].maxSites}</dd></div>
                <div className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-ink-3">scans / month</dt><dd className="tabular text-ink">{PLANS[plan].scansPerMonth}</dd></div>
              </dl>
            )}

            <div className="mt-10 max-w-[26rem] border-t border-line">
              <h2 className="eyebrow pt-5">Other routes</h2>
              <ul className="mt-3 divide-y divide-line">
                {[
                  { href: '/bot#opt-out', label: 'Stop the scanner visiting your site', hint: 'Opt-out form and robots.txt lines' },
                  { href: '/faq', label: 'Read the questions and answers', hint: 'Scans, reports, plans' },
                  { href: '/#scan', label: 'Scan a website now', hint: 'Free, no account' },
                ].map((r) => (
                  <li key={r.href}>
                    <Link href={r.href} className="group flex items-center justify-between gap-4 py-3">
                      <span>
                        <span className="block text-sm font-medium text-ink group-hover:text-accent-ink">{r.label}</span>
                        <span className="block text-xs text-ink-3">{r.hint}</span>
                      </span>
                      <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink" />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-5 text-xs leading-5 text-ink-3">Found a security problem in {SITE.name} itself? Use this form, say so in the first line, and leave out exploit details until we reply.</p>
            </div>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 lg:pt-2">
            <ContactForm key={`${kind}-${plan ?? ''}`} initialKind={kind} initialPlan={plan} plans={plans} />
          </div>
        </div>
      </Container>
    </div>
  );
}
