import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { ScanList } from '@/components/app/scans/scan-list';
import { PageTitle } from '@/components/app/section';
import { IconScan } from '@/components/icons';
import { EmptyState } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { PLANS } from '@/lib/plans';
import { requireOrg } from '@/server/auth';
import { getOrgSettings } from '@/server/queries/org';
import { listScans } from '@/server/queries/scans';

export const metadata: Metadata = { title: 'Scans' };

const FILTERS = [{ v: 'all', t: 'All' }, { v: 'active', t: 'Running' }, { v: 'done', t: 'Finished' }] as const;

export default async function ScansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f.v === sp.show)?.v ?? 'all';
  const s = await requireOrg('viewer');
  const ctx = { orgId: s.org.id, userId: s.user.id };
  const [scans, settings] = await Promise.all([listScans(ctx, { status: filter, limit: 200 }), getOrgSettings(ctx)]);
  const plan = PLANS[s.org.plan];
  const now = requestTime();
  const used = settings?.usage.scansThisMonth ?? 0;
  return (
    <>
      <PageTitle crumbs={[{ label: 'Scans' }]} title="Scans"
        sub={<>{used} of {plan.scansPerMonth} scans used this month on the {plan.name} plan. Failed and canceled scans do not count. <Link href="/app/settings/plan" className="link inline-flex min-h-11 items-center lg:min-h-0">Limits</Link></>} />
      <nav aria-label="Scan filter" className="mb-4 flex gap-1">
        {FILTERS.map((f) => (
          <Link key={f.v} href={f.v === 'all' ? '/app/scans' : `/app/scans?show=${f.v}`} aria-current={filter === f.v ? 'page' : undefined} className={cn('app-seg', filter === f.v && 'is-on')}>{f.t}</Link>
        ))}
      </nav>
      {scans.length ? (
        <ScanList now={now} rows={scans.map((x) => ({
          id: x.id, status: x.status, origin: x.origin, score: x.score, createdAt: x.createdAt, finishedAt: x.finishedAt, startedAt: x.startedAt,
          siteName: x.siteName, hostname: x.hostname, findings: typeof x.stats.findings === 'number' ? x.stats.findings : null,
          pagesVisited: typeof x.stats.pagesVisited === 'number' ? x.stats.pagesVisited : null, createdByName: x.createdByName, shared: x.shared, error: x.error,
          durationMs: typeof x.stats.durationMs === 'number' ? x.stats.durationMs : null,
        }))} />
      ) : (
        <EmptyState icon={<IconScan size={20} />} title={filter === 'active' ? 'Nothing is scanning right now' : 'No scans yet'}>
          {filter === 'active' ? 'Scans you start, scheduled scans and retests appear here while they run.' : 'Start a scan from a site’s page, or press Ctrl K and type “scan”.'}
        </EmptyState>
      )}
    </>
  );
}
