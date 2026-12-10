/**
 * Sites list. Desktop: a dense table (the whole row opens the site); phones: a list of compact rows with the
 * same facts in reading order. Agencies see sites grouped by client. Server component.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconLock, IconSeverity } from '@/components/icons';
import { scoreTone, scoreWord, Sparkline } from '@/components/ui/score';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { SiteListItem } from '@/server/queries/sites';
import { SCAN_STATUS_LABEL, SCHEDULE_LABEL, timeAgo } from '../format';

const SEVS: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const TONE_BG: Record<string, string> = { pass: 'bg-pass', medium: 'bg-medium', high: 'bg-high', critical: 'bg-critical', untested: 'border border-dashed border-untested' };

export function groupByClient(sites: SiteListItem[]): Array<{ client: string | null; sites: SiteListItem[] }> {
  const map = new Map<string, SiteListItem[]>();
  for (const s of sites) { const k = s.clientName ?? ''; map.set(k, [...(map.get(k) ?? []), s]); }
  return [...map.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b))).map(([k, v]) => ({ client: k || null, sites: v }));
}

function OpenCounts({ open, empty }: { open: Record<Severity, number>; empty: ReactNode }) {
  const any = SEVS.some((s) => open[s] > 0);
  if (!any) return <span className="text-ink-3">{empty}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
      {SEVS.filter((s) => open[s] > 0).map((s) => (
        <span key={s} className="inline-flex items-center gap-1"><IconSeverity severity={s} size={12} className={SEV_TEXT[s]} /><span className="tabular text-ink">{open[s]}</span><span className="sr-only"> {s}</span></span>
      ))}
    </span>
  );
}

function Health({ score }: { score: number | null }) {
  const tone = scoreTone(score);
  return (
    <span className="inline-flex items-baseline gap-2">
      <span className={cn('size-1.5 shrink-0 self-center', TONE_BG[tone])} aria-hidden="true" />
      <span className="numeral w-8 text-lg leading-none text-ink">{score ?? '—'}</span>
      <span className="text-2xs text-ink-3">{scoreWord(score)}</span>
    </span>
  );
}

function LastScan({ s, now }: { s: SiteListItem; now: number }) {
  if (s.runningScanId) return <span className="inline-flex items-center gap-1.5 text-accent-ink"><span className="live-dot" aria-hidden="true" />Scanning now</span>;
  if (!s.lastScan) return <span className="text-ink-3">Not scanned yet</span>;
  const bad = s.lastScan.status !== 'completed';
  return (
    <span>
      <span className={bad ? 'text-medium-ink' : 'text-ink'}>{timeAgo(s.lastScan.at, now)}</span>
      {bad && <span className="block text-2xs text-ink-3">{SCAN_STATUS_LABEL[s.lastScan.status] ?? s.lastScan.status}</span>}
    </span>
  );
}

function Schedule({ s, now }: { s: SiteListItem; now: number }) {
  return (
    <span>
      <span className={s.schedule === 'manual' ? 'text-ink-3' : 'text-ink'}>{SCHEDULE_LABEL[s.schedule]}</span>
      {s.schedule !== 'manual' && s.nextScanAt && <span className="block text-2xs text-ink-3">next {timeAgo(s.nextScanAt, now)}</span>}
    </span>
  );
}

export function SitesTable({ sites, now, agency, archived = false }: { sites: SiteListItem[]; now: number; agency: boolean; archived?: boolean }) {
  const groups = agency ? groupByClient(sites) : [{ client: null, sites }];
  return (
    <>
      {/* desktop */}
      <div className="relative hidden overflow-x-auto md:block">
        <table className="tbl app-table">
          <caption className="sr-only">{archived ? 'Archived sites' : 'Monitored sites'}</caption>
          <thead>
            <tr>
              <th scope="col">Site</th>
              <th scope="col">Health</th>
              <th scope="col" className="hidden lg:table-cell">Trend</th>
              <th scope="col">Open issues</th>
              <th scope="col">Last scan</th>
              <th scope="col" className="hidden xl:table-cell">Schedule</th>
              <th scope="col" className="hidden lg:table-cell">Ownership</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.client ?? '-'}>
              {agency && (
                <tr className="app-group-row">
                  <th scope="rowgroup" colSpan={7}>{g.client ?? 'No client'} <span className="font-normal text-ink-3">· {g.sites.length}</span></th>
                </tr>
              )}
              {g.sites.map((s) => (
                <tr key={s.id} className="relative">
                  <td className="max-w-[22rem]">
                    <Link href={`/app/sites/${s.id}`} className="app-stretch block min-w-0 outline-none">
                      <span className="block truncate font-[600] text-ink">{s.name}</span>
                      <span className="diag block truncate text-ink-3">{s.hostname}</span>
                    </Link>
                  </td>
                  <td><Health score={s.lastScore} /></td>
                  <td className="hidden lg:table-cell">{s.trend.length > 0 ? <Sparkline values={s.trend} width={88} height={24} /> : <span className="text-2xs text-ink-3">no data</span>}</td>
                  <td><OpenCounts open={s.open} empty={s.lastScan ? 'None' : '—'} /></td>
                  <td><LastScan s={s} now={now} /></td>
                  <td className="hidden xl:table-cell"><Schedule s={s} now={now} /></td>
                  <td className="hidden lg:table-cell">
                    {s.verifiedAt
                      ? <span className="inline-flex items-center gap-1.5 text-ink"><IconLock size={13} className="text-pass" />Verified</span>
                      : <span className="text-ink-3">Not verified</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      {/* phones */}
      <div className="md:hidden">
        {groups.map((g) => (
          <section key={g.client ?? '-'} aria-label={agency ? (g.client ?? 'No client') : undefined}>
            {agency && <h3 className="mt-5 mb-1 text-xs font-[600] text-ink-2">{g.client ?? 'No client'} <span className="font-normal text-ink-3">· {g.sites.length}</span></h3>}
            <ul className="divide-y divide-line border-y border-line">
              {g.sites.map((s) => (
                <li key={s.id}>
                  <Link href={`/app/sites/${s.id}`} className="app-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-[600] text-ink">{s.name}</span>
                      <span className="diag block truncate text-ink-3">{s.hostname}</span>
                    </span>
                    <Health score={s.lastScore} />
                    <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-2">
                      <OpenCounts open={s.open} empty={s.lastScan ? 'No open issues' : ''} />
                      <LastScan s={s} now={now} />
                      {s.verifiedAt && <span className="inline-flex items-center gap-1"><IconLock size={11} className="text-pass" />Verified</span>}
                    </span>
                    {s.trend.length > 1 ? <Sparkline values={s.trend} width={64} height={20} /> : <span />}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
