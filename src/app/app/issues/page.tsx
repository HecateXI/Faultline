import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { IssueFilters } from '@/components/app/issues/filters';
import { IssueList } from '@/components/app/issues/issue-list';
import { PageTitle } from '@/components/app/section';
import { pathOf } from '@/components/app/format';
import { IconCheck, IconClose, IconFilter } from '@/components/icons';
import { EmptyState } from '@/components/ui/panel';
import { CATEGORY_LABELS, type Category, type Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import { hasRole, requireOrg } from '@/server/auth';
import { listIssues, type IssueStatus } from '@/server/queries/issues';
import { listSites } from '@/server/queries/sites';
import { retestIssueAction, setIssueStatusAction } from '../actions';

export const metadata: Metadata = { title: 'Issues' };

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');
const STATUSES: Array<{ v: IssueStatus | 'all'; t: string }> = [{ v: 'open', t: 'Open' }, { v: 'resolved', t: 'Resolved' }, { v: 'ignored', t: 'Ignored' }, { v: 'all', t: 'All' }];

export default async function IssuesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const s = await requireOrg('viewer');
  const ctx = { orgId: s.org.id, userId: s.user.id };
  const status = (STATUSES.find((x) => x.v === one(sp.status))?.v ?? 'open') as IssueStatus | 'all';
  const values = { status, severity: one(sp.severity), site: one(sp.site), category: one(sp.category), confidence: one(sp.confidence), q: one(sp.q).slice(0, 100), page: one(sp.page) };
  const [result, sites] = await Promise.all([
    listIssues(ctx, {
      status, severity: (values.severity || undefined) as Severity | undefined, siteId: values.site || undefined, category: (values.category || undefined) as Category | undefined,
      confidence: (values.confidence || undefined) as 'confirmed' | 'suspected' | undefined, q: values.q || undefined, page: values.page || undefined,
    }),
    listSites(ctx),
  ]);
  const now = requestTime();
  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...values, ...patch })) if (v && !(k === 'status' && v === 'open')) p.set(k, v);
    return p.size ? `?${p}` : '';
  };
  const filtered = !!(values.severity || values.site || values.category || values.confidence || values.q || values.page);
  const siteName = values.site ? sites.find((x) => x.id === values.site)?.name : null;
  const total = result.counts.open + result.counts.resolved + result.counts.ignored;

  return (
    <>
      <PageTitle crumbs={[{ label: 'Issues' }]} title="Issues" sub={siteName ? `On ${siteName}.` : 'Every problem found on your sites, tracked across scans.'} />
      <div className="mb-5 flex flex-col gap-4">
        <nav aria-label="Issue status" className="flex flex-wrap gap-1">
          {STATUSES.map((x) => {
            const n = x.v === 'all' ? total : result.counts[x.v];
            return (
              <Link key={x.v} href={`/app/issues${qs({ status: x.v })}`} aria-current={status === x.v ? 'page' : undefined} className={cn('app-seg', status === x.v && 'is-on')}>
                {x.t} <span className="tabular text-ink-3">{n}</span>
              </Link>
            );
          })}
        </nav>
        <IssueFilters values={values} sites={sites.map((x) => ({ id: x.id, name: x.name }))} categories={(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => ({ id: c, label: CATEGORY_LABELS[c] }))} />
        {values.page && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <IconFilter size={13} className="text-ink-3" />On the page <span className="mono text-ink">{pathOf(values.page)}</span>
            <Link href={`/app/issues${qs({ page: '' })}`} className="inline-flex min-h-8 items-center gap-1 text-ink-3 hover:text-ink"><IconClose size={12} />remove</Link>
          </p>
        )}
      </div>

      {result.items.length ? (
        <>
          <p className="mb-2 text-xs text-ink-3" role="status">{result.items.length}{result.truncated ? '+' : ''} {result.items.length === 1 ? 'issue' : 'issues'}{filtered ? ' match the filters' : ''}{status === 'open' ? ', ranked: most severe first, confirmed before suspected, then those that keep coming back' : ''}.</p>
          <IssueList items={result.items} now={now} showSite={!values.site} actions={{ status: setIssueStatusAction, retest: retestIssueAction, canAct: hasRole(s.org.role, 'member') }} />
          {result.truncated && <p className="mt-3 text-xs text-ink-3">Showing the first {result.items.length}. Use the filters to narrow the list.</p>}
        </>
      ) : (
        <EmptyState icon={filtered ? <IconFilter size={20} /> : <IconCheck size={20} />}
          title={filtered ? 'No issues match these filters' : status === 'open' ? (sites.length ? 'No open issues' : 'No sites yet') : `No ${status === 'all' ? '' : status} issues`}>
          {filtered ? 'Try fewer filters.' : status === 'open' ? (sites.length ? 'Scans found nothing that needs fixing right now. They keep checking.' : 'Add a site and run a scan; problems it finds appear here.') : 'Issues move here when they are resolved or ignored.'}
        </EmptyState>
      )}
    </>
  );
}
