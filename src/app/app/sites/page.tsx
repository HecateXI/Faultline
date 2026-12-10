import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { PageTitle } from '@/components/app/section';
import { SitesTable } from '@/components/app/sites/sites-list';
import { IconGlobe, IconPlus } from '@/components/icons';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { listSites } from '@/server/queries/sites';

export const metadata: Metadata = { title: 'Sites' };

export default async function SitesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const archived = sp.archived === '1';
  const s = await requireOrg('viewer');
  const ctx = { orgId: s.org.id, userId: s.user.id };
  const [sites, other] = await Promise.all([listSites(ctx, { archived }), listSites(ctx, { archived: !archived })]);
  const plan = PLANS[s.org.plan];
  const active = archived ? other.length : sites.length;
  const canManage = hasRole(s.org.role, 'admin');
  const now = requestTime();
  const archivedCount = archived ? sites.length : other.length;

  return (
    <>
      <PageTitle
        crumbs={[{ label: 'Sites' }]}
        title={archived ? 'Archived sites' : 'Sites'}
        sub={archived ? 'Archived sites keep their history, are not scanned and do not count against your plan.' : `${active} of ${plan.maxSites} ${plan.maxSites === 1 ? 'site' : 'sites'} on the ${plan.name} plan.`}
        actions={canManage && !archived ? (
          active >= plan.maxSites
            ? <span className="text-xs text-ink-3">Site limit reached. <Link href="/app/settings/plan" className="link">See plans</Link></span>
            : <ButtonLink href="/app/sites/new" icon={<IconPlus size={14} />}>Add site</ButtonLink>
        ) : undefined}
      />
      {(archivedCount > 0 || archived) && (
        <nav aria-label="Site lists" className="mb-4 flex gap-1 text-sm">
          <Link href="/app/sites" aria-current={!archived ? 'page' : undefined} className={cn('app-seg', !archived && 'is-on')}>Active <span className="tabular text-ink-3">{active}</span></Link>
          <Link href="/app/sites?archived=1" aria-current={archived ? 'page' : undefined} className={cn('app-seg', archived && 'is-on')}>Archived <span className="tabular text-ink-3">{archivedCount}</span></Link>
        </nav>
      )}
      {sites.length ? (
        <SitesTable sites={sites} now={now} agency={s.org.kind === 'agency'} archived={archived} />
      ) : archived ? (
        <EmptyState icon={<IconGlobe size={20} />} title="No archived sites">Sites you archive appear here and can be restored.</EmptyState>
      ) : (
        <EmptyState icon={<IconGlobe size={20} />} title="No websites yet" action={canManage ? <ButtonLink href="/app/sites/new" icon={<IconPlus size={14} />}>Add your first site</ButtonLink> : undefined}>
          {canManage ? 'Add a website and run a first scan to see how it works for your customers.' : 'Ask an admin or owner to add a website.'}
        </EmptyState>
      )}
    </>
  );
}
