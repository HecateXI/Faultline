/**
 * Scan history rows: status, site, how it was started, score, pages and findings, who started it, when.
 * The whole row opens the scan. Running scans show a live dot (their progress lives on the scan page).
 */
import Link from 'next/link';
import { IconArrowRight, IconShare, IconUntested } from '@/components/icons';
import { scoreTone } from '@/components/ui/score';
import { cn } from '@/lib/cn';
import { formatDuration, ORIGIN_LABEL, SCAN_STATUS_LABEL, timeAgo } from '../format';

export interface ScanRowData {
  id: string; status: string; origin: string; score: number | null; createdAt: string; finishedAt: string | null; startedAt?: string | null;
  siteName?: string | null; hostname?: string; findings: number | null; pagesVisited: number | null; createdByName?: string | null; shared: boolean; error: string | null;
  durationMs?: number | null;
}

const TONE_BG: Record<string, string> = { pass: 'bg-pass', medium: 'bg-medium', high: 'bg-high', critical: 'bg-critical', untested: 'border border-dashed border-untested' };

function StatusCell({ r }: { r: ScanRowData }) {
  if (r.status === 'queued' || r.status === 'running') return <span className="inline-flex items-center gap-1.5 text-accent-ink"><span className="live-dot" aria-hidden="true" />{SCAN_STATUS_LABEL[r.status]}</span>;
  if (r.status === 'completed') {
    return (
      <span className="inline-flex items-baseline gap-2">
        <span className={cn('size-1.5 self-center', TONE_BG[scoreTone(r.score)])} aria-hidden="true" />
        <span className="numeral w-7 text-lg leading-none text-ink">{r.score ?? '—'}</span>
        <span className="sr-only">health score</span>
      </span>
    );
  }
  return <span className="inline-flex items-center gap-1.5 text-medium-ink"><IconUntested size={13} />{SCAN_STATUS_LABEL[r.status] ?? r.status}</span>;
}

export function ScanList({ rows, now, showSite = true }: { rows: ScanRowData[]; now: number; showSite?: boolean }) {
  return (
    <ul className="border-t border-line-strong">
      {rows.map((r) => (
        <li key={r.id} className="border-b border-line">
          <Link href={`/app/scans/${r.id}`} className={cn('app-row group grid items-center gap-x-4 gap-y-1 py-3',
            showSite ? 'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[8.5rem_minmax(0,1fr)_9rem_10rem_1rem]' : 'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[8.5rem_minmax(0,1fr)_10rem_1rem]')}>
            <span className="order-2 text-sm md:order-none"><StatusCell r={r} /></span>
            <span className="order-1 min-w-0 md:order-none">
              {showSite && <span className="block truncate text-sm font-[600] text-ink">{r.siteName ?? r.hostname}</span>}
              <span className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-2xs text-ink-3', !showSite && 'text-xs')}>
                <span className={showSite ? '' : 'text-ink-2'}>{ORIGIN_LABEL[r.origin] ?? r.origin}{r.createdByName ? ` by ${r.createdByName}` : r.origin === 'scheduled' ? '' : ''}</span>
                {r.status === 'completed' && r.pagesVisited !== null && <span>{r.pagesVisited} {r.pagesVisited === 1 ? 'page' : 'pages'}</span>}
                {r.status === 'completed' && r.findings !== null && <span>{r.findings} {r.findings === 1 ? 'finding' : 'findings'}</span>}
                {r.durationMs ? <span>{formatDuration(r.durationMs)}</span> : null}
                {r.shared && <span className="inline-flex items-center gap-1"><IconShare size={11} />shared</span>}
                {(r.status === 'failed' || r.status === 'blocked') && r.error && <span className="max-w-[48ch] truncate text-ink-2">{r.error}</span>}
              </span>
            </span>
            {showSite && <span className="hidden text-2xs text-ink-3 md:block">{r.hostname}</span>}
            <span className="order-3 col-span-2 text-2xs text-ink-3 md:order-none md:col-span-1 md:text-xs">
              <time dateTime={r.finishedAt ?? r.createdAt}>{r.finishedAt ? timeAgo(r.finishedAt, now) : `started ${timeAgo(r.startedAt ?? r.createdAt, now)}`}</time>
            </span>
            <IconArrowRight size={13} className="hidden text-ink-3 transition-transform duration-(--dur-quick) group-hover:translate-x-0.5 md:block" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
