import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { IssueStatusActions } from '@/components/app/issues/status-actions';
import { IssueTimeline } from '@/components/app/issues/timeline';
import { PageTitle, SectionTitle } from '@/components/app/section';
import { categoryLabel, DIFFICULTY_HINT, DIFFICULTY_LABEL, pageLabel, viewportWords } from '@/components/app/format';
import { CATEGORY_ICON, IconExternal } from '@/components/icons';
import { EvidenceInspector } from '@/components/report/evidence/inspector';
import { EvidenceRecords } from '@/components/report/evidence/records';
import { shotsForFinding } from '@/components/report/evidence/shots';
import { Badge, ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import type { Category } from '@/engine/types';
import { hasRole, requireOrg } from '@/server/auth';
import { getIssueDetail } from '@/server/queries/issues';
import { retestIssueAction, setIssueStatusAction } from '../../actions';

export const metadata: Metadata = { title: 'Issue' };

export default async function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireOrg('viewer');
  const d = await getIssueDetail({ orgId: s.org.id, userId: s.user.id }, id);
  if (!d) notFound();
  const now = requestTime();
  const { issue, site, finding } = d;
  const Icon = CATEGORY_ICON[issue.category as Category];
  const shots = finding ? shotsForFinding({ id: finding.id, evidence: finding.evidence, pageUrl: finding.pageUrl }, d.pages, d.artifacts) : [];
  const page = finding?.pageUrl ? pageLabel(finding.pageUrl, site.hostname) : null;
  const records = finding?.evidence.some((e) => e.kind !== 'screenshot') ?? false;
  const canAct = hasRole(s.org.role, 'member');

  return (
    <>
      <PageTitle
        crumbs={[{ href: '/app/issues', label: 'Issues' }, { href: `/app/sites/${site.id}?tab=issues`, label: site.name }]}
        title={<span className="block max-w-[40em] text-balance">{issue.title}</span>}
        compact={issue.title.length > 56}
        badges={<>
          <SeverityBadge severity={issue.severity} />
          <ConfidenceBadge confidence={issue.confidence} />
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">{Icon && <Icon size={14} className="text-ink-3" />}{categoryLabel(issue.category)}</span>
          {issue.status === 'resolved' && <Badge tone="pass">Resolved</Badge>}
          {issue.status === 'ignored' && <Badge tone="outline">Ignored</Badge>}
          {issue.recurrences > 0 && <Badge tone="high">Came back {issue.recurrences === 1 ? 'once' : `${issue.recurrences} times`}</Badge>}
        </>}
        sub={finding ? (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            {finding.pageUrl && <a href={finding.pageUrl} target="_blank" rel="noopener noreferrer nofollow" className="mono inline-flex min-h-8 items-center gap-1 text-ink-2 hover:text-ink lg:min-h-0">{page}<IconExternal size={11} /><span className="sr-only"> (opens the page in a new tab)</span></a>}
            {viewportWords(finding.viewport) && <span>{viewportWords(finding.viewport)}</span>}
            {finding.affectedCount > 1 && <span>{finding.affectedCount} places affected</span>}
          </span>
        ) : undefined}
      />

      {canAct && (
        <div className="app-glass-card mb-10 rounded-xl px-4 py-3.5 sm:px-5">
          <IssueStatusActions issueId={issue.id} status={issue.status} statusAction={setIssueStatusAction} retestAction={retestIssueAction} runningScanId={d.runningScanId} siteArchived={site.archived} />
          {issue.status === 'ignored' && issue.ignoredReason && <p className="mt-2 text-xs text-ink-2">Ignored because: “{issue.ignoredReason}”</p>}
        </div>
      )}
      {!canAct && issue.status === 'ignored' && issue.ignoredReason && <p className="mb-8 border-l-2 border-line-strong pl-3 text-sm text-ink-2">Ignored because: “{issue.ignoredReason}”</p>}

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="min-w-0 space-y-8">
          {finding ? (
            <>
              <Part title="What a customer experiences"><p className="text-md leading-relaxed text-ink">{finding.impact}</p></Part>
              <Part title="What we found"><p className="text-sm leading-relaxed text-ink-2">{finding.explanation}</p></Part>
              <Part title="What to do">
                <p className="text-sm leading-relaxed text-ink-2">{finding.recommendation}</p>
                <p className="mt-2 text-xs text-ink-3"><span className="font-[560] text-ink-2">{DIFFICULTY_LABEL[finding.difficulty]}.</span> {DIFFICULTY_HINT[finding.difficulty]}</p>
              </Part>
              {finding.reproSteps.length > 0 && (
                <Part title="Check it yourself">
                  <ol className="space-y-1.5">
                    {finding.reproSteps.map((step, i) => (
                      <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-sm text-ink-2"><span className="diag pt-0.5 text-ink-3">{i + 1}.</span><span className="min-w-0 break-words">{step}</span></li>
                    ))}
                  </ol>
                </Part>
              )}
              {finding.confidence === 'suspected' && (
                <p className="border-l-2 border-dashed border-line-strong pl-3 text-xs text-ink-2">Suspected: a strong signal, not a certainty. Public scans never press buttons or submit forms, so please confirm it yourself.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-3">The evidence of the last observation is no longer stored (it may be older than your plan&apos;s history).</p>
          )}
          <section aria-labelledby="tl-h" className="border-t border-line-strong pt-6">
            <SectionTitle id="tl-h" title="Timeline" />
            <IssueTimeline d={d} now={now} />
          </section>
        </div>

        <section aria-labelledby="ev-h" className="min-w-0">
          <SectionTitle id="ev-h" title="Evidence" aside={finding ? <Link href={`/app/scans/${finding.scanId}`} className="link text-xs">From this scan</Link> : undefined}>
            Captured during the most recent scan that found this problem. Scanned text is shown as text, never run.
          </SectionTitle>
          {finding && (shots.length > 0 || records) ? (
            <div className="space-y-6">
              {shots.length > 0 && <EvidenceInspector shots={shots} srcBase={{ token: null }} path={page || site.hostname} title={issue.title} />}
              <EvidenceRecords evidence={finding.evidence} host={site.hostname} />
            </div>
          ) : <p className="border-t border-line pt-3 text-sm text-ink-3">No evidence stored for the latest observation.</p>}
        </section>
      </div>
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xs font-[600] text-ink-3">{title}</h2>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}
