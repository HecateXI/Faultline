/**
 * Overview parts (server components): the action centre ("fix first" across sites, with the reason for the order),
 * recent changes (new / resolved / came back), usage against the plan, and the summary line above the health
 * strata. Everything is derived from stored issues and scans; nothing is estimated.
 */
import Link from 'next/link';
import { CATEGORY_ICON, IconArrowRight, IconCheck, IconFracture, IconHistory, IconSeverity } from '@/components/icons';
import { ConfidenceBadge } from '@/components/ui/badge';
import { scoreTone } from '@/components/ui/score';
import type { Category, Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { ChangeItem, FixFirstItem, SiteHealth, Usage } from '@/server/queries/overview';
import { categoryLabel, pathOf, plural, timeAgo } from '../format';

const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const SEV_WORD: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const SEVS: Severity[] = ['critical', 'high', 'medium', 'low'];

/** Why an issue sits where it does in the "fix first" order (same order as the query's ORDER BY). */
export function whyFirst(i: Pick<FixFirstItem, 'severity' | 'confidence' | 'recurrences' | 'seen' | 'affectedCount'>): string {
  const parts = [`${SEV_WORD[i.severity]}${i.confidence === 'confirmed' ? ' and confirmed' : ', suspected'}`];
  if (i.recurrences > 0) parts.push(`came back ${i.recurrences === 1 ? 'once' : `${i.recurrences} times`}`);
  if (i.seen > 1) parts.push(`seen in ${i.seen} scans`);
  if (i.affectedCount > 1) parts.push(`${i.affectedCount} places`);
  return parts.join(' · ');
}

export function FixFirstList({ items, now }: { items: FixFirstItem[]; now: number }) {
  return (
    <ol className="border-t border-line-strong">
      {items.map((it, idx) => {
        const Icon = CATEGORY_ICON[it.category as Category];
        return (
          <li key={it.id} className="border-b border-line">
            <Link href={`/app/issues/${it.id}`} className="app-row group grid grid-cols-[2rem_minmax(0,1fr)_auto] gap-x-3 py-3.5 md:grid-cols-[2.5rem_minmax(0,1fr)_auto] md:gap-x-4">
              <span className="numeral pt-0.5 text-lg leading-none text-ink-3" aria-hidden="true">{String(idx + 1).padStart(2, '0')}</span>
              <span className="min-w-0">
                <span className="flex items-start gap-2">
                  <IconSeverity severity={it.severity} size={14} className={cn('mt-[3px] shrink-0', SEV_TEXT[it.severity])} />
                  <span className="text-sm font-[600] leading-5 text-ink group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">
                    <span className="sr-only">{SEV_WORD[it.severity]}: </span>{it.title}
                  </span>
                </span>
                {it.impact && <span className="mt-1 line-clamp-2 pl-[22px] text-sm leading-5 text-ink-2">{it.impact}</span>}
                <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 pl-[22px] text-2xs text-ink-3">
                  <span className="font-[560] text-ink-2">{it.siteName}</span>
                  {it.pageUrl && (pathOf(it.pageUrl) === '/' ? <span>home page</span> : <span className="mono max-w-[22ch] truncate">{pathOf(it.pageUrl)}</span>)}
                  <span className="inline-flex items-center gap-1">{Icon && <Icon size={12} />}{categoryLabel(it.category)}</span>
                  <span>last seen {timeAgo(it.lastSeenAt, now)}</span>
                </span>
              </span>
              <span className="flex flex-col items-end gap-1.5">
                <span className="hidden sm:block"><ConfidenceBadge confidence={it.confidence} /></span>
                <IconArrowRight size={14} className="text-ink-3 transition-transform duration-(--dur-quick) group-hover:translate-x-0.5" />
              </span>
              <span className="col-start-2 col-end-4 mt-1 pl-[22px] text-2xs text-ink-3"><span className="sr-only">Why it is here: </span>{whyFirst(it)}</span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

const CHANGE: Record<ChangeItem['kind'], { word: string; tone: string }> = {
  new: { word: 'New', tone: 'text-critical-ink' },
  returned: { word: 'Came back', tone: 'text-high-ink' },
  resolved: { word: 'Resolved', tone: 'text-pass-ink' },
  baseline: { word: 'First scan', tone: 'text-ink-2' },
};

export function ChangesList({ items, now }: { items: ChangeItem[]; now: number }) {
  if (!items.length) return <p className="border-t border-line pt-3 text-sm text-ink-3">No changes in the last 30 days. Changes appear here when a scan finds something new, or no longer finds it.</p>;
  return (
    <ol className="border-t border-line">
      {items.map((c, i) => {
        const meta = CHANGE[c.kind];
        const href = c.kind === 'baseline' ? `/app/sites/${c.siteId}` : `/app/issues/${c.issueId}`;
        return (
          <li key={`${c.kind}-${c.kind === 'baseline' ? c.siteId : c.issueId}-${i}`} className="border-b border-line">
            <Link href={href} className="app-row group grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2.5 py-2.5">
              <span className="pt-0.5" aria-hidden="true">
                {c.kind === 'resolved' ? <IconCheck size={14} className="text-pass" />
                  : c.kind === 'baseline' ? <IconHistory size={14} className="text-ink-3" />
                  : c.kind === 'returned' ? <IconFracture size={14} className="text-high" />
                  : <IconSeverity severity={c.severity} size={14} className={SEV_TEXT[c.severity]} />}
              </span>
              <span className="min-w-0">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={cn('text-2xs font-[600]', meta.tone)}>{meta.word}</span>
                  <time dateTime={c.at} className="shrink-0 text-2xs text-ink-3">{timeAgo(c.at, now)}</time>
                </span>
                <span className="mt-0.5 block truncate text-sm text-ink group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">
                  {c.kind === 'baseline' ? `${plural(c.count, 'problem')} recorded as the starting point` : c.title}
                </span>
                <span className="block truncate text-2xs text-ink-3">{c.siteName}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** A measured allowance: hairline track, ink fill, turning amber near the limit and red at it. */
export function UsageMeter({ label, used, limit, hint }: { label: string; used: number; limit: number; hint?: string }) {
  const f = limit > 0 ? Math.min(1, used / limit) : 1;
  // An allowance is not a finding: no severity colours. Near the limit the fill brightens to ink and a word says so.
  const full = used >= limit;
  return (
    <div className="py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tabular text-ink">
          {full && <span className="mr-2 text-2xs font-[560] text-ink-2">Limit reached</span>}
          <span className="font-[600]">{used}</span><span className="text-ink-3"> of {limit}</span>
        </span>
      </div>
      <div className="relative mt-2 h-[3px] bg-surface-3" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-valuetext={`${used} of ${limit}`}>
        <div className={cn('app-meter-fill absolute inset-y-0 left-0', f >= 0.8 ? 'bg-ink' : 'bg-ink-2')} style={{ width: `${f * 100}%` }} />
      </div>
      {hint && <p className="mt-1.5 text-2xs text-ink-3">{hint}</p>}
    </div>
  );
}

export function UsageBlock({ usage, canManagePlan }: { usage: Usage; canManagePlan: boolean }) {
  const nextMonth = new Date();
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1, 1);
  const reset = nextMonth.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <div>
      <UsageMeter label="Scans this month" used={usage.scansThisMonth} limit={usage.scansPerMonth} hint={`Resets on ${reset}. Failed and canceled scans do not count.`} />
      <UsageMeter label="Monitored sites" used={usage.activeSites} limit={usage.maxSites} hint={usage.archivedSites ? `${plural(usage.archivedSites, 'archived site')} not counted.` : undefined} />
      <p className="mt-1 text-2xs text-ink-3">
        {usage.planName} plan.{' '}
        <Link href="/app/settings/plan" className="link inline-flex min-h-11 items-center lg:min-h-0">{canManagePlan ? 'Plan and limits' : 'See the limits'}</Link>
      </p>
    </div>
  );
}

/** One line under the page title: how many sites are in which band, and what is open. */
export function HealthSummary({ sites, open }: { sites: SiteHealth[]; open: Record<Severity, number> }) {
  const bands = { pass: 0, medium: 0, high: 0, critical: 0, untested: 0 };
  for (const s of sites) bands[scoreTone(s.lastScore)]++;
  const openTotal = SEVS.reduce((n, s) => n + open[s], 0);
  return (
    <dl className="app-stats grid grid-cols-2 overflow-hidden border-y border-line-strong sm:grid-cols-3 lg:grid-cols-5">
      <Stat term="Healthy" value={bands.pass} of={sites.length} tone="bg-pass" />
      <Stat term="Needs attention" value={bands.medium} of={sites.length} tone="bg-medium" />
      <Stat term="At risk" value={bands.high} of={sites.length} tone="bg-high" />
      <Stat term="Failing customers" value={bands.critical} of={sites.length} tone="bg-critical" />
      <div className="col-span-2 px-3 py-3 sm:col-span-2 sm:px-4 lg:col-span-1">
        <dt className="text-2xs font-[560] text-ink-3">Open issues</dt>
        <dd className="mt-1 flex items-baseline gap-3">
          <span className="numeral text-2xl leading-none text-ink">{openTotal}</span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs text-ink-2">
            {SEVS.filter((s) => open[s] > 0).map((s) => (
              <span key={s} className="inline-flex items-center gap-0.5"><IconSeverity severity={s} size={11} className={SEV_TEXT[s]} /><span className="tabular">{open[s]}</span><span className="sr-only"> {s}</span></span>
            ))}
          </span>
        </dd>
      </div>
    </dl>
  );
}

function Stat({ term, value, of, tone }: { term: string; value: number; of: number; tone: string }) {
  return (
    <div className="px-3 py-3 sm:px-4">
      <dt className="flex items-center gap-1.5 text-2xs font-[560] text-ink-3"><span className={cn('size-1.5', tone)} aria-hidden="true" />{term}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5"><span className="numeral text-2xl leading-none text-ink">{value}</span><span className="text-2xs text-ink-3">of {of} {of === 1 ? 'site' : 'sites'}</span></dd>
    </div>
  );
}
