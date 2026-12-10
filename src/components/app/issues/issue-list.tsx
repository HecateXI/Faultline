/**
 * Issue list with expanding rows (native <details>: works without JavaScript; the height animates where the
 * browser supports ::details-content). Collapsed: severity, title, site and page, certainty, how often it was seen.
 * Expanded: what a customer experiences, what to do and how hard it is, plus the status actions. Server component;
 * only the status actions are a client island.
 */
import Link from 'next/link';
import { CATEGORY_ICON, IconArrowRight, IconChevronRight, IconSeverity } from '@/components/icons';
import { Badge, ConfidenceBadge } from '@/components/ui/badge';
import type { Category, Difficulty, Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { FormAction } from '../action-state';
import { categoryLabel, DIFFICULTY_HINT, DIFFICULTY_LABEL, pathOf, timeAgo } from '../format';
import { IssueStatusActions } from './status-actions';

const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const SEV_WORD: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

export interface IssueRowData {
  id: string; title: string; severity: Severity; confidence: 'confirmed' | 'suspected'; category: string; status: 'open' | 'resolved' | 'ignored';
  siteId?: string; siteName?: string; recurrences: number; seen?: number; firstDetectedAt: string; lastSeenAt: string; resolvedAt?: string | null;
  ignoredReason?: string | null; pageUrl: string | null; impact: string | null; recommendation?: string | null; difficulty?: Difficulty | null; affectedCount?: number;
}

export function IssueList({ items, now, showSite = true, actions }: {
  items: IssueRowData[]; now: number; showSite?: boolean;
  actions: { status: FormAction; retest: FormAction<{ scanId: string }>; canAct: boolean } | null;
}) {
  return (
    <ul className="border-t border-line-strong">
      {items.map((it) => {
        const Icon = CATEGORY_ICON[it.category as Category];
        return (
          <li key={it.id} className="border-b border-line">
            <details className="issue-row group/row">
              <summary className="app-row grid cursor-pointer grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-x-3 py-3 md:grid-cols-[1rem_minmax(0,1fr)_9rem_7rem_1rem] md:items-center md:gap-x-4">
                <IconSeverity severity={it.severity} size={14} className={cn('mt-[3px] md:mt-0', SEV_TEXT[it.severity])} />
                <span className="min-w-0">
                  <span className="block text-sm font-[600] leading-5 text-ink"><span className="sr-only">{SEV_WORD[it.severity]}: </span>{it.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-2xs text-ink-3">
                    {showSite && it.siteName && <span className="font-[560] text-ink-2">{it.siteName}</span>}
                    {it.pageUrl && (pathOf(it.pageUrl) === '/' ? <span>home page</span> : <span className="mono max-w-[26ch] truncate">{pathOf(it.pageUrl)}</span>)}
                    <span className="inline-flex items-center gap-1">{Icon && <Icon size={12} />}{categoryLabel(it.category)}</span>
                    {it.status !== 'open' && <Badge tone={it.status === 'resolved' ? 'pass' : 'outline'}>{it.status === 'resolved' ? 'Resolved' : 'Ignored'}</Badge>}
                    {it.recurrences > 0 && <span className="text-high-ink">came back {it.recurrences === 1 ? 'once' : `${it.recurrences}×`}</span>}
                  </span>
                </span>
                <span className="hidden md:block"><ConfidenceBadge confidence={it.confidence} /></span>
                <span className="text-right text-2xs text-ink-3 md:text-left">
                  <span className="block">{it.status === 'resolved' && it.resolvedAt ? `resolved ${timeAgo(it.resolvedAt, now)}` : `seen ${timeAgo(it.lastSeenAt, now)}`}</span>
                  {typeof it.seen === 'number' && it.seen > 0 && <span className="hidden md:block">in {it.seen} {it.seen === 1 ? 'scan' : 'scans'}</span>}
                </span>
                <IconChevronRight size={14} className="issue-chevron hidden text-ink-3 md:block" />
              </summary>
              <div className="grid gap-x-10 gap-y-4 pb-5 pl-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:pr-8">
                <div className="space-y-3">
                  <div className="md:hidden"><ConfidenceBadge confidence={it.confidence} /></div>
                  {it.impact && (
                    <div>
                      <p className="text-2xs font-[600] text-ink-3">What a customer experiences</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink">{it.impact}</p>
                    </div>
                  )}
                  {it.status === 'ignored' && it.ignoredReason && <p className="border-l-2 border-line-strong pl-3 text-xs text-ink-2">Ignored: {it.ignoredReason}</p>}
                </div>
                <div className="space-y-3">
                  {it.recommendation && (
                    <div>
                      <p className="text-2xs font-[600] text-ink-3">What to do</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-2">{it.recommendation}</p>
                      {it.difficulty && <p className="mt-1 text-2xs text-ink-3">{DIFFICULTY_LABEL[it.difficulty]}: {DIFFICULTY_HINT[it.difficulty]}</p>}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Link href={`/app/issues/${it.id}`} className="link inline-flex min-h-8 items-center gap-1 text-sm">Evidence and timeline<IconArrowRight size={13} /></Link>
                    {it.affectedCount && it.affectedCount > 1 ? <span className="text-2xs text-ink-3">{it.affectedCount} places affected</span> : null}
                  </div>
                  {actions?.canAct && (
                    <IssueStatusActions issueId={it.id} status={it.status} statusAction={actions.status} retestAction={actions.retest} runningScanId={null} siteArchived={false} compact />
                  )}
                </div>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
