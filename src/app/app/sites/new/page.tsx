import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageTitle } from '@/components/app/section';
import { AddSiteForm } from '@/components/app/sites/add-site-form';
import { IconLock, IconScan } from '@/components/icons';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { listSites } from '@/server/queries/sites';
import { createSiteAction } from '../../actions';

export const metadata: Metadata = { title: 'Add a site' };

export default async function NewSitePage() {
  const s = await requireOrg('viewer');
  if (!hasRole(s.org.role, 'admin')) redirect('/app/sites');
  const plan = PLANS[s.org.plan];
  const active = (await listSites({ orgId: s.org.id, userId: s.user.id })).length;
  const full = active >= plan.maxSites;
  return (
    <>
      <PageTitle crumbs={[{ href: '/app/sites', label: 'Sites' }, { label: 'Add a site' }]} title="Add a website" sub={`${active} of ${plan.maxSites} ${plan.maxSites === 1 ? 'site' : 'sites'} in use on the ${plan.name} plan.`} />
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="app-glass-card rounded-xl p-5 sm:p-7">
          {full ? (
            <div className="text-sm text-ink-2">
              <p className="font-[600] text-ink">Your plan&apos;s site limit is reached.</p>
              <p className="mt-1">Archive a site you no longer need, or <Link href="/app/settings/plan" className="link">change plan</Link> to add more.</p>
            </div>
          ) : (
            <AddSiteForm action={createSiteAction} agency={s.org.kind === 'agency'} canScan={hasRole(s.org.role, 'member')} />
          )}
        </div>
        <dl className="space-y-6 border-t border-line-strong pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <div>
            <dt className="flex items-center gap-2 text-sm font-[600] text-ink"><IconScan size={16} />Public scans need nothing from you</dt>
            <dd className="mt-1.5 text-sm text-ink-2">A real browser opens the public pages like a visitor would, on a phone and a desktop, follows robots.txt and only looks. It never submits forms, logs in, books or buys.</dd>
          </div>
          <div>
            <dt className="flex items-center gap-2 text-sm font-[600] text-ink"><IconLock size={16} />Verification is optional</dt>
            <dd className="mt-1.5 text-sm text-ink-2">After adding the site you can prove you control it with a meta tag, a file or a DNS record. It is not needed for public scans; it will be required for authorised journey tests, which are planned.</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
