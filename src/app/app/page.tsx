import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { HealthStrata } from '@/components/app/health/strata';
import { ChangesList, FixFirstList, HealthSummary, UsageBlock } from '@/components/app/overview/parts';
import { LiveScanRow } from '@/components/app/scans/live';
import { AddSiteForm } from '@/components/app/sites/add-site-form';
import { PageTitle, SectionTitle } from '@/components/app/section';
import { timeAgo } from '@/components/app/format';
import { IconCheck, IconGlobe, IconPlus } from '@/components/icons';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/panel';
import { hasRole, requireOrg } from '@/server/auth';
import { getOverview } from '@/server/queries/overview';
import { createSiteAction } from './actions';

export const metadata: Metadata = { title: 'Overview' };

export default async function OverviewPage() {
  const s = await requireOrg('viewer');
  const data = await getOverview({ orgId: s.org.id, userId: s.user.id }, s.org.plan);
  const now = requestTime();
  const canManage = hasRole(s.org.role, 'admin');

  if (data.sites.length === 0) {
    return (
      <>
        <PageTitle crumbs={[{ label: 'Overview' }]} title={s.org.name} sub="No websites yet." />
        <section aria-labelledby="first-site" className="grid gap-x-16 gap-y-10 border-t border-line-strong pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <h2 id="first-site" className="display-s text-ink">Add the first website to watch</h2>
            <p className="mt-3 max-w-[48ch] text-base text-ink-2">
              A real browser visits it like a customer, on a phone and on a desktop, and keeps the evidence for every problem it finds.
              Public pages only: it never submits forms, logs in or buys anything.
            </p>
            {data.usage.archivedSites > 0 && <p className="mt-4 text-sm text-ink-3"><Link href="/app/sites?archived=1" className="link">{data.usage.archivedSites} archived {data.usage.archivedSites === 1 ? 'site' : 'sites'}</Link> can be restored.</p>}
          </div>
          {canManage ? (
            <div className="app-glass-card rounded-xl p-5 sm:p-6"><AddSiteForm action={createSiteAction} agency={s.org.kind === 'agency'} canScan={hasRole(s.org.role, 'member')} /></div>
          ) : (
            <EmptyState icon={<IconGlobe size={20} />} title="Nothing to show yet">Ask an admin or owner of {s.org.name} to add a website.</EmptyState>
          )}
        </section>
      </>
    );
  }

  const last = data.sites.map((x) => x.lastScan?.at).filter((x): x is string => !!x).sort().pop();
  const openTotal = data.open.critical + data.open.high + data.open.medium + data.open.low;
  return (
    <>
      <PageTitle
        crumbs={[{ label: 'Overview' }]}
        title={s.org.name}
        sub={`${data.sites.length} ${data.sites.length === 1 ? 'website' : 'websites'} monitored${last ? ` · last scan ${timeAgo(last, now)}` : ''}`}
        actions={canManage ? <ButtonLink href="/app/sites/new" variant="secondary" icon={<IconPlus size={14} />}>Add site</ButtonLink> : undefined}
      />

      <section aria-labelledby="health-h" className="app-aurora-field -mx-4 px-4 sm:-mx-6 sm:px-6 md:-mx-8 md:px-8 lg:-mx-10 lg:px-10">
        <h2 id="health-h" className="sr-only">Health of every site</h2>
        <HealthSummary sites={data.sites} open={data.open} />
        <div className="mt-6"><HealthStrata sites={data.sites} now={now} /></div>
      </section>

      <div className="mt-12 grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <section aria-labelledby="fix-h">
          <SectionTitle id="fix-h" title="Fix first" aside={openTotal > data.fixFirst.length ? <Link href="/app/issues" className="link text-xs">All {openTotal} open issues</Link> : undefined}>
            Across all sites: most severe first, confirmed before suspected, then problems that keep coming back.
          </SectionTitle>
          {data.fixFirst.length ? <FixFirstList items={data.fixFirst} now={now} /> : (
            <div className="flex items-start gap-3 border-t border-line-strong pt-4 text-sm text-ink-2">
              <IconCheck size={16} className="mt-0.5 shrink-0 text-pass" />
              <p>No open issues. Scans keep checking; anything new appears here first.</p>
            </div>
          )}
        </section>

        <div className="space-y-12">
          {data.running.length > 0 && (
            <section aria-labelledby="run-h">
              <SectionTitle id="run-h" title="Scanning now" />
              <ul className="divide-y divide-line border-y border-line">
                {data.running.map((r) => (
                  <li key={r.id}>
                    <LiveScanRow scanId={r.id} siteName={r.siteName ?? r.hostname} host={r.hostname} href={`/app/scans/${r.id}`}
                      initial={{ status: r.status, progress: r.progress, score: null, error: null, finishedAt: null }} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="chg-h">
            <SectionTitle id="chg-h" title="Recent changes">Last 30 days.</SectionTitle>
            <ChangesList items={data.changes} now={now} />
          </section>
          <section aria-labelledby="use-h">
            <SectionTitle id="use-h" title="Usage" />
            <div className="border-t border-line"><UsageBlock usage={data.usage} canManagePlan={hasRole(s.org.role, 'owner')} /></div>
          </section>
        </div>
      </div>
    </>
  );
}
