import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveScanPanel } from '@/components/app/scans/live';
import { PageTitle } from '@/components/app/section';
import { RunScanForm } from '@/components/app/sites/site-forms';
import { formatDateTime, formatDuration, ORIGIN_LABEL, SCAN_STATUS_LABEL } from '@/components/app/format';
import { IconArrowRight, IconUntested } from '@/components/icons';
import { ReportView } from '@/components/report/report-view';
import { terminalKind } from '@/components/report/terminal-state';
import { Badge } from '@/components/ui/badge';
import { Callout } from '@/components/ui/panel';
import { hasRole, requireOrg } from '@/server/auth';
import { getScanHeader } from '@/server/queries/scans';
import { loadReportForOrg } from '@/server/report/load';
import { startScanAction } from '../../actions';

export const metadata: Metadata = { title: 'Scan' };

const WHY: Record<string, { title: string; body: string }> = {
  robots_disallowed: { title: 'The site asks robots not to visit', body: 'Its robots.txt file disallows automated visitors, and we follow it. No page was opened, so nothing was tested. If it is your site, allow our scanner in robots.txt and scan again.' },
  bot_protection: { title: 'A firewall turned the scanner away', body: 'Bot protection answered instead of the website, so there was nothing we could honestly check. Nothing was tested. You can allow our scanner in the protection settings.' },
  unreachable: { title: 'The website did not answer', body: 'The address did not respond, or not in time. That can be a site that is down, a typo or a site that is not public. Nothing was tested; check that it opens in a browser and scan again.' },
  forbidden_target: { title: 'This address cannot be scanned', body: 'It points to a private or internal network address, which the scanner refuses before making any request. Nothing was tested.' },
  opted_out: { title: 'The owner opted out of scans', body: 'The owner of this domain asked us not to scan it, and we respect that without exceptions. Nothing was tested.' },
  failed: { title: 'The scan failed on our side', body: 'It stopped before it could finish. This says nothing about the website; no partial results are shown. Try again in a minute; failed scans do not count against your allowance.' },
  canceled: { title: 'The scan was canceled', body: 'It was stopped before it started, for example because the site was archived. Nothing was tested and it does not count against your allowance.' },
  blocked: { title: 'The website could not be scanned', body: 'The scan ended before any page could be checked. Nothing was tested.' },
};

export default async function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireOrg('viewer');
  const ctx = { orgId: s.org.id, userId: s.user.id };
  const h = await getScanHeader(ctx, id);
  if (!h) notFound();
  const canScan = hasRole(s.org.role, 'member') && !!h.siteId && !h.siteArchived;
  const crumbs = [{ href: '/app/scans', label: 'Scans' }, ...(h.siteId ? [{ href: `/app/sites/${h.siteId}`, label: h.siteName ?? h.hostname }] : [])];
  const active = h.status === 'queued' || h.status === 'running';
  const meta = (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
      <span>{ORIGIN_LABEL[h.origin] ?? h.origin} scan{h.createdByName ? ` started by ${h.createdByName}` : ''}</span>
      <span>{formatDateTime(h.startedAt ?? h.queuedAt)}</span>
      {h.limits.maxPages ? <span>up to {h.limits.maxPages} pages</span> : null}
    </span>
  );

  if (active) {
    return (
      <>
        <PageTitle crumbs={crumbs} title={h.siteName ?? h.hostname} badges={<Badge tone="accent"><span className="live-dot" aria-hidden="true" />{SCAN_STATUS_LABEL[h.status]}</Badge>} sub={meta} />
        <LiveScanPanel scanId={h.id} host={h.hostname} initial={{ status: h.status as 'queued' | 'running', progress: h.progress, score: h.score, error: h.error, finishedAt: h.finishedAt }} />
      </>
    );
  }

  if (h.status !== 'completed') {
    const kind = terminalKind({ status: h.status, error: h.error });
    const why = WHY[kind] ?? WHY.blocked;
    return (
      <>
        <PageTitle crumbs={crumbs} title={h.siteName ?? h.hostname} badges={<Badge tone="untested"><IconUntested size={11} />{SCAN_STATUS_LABEL[h.status]}</Badge>} sub={meta} />
        <section aria-labelledby="why-h" className="grid gap-x-12 gap-y-6 border-t border-line-strong pt-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <div>
            <h2 id="why-h" className="display-s text-ink">{why.title}</h2>
            <p className="mt-3 max-w-[56ch] text-base text-ink-2">{why.body}</p>
            {h.error && <p className="mt-4 border-l-2 border-line-strong pl-3 text-sm text-ink-2"><span className="text-ink-3">Recorded reason: </span>{h.error}</p>}
          </div>
          <div className="space-y-4">
            <p className="flex items-start gap-2 text-sm text-ink-2"><IconUntested size={16} className="mt-0.5 shrink-0 text-untested" />No score and no findings: an unfinished scan is never counted as a pass or a fail, and the site&apos;s open issues stay as they were.</p>
            {canScan && <RunScanForm action={startScanAction} siteId={h.siteId!} label="Scan again" />}
            {h.previousScanId && <Link href={`/app/scans/${h.previousScanId}`} className="link inline-flex items-center gap-1 text-sm">Previous completed scan<IconArrowRight size={13} /></Link>}
          </div>
        </section>
      </>
    );
  }

  const data = await loadReportForOrg({ orgId: s.org.id, userId: s.user.id, scanId: h.id });
  if (!data) notFound();
  const untested = data.checks.filter((c) => c.status === 'untested').length;
  const visited = h.stats.pagesVisited ?? data.pages.length;
  const atLimit = typeof h.limits.maxPages === 'number' && visited >= h.limits.maxPages;
  const failedPages = data.pages.filter((p) => p.error || (p.statusCode !== null && p.statusCode >= 400)).length;
  const delta = h.score !== null && h.previousScore !== null ? h.score - h.previousScore : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="text-xs font-[550] text-ink-3">
        <ol className="flex flex-wrap items-center gap-x-1.5">
          {crumbs.map((c, i) => (
            <li key={c.href} className="flex items-center gap-x-1.5">{i > 0 && <span aria-hidden="true" className="text-line-strong">/</span>}<Link href={c.href} className="inline-flex min-h-8 items-center hover:text-ink lg:min-h-0">{c.label}</Link></li>
          ))}
          <li className="flex items-center gap-x-1.5"><span aria-hidden="true" className="text-line-strong">/</span><span>{formatDateTime(h.finishedAt)}</span></li>
        </ol>
      </nav>
      <div className="app-glass-card mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-xl px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-2">
          <span>{ORIGIN_LABEL[h.origin] ?? h.origin} scan{h.createdByName ? ` by ${h.createdByName}` : ''}</span>
          {h.stats.durationMs ? <span>took {formatDuration(h.stats.durationMs)}</span> : null}
          {h.previousScanId ? (
            <Link href={`/app/scans/${h.previousScanId}`} className="link">
              {delta === null ? 'Previous scan' : delta === 0 ? 'Same score as the previous scan' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} since the previous scan`}
            </Link>
          ) : h.siteId ? <span className="text-ink-3">First completed scan of this site: its findings are the starting point</span> : null}
        </div>
        {canScan && <RunScanForm action={startScanAction} siteId={h.siteId!} label="Scan again" />}
      </div>
      {(atLimit || untested > 0 || failedPages > 0) && (
        <Callout tone="note" title="What this scan did not cover" className="mt-4">
          <ul className="mt-1 space-y-1">
            {atLimit && <li>It reached the plan&apos;s limit of {h.limits.maxPages} pages. Pages beyond that were not visited, so problems there are not in this report.</li>}
            {failedPages > 0 && <li>{failedPages} {failedPages === 1 ? 'page' : 'pages'} could not be opened or answered with an error; checks that needed them could not run there.</li>}
            {untested > 0 && <li>{untested} {untested === 1 ? 'check' : 'checks'} could not be tested on this visit. They are neither a pass nor a fail and are left out of the score. <a href="#not-tested" className="link">See which</a></li>}
          </ul>
        </Callout>
      )}
      <div className="fl-report app-report -mt-4">
        <ReportView data={data} access={{ token: null }} free={false} />
      </div>
    </>
  );
}
