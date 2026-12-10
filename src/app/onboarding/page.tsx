import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FirstScanForm, OrgForm, SiteForm } from '@/components/app/onboarding/forms';
import { Badge } from '@/components/ui/badge';
import { IconCheck, IconLock, IconScan } from '@/components/icons';
import { cn } from '@/lib/cn';
import { PLANS, PLANNED_FEATURES } from '@/lib/plans';
import { hasRole, requireSession } from '@/server/auth';
import { getOnboardingState } from '@/server/queries/sites';
import { addFirstSiteAction, createOrgAction, startFirstScanAction } from './actions';

type Step = 'org' | 'site' | 'scan';
const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'org', label: 'Workspace' },
  { id: 'site', label: 'Website' },
  { id: 'scan', label: 'First scan' },
];

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const s = await requireSession();
  const wantsNewOrg = sp.new === '1' || sp.new === 'org';

  let step: Step = 'org';
  let site: Awaited<ReturnType<typeof getOnboardingState>>['site'] = null;
  if (s.org && !wantsNewOrg) {
    if (!hasRole(s.org.role, 'admin')) redirect('/app');
    const st = await getOnboardingState({ orgId: s.org.id, userId: s.user.id }, typeof sp.site === 'string' ? sp.site : null);
    if (st.siteCount === 0) step = 'site';
    else if (st.site && st.site.scans === 0) { step = 'scan'; site = st.site; }
    else redirect('/app');
  }
  const idx = STEPS.findIndex((x) => x.id === step);
  const plan = s.org ? PLANS[s.org.plan] : PLANS.free;

  return (
    <div className="mx-auto grid max-w-content gap-x-16 gap-y-8 px-4 pt-8 pb-20 sm:px-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:pt-16">
      {/* step rail */}
      <div>
        <ol className="flex gap-2 lg:flex-col lg:gap-0" aria-label="Setup steps">
          {STEPS.map((x, i) => {
            const state = i < idx ? 'done' : i === idx ? 'now' : 'next';
            return (
              <li key={x.id} className="relative flex-1 lg:flex-none" aria-current={state === 'now' ? 'step' : undefined}>
                <div className={cn('flex items-center gap-3 border-t pt-2.5 lg:border-t-0 lg:border-l lg:py-3 lg:pl-4',
                  state === 'now' ? 'border-accent-ink' : state === 'done' ? 'border-ink-3' : 'border-line-strong')}>
                  <span className={cn('tabular hidden size-6 shrink-0 items-center justify-center rounded-sm border text-xs font-[560] lg:inline-flex',
                    state === 'now' ? 'border-accent-ink bg-accent text-accent-on' : state === 'done' ? 'border-ink bg-ink text-inverse-ink' : 'border-line-strong text-ink-3')}>
                    {state === 'done' ? <IconCheck size={14} /> : i + 1}
                  </span>
                  <span className={cn('text-xs sm:text-sm', state === 'now' ? 'font-[600] text-ink' : state === 'done' ? 'text-ink-2' : 'text-ink-3')}>
                    <span className="lg:hidden">{i + 1}. </span>{x.label}{state === 'done' && <span className="sr-only"> (done)</span>}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="mt-8 hidden max-w-xs text-sm text-ink-3 lg:block">Three short steps. Nothing is scanned until you press the button in the last one.</p>
      </div>

      <div className="onb-card max-w-2xl rounded-2xl px-5 py-7 sm:px-9 sm:py-9">
        {step === 'org' && (
          <>
            <h1 className="display-s text-ink">{wantsNewOrg && s.org ? 'Create another workspace' : 'Set up your workspace'}</h1>
            <p className="mt-3 mb-9 text-base text-ink-2">A workspace holds your websites, their scans and issues, and the people who can see them.</p>
            <OrgForm action={createOrgAction} defaultName="" />
            {wantsNewOrg && s.org && <p className="mt-6 text-sm text-ink-3"><Link href="/app" className="link">Back to {s.org.name}</Link></p>}
            {!s.org && <p className="mt-8 text-xs text-ink-3">Changed your mind? <Link href="/onboarding/account" className="link">Delete your account</Link>.</p>}
          </>
        )}

        {step === 'site' && s.org && (
          <>
            <h1 className="display-s text-ink">Which website should we look after?</h1>
            <p className="mt-3 mb-9 text-base text-ink-2">Add the address of {s.org.kind === 'agency' ? 'a client site' : 'your site'}. You can add more later ({plan.name} plan: up to {plan.maxSites} {plan.maxSites === 1 ? 'site' : 'sites'}).</p>
            <SiteForm action={addFirstSiteAction} agency={s.org.kind === 'agency'} />
            <dl className="mt-12 grid gap-x-10 gap-y-6 border-t border-line-strong pt-6 sm:grid-cols-2">
              <div>
                <dt className="flex items-center gap-2 text-sm font-[600] text-ink"><IconScan size={16} />Public scan, right away</dt>
                <dd className="mt-1.5 text-sm text-ink-2">A real browser visits the site like a customer, on a phone and a desktop. It only looks: it never submits forms, logs in, books or buys, and it follows robots.txt. No access or code needed.</dd>
              </div>
              <div>
                <dt className="flex items-center gap-2 text-sm font-[600] text-ink"><IconLock size={16} />Verification, later and optional</dt>
                <dd className="mt-1.5 text-sm text-ink-2">Proves you control the site with a meta tag, a file or a DNS record. Not needed for public scans; it will be required for authorised journey tests, which are <span className="font-[560] text-ink">planned</span>.</dd>
              </div>
            </dl>
          </>
        )}

        {step === 'scan' && site && s.org && (
          <>
            <h1 className="display-s text-ink">Run the first scan</h1>
            <p className="mt-3 text-base text-ink-2">We will visit <span className="mono break-all text-ink">{site.url}</span> the way a customer would.</p>
            <ul className="mt-8 divide-y divide-line border-y border-line text-sm">
              <li className="flex justify-between gap-4 py-3"><span className="text-ink-2">Pages per scan</span><span className="tabular text-ink">up to {plan.scan.maxPages}</span></li>
              <li className="flex justify-between gap-4 py-3"><span className="text-ink-2">Screens</span><span className="text-ink">{plan.scan.viewports.map((v) => (v === 'mobile' ? 'Phone' : 'Desktop')).join(' and ')}</span></li>
              <li className="flex justify-between gap-4 py-3"><span className="text-ink-2">Scans this month on {plan.name}</span><span className="tabular text-ink">{plan.scansPerMonth}</span></li>
              <li className="flex justify-between gap-4 py-3"><span className="text-ink-2">Takes about</span><span className="text-ink">1 to {Math.ceil(plan.scan.maxDurationMs / 60000)} minutes</span></li>
            </ul>
            <div className="mt-8"><FirstScanForm action={startFirstScanAction} siteId={site.id} canScan={hasRole(s.org.role, 'member')} /></div>
            <p className="mt-4 text-sm text-ink-3">You can leave the page while it runs. <Link href={`/app/sites/${site.id}`} className="link">Skip for now</Link></p>
            <p className="mt-10 flex flex-wrap items-center gap-2 text-xs text-ink-3"><Badge tone="untested">Planned</Badge>{PLANNED_FEATURES[1]}</p>
          </>
        )}
      </div>
    </div>
  );
}
