/**
 * An issue's history: a presence strip (one mark per completed scan of the site since the issue was first seen:
 * solid = the scan found it, hollow = the scan did not), the key dates, and the log of what happened (detected,
 * resolved by a scan, and every manual change with who and why). Server component.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { IssueDetail } from '@/server/queries/issues';
import { formatDate, formatDateTime, ORIGIN_LABEL, timeAgo } from '../format';

const ACTION_WORD: Record<string, string> = {
  'issue.resolved': 'Marked as resolved', 'issue.ignored': 'Ignored', 'issue.open': 'Reopened',
};

export function IssueTimeline({ d, now }: { d: IssueDetail; now: number }) {
  const { issue, presence, events } = d;
  const seen = presence.filter((p) => p.seen).length;
  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
        <Fact term="First detected">{formatDate(issue.firstDetectedAt)}</Fact>
        <Fact term="Last seen">{timeAgo(issue.lastSeenAt, now)}</Fact>
        <Fact term={issue.status === 'resolved' ? 'Resolved' : 'Came back'}>
          {issue.status === 'resolved' && issue.resolvedAt ? formatDate(issue.resolvedAt) : issue.recurrences ? `${issue.recurrences} ${issue.recurrences === 1 ? 'time' : 'times'}` : 'never'}
        </Fact>
        <Fact term="Seen in">{presence.length ? `${seen} of ${presence.length} scans` : '—'}</Fact>
      </dl>

      {presence.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-2xs text-ink-3">Every completed scan since it was first found, oldest first</p>
          <ol className="flex flex-wrap gap-1" aria-label="Scans since first detection">
            {presence.map((p) => (
              <li key={p.scanId}>
                <Link href={`/app/scans/${p.scanId}`} title={`${formatDateTime(p.at)} · ${ORIGIN_LABEL[p.origin] ?? p.origin} scan · ${p.seen ? 'found' : 'not found'}`}
                  aria-label={`${formatDateTime(p.at)}: ${p.seen ? 'found in this scan' : 'not found in this scan'}`}
                  className="app-presence flex size-6 items-center justify-center rounded-xs max-lg:size-9">
                  <span className={cn('block h-4 w-2.5', p.seen ? (issue.severity === 'critical' ? 'bg-critical' : issue.severity === 'high' ? 'bg-high' : issue.severity === 'medium' ? 'bg-medium' : 'bg-low') : 'border border-line-strong')} />
                </Link>
              </li>
            ))}
          </ol>
          <p className="mt-2 flex gap-4 text-2xs text-ink-3" aria-hidden="true">
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-2 bg-ink-2" />found</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-2 border border-line-strong" />not found</span>
          </p>
        </div>
      )}

      <ol className="mt-6 border-l border-line-strong">
        {events.map((e, i) => (
          <li key={i} className="relative pb-4 pl-5 last:pb-0">
            <span className={cn('absolute top-1.5 -left-[4.5px] size-2', e.kind === 'resolved_by_scan' ? 'bg-pass' : e.kind === 'detected' ? 'bg-ink' : 'border border-ink-2 bg-bg')} aria-hidden="true" />
            <p className="text-sm text-ink">
              {e.kind === 'detected' ? 'First detected by a scan' : e.kind === 'resolved_by_scan' ? 'Resolved: a scan no longer found it' : `${ACTION_WORD[e.action ?? ''] ?? e.action}${e.who ? ` by ${e.who}` : ''}`}
            </p>
            {e.reason && <p className="mt-0.5 text-xs text-ink-2">“{e.reason}”</p>}
            <time dateTime={e.at} className="text-2xs text-ink-3">{formatDateTime(e.at)}</time>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-2xs text-ink-3">{term}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}
