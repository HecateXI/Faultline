/**
 * The report of a completed scan, as a document: masthead, diagnosis (score instrument + plain summary + tallies),
 * what to fix first, confirmed then suspected findings with evidence, how the score is calculated, the pages
 * visited, what could not be tested and why, limitations, scan details, and (free reports only) an honest offer
 * to keep watching the site. Server component; reusable by the dashboard (access.token = null, free = false).
 * Every count and sentence is derived from the stored scan; scanned text is rendered as text.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CATEGORY_ICON, IconArrowRight, IconDesktop, IconMobile, IconUntested } from '@/components/icons';
import { Badge, ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button';
import { ScoreDial, ScoreMeter } from '@/components/ui/score';
import { VIEWPORTS, type Category, type Severity, type Viewport } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';
import { PLANNED_FEATURES, PLANS } from '@/lib/plans';
import { severityCounts, summarize, tallyChecks } from '@/server/report/summary';
import { artifactSrc, type ReportAccess, type ReportData, type ReportFinding } from '@/server/report/types';
import { ReportActions, ReportBehaviour, ScoreNumeral } from './actions';
import { PageLink } from './evidence/records';
import { FindingEntry, findingAnchor, pad2 } from './finding';
import { categoryLabel, DIFFICULTY_LABEL, formatDate, formatDateTime, formatDuration, formatInt, formatMetric, isHomeLabel, pageLabel, safeHref, shortUrl, statusMeaning, truncateMiddle } from './format';

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEV_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };

export interface ReportViewProps {
  data: ReportData;
  access: ReportAccess;
  /** Free anonymous report: show the monitoring offer and the opt-out link. */
  free: boolean;
  print?: boolean;
  pdfHref?: string | null;
}

export function ReportView({ data, access, free, print = false, pdfHref = null }: ReportViewProps) {
  const { scan, findings, pages } = data;
  const host = scan.hostname;
  const summary = summarize(data, { dateLabel: formatDate(scan.finishedAt ?? scan.startedAt) });
  const confirmed = findings.filter((f) => f.confidence === 'confirmed');
  const suspected = findings.filter((f) => f.confidence === 'suspected');

  return (
    <article className="fl-report-doc pb-8" aria-labelledby="report-title">
      {!print && <ReportBehaviour token={access.token} />}
      <Masthead data={data} access={access} print={print} pdfHref={pdfHref} />
      <Diagnosis data={data} token={print ? null : access.token} headline={summary.headline} paragraphs={summary.paragraphs} />
      {findings.length > 0 && <FixFirst findings={findings} host={host} />}
      {confirmed.length > 0 && (
        <FindingsSection id="confirmed" title="Confirmed problems" count={confirmed.length}
          intro="We saw each of these happen during the visit and kept the evidence.">
          {confirmed.map((f) => <FindingEntry key={f.id} finding={f} host={host} pages={pages} artifacts={data.artifacts} access={access} print={print} />)}
        </FindingsSection>
      )}
      {suspected.length > 0 && (
        <FindingsSection id="suspected" title="Suspected problems" count={suspected.length}
          intro="Strong signals that need a human look. Each one says how to check it yourself.">
          {suspected.map((f) => <FindingEntry key={f.id} finding={f} host={host} pages={pages} artifacts={data.artifacts} access={access} print={print} />)}
        </FindingsSection>
      )}
      <ScoreBreakdownSection data={data} />
      <PagesVisited data={data} access={access} />
      <Coverage data={data} />
      {free && !print && <KeepWatching host={host} />}
      <Disclosure free={free} brandMode={data.brand.mode} />
    </article>
  );
}

/* ------------------------------------------------------------------ masthead */

function Masthead({ data, access, print, pdfHref }: { data: ReportData; access: ReportAccess; print: boolean; pdfHref: string | null }) {
  const { scan, org, brand, pages } = data;
  const home = pages.find((p) => p.depth === 0) ?? pages[0];
  const homeTitle = home?.title?.trim();
  const site = safeHref(scan.targetUrl);
  const duration = scan.stats.durationMs ?? (scan.startedAt && scan.finishedAt ? new Date(scan.finishedAt).getTime() - new Date(scan.startedAt).getTime() : null);
  const viewports = (scan.limits.viewports?.length ? scan.limits.viewports : ['desktop', 'mobile']) as Viewport[];
  return (
    <header className="mx-auto max-w-content px-gutter pt-10 md:pt-14">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-3">
        <span>Website report</span>
        {org && brand.mode === 'product' && <><span aria-hidden="true">·</span><span>Shared by {org.name}</span></>}
        {org?.isDemo && <Badge tone="outline">Demo data · fictional test website</Badge>}
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="min-w-0 max-w-full">
          <h1 id="report-title" tabIndex={-1} className="display-m break-words text-ink outline-none">{scan.hostname}</h1>
          {homeTitle && <p className="mt-3 max-w-[60ch] text-md text-ink-2">“{homeTitle.slice(0, 160)}”</p>}
        </div>
        {!print && <ReportActions token={access.token} pdfHref={pdfHref} />}
      </div>
      <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-4 text-sm">
        <Meta term="Scanned">{formatDateTime(scan.finishedAt ?? scan.startedAt ?? scan.queuedAt)}</Meta>
        <Meta term="Pages">{pages.length}</Meta>
        <Meta term="Screens">{viewports.map((v) => (v === 'mobile' ? 'Phone' : 'Desktop')).join(' and ')}</Meta>
        {duration !== null && duration > 0 && <Meta term="Took">{formatDuration(duration)}</Meta>}
        {site && <Meta term="Start page"><PageLink url={site} host="" className="text-sm" /></Meta>}
      </dl>
    </header>
  );
}

function Meta({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="text-ink-3">{term}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ diagnosis */

function Diagnosis({ data, token, headline, paragraphs }: { data: ReportData; token: string | null; headline: string; paragraphs: string[] }) {
  const { scan, findings, checks } = data;
  const sev = severityCounts(findings);
  const tally = tallyChecks(checks);
  const confirmed = findings.filter((f) => f.confidence === 'confirmed').length;
  return (
    <section aria-labelledby="diagnosis-title" className="mx-auto mt-10 max-w-content px-gutter md:mt-14">
      <div className="grid grid-cols-12 gap-x-4 md:gap-x-8 gap-y-8 border-t border-line-strong pt-8 md:pt-10">
        <div className="col-span-12 flex items-center gap-6 sm:col-span-5 sm:flex-col sm:items-start md:col-span-4">
          <ScoreDial
            score={scan.score} size={196} showWord label="Health score"
            numeral={scan.score === null || !token ? undefined : <ScoreNumeral value={scan.score} token={token} />}
            className="fl-dial shrink-0"
          />
          <div className="min-w-0 sm:pl-3">
            <p className="text-sm font-semibold text-ink">Health score</p>
            <p className="mt-1 max-w-[30ch] text-xs text-ink-3">
              {scan.score === null ? 'Not enough could be tested to give a score. Missing data is never counted as a pass or a fail.' : 'Out of 100, from the checks we could run. Untested checks are left out.'}
            </p>
            <a href="#score" className="link mt-2 inline-flex min-h-11 items-center text-xs md:min-h-0">How it is calculated</a>
          </div>
        </div>
        <div className="col-span-12 sm:col-span-7 md:col-span-8">
          <h2 id="diagnosis-title" className="display-s text-ink">{headline}</h2>
          <div className="mt-4 max-w-[64ch] space-y-3 text-md leading-relaxed text-ink-2">
            {paragraphs.map((p, i) => <p key={i} className={i === 2 ? 'text-ink' : undefined}>{p}</p>)}
          </div>
        </div>
        <div className="col-span-12">
          <dl className="grid grid-cols-2 gap-px border-y border-line bg-line sm:grid-cols-4 lg:grid-cols-8">
            {SEVERITIES.map((s) => (
              <Tally key={s} term={<><SeverityGlyph severity={s} className={sev[s] ? SEV_TEXT[s] : 'text-ink-3'} />{SEV_LABEL[s]}</>} value={sev[s]} tone={sev[s] ? 'ink' : 'mute'} />
            ))}
            <Tally term={<><span className="size-1.5 bg-ink" aria-hidden="true" />Confirmed</>} value={confirmed} tone={confirmed ? 'ink' : 'mute'} />
            <Tally term={<><span className="size-1.5 border border-current" aria-hidden="true" />Suspected</>} value={findings.length - confirmed} tone={findings.length - confirmed ? 'ink' : 'mute'} />
            <Tally term={<>Checks passed</>} value={tally.passed} tone="ink" sub={tally.tested ? `of ${tally.tested} run` : undefined} />
            <Tally term={<><IconUntested size={13} />Not tested</>} value={tally.untested} tone={tally.untested ? 'ink' : 'mute'} sub="left out of the score" />
          </dl>
        </div>
      </div>
    </section>
  );
}

function Tally({ term, value, tone, sub }: { term: ReactNode; value: number; tone: 'ink' | 'mute'; sub?: string }) {
  return (
    <div className="flex flex-col gap-1.5 bg-bg px-3 py-3.5">
      <dt className="order-2 flex items-center gap-1.5 text-xs text-ink-2">{term}</dt>
      <dd className={cn('numeral order-1 text-2xl leading-none', tone === 'ink' ? 'text-ink' : 'text-ink-3')}>{formatInt(value)}</dd>
      {sub && <dd className="order-3 -mt-1 text-2xs text-ink-3">{sub}</dd>}
    </div>
  );
}

/* ------------------------------------------------------------------ what to fix first */

function FixFirst({ findings, host }: { findings: ReportFinding[]; host: string }) {
  return (
    <section id="fix-first" aria-labelledby="fix-first-title" className="mx-auto mt-16 max-w-content scroll-mt-6 px-gutter md:mt-24">
      <div className="grid grid-cols-12 gap-x-4 md:gap-x-8 gap-y-5">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="fix-first-title" className="display-s text-ink">What to fix first</h2>
          <p className="mt-3 max-w-[40ch] text-sm text-ink-2">
            Most severe first, then confirmed before suspected, then what matters most to customers and how many places are affected. Easier fixes win ties.
          </p>
        </div>
        <ol className="col-span-12 border-t border-line-strong lg:col-span-8">
          {findings.map((f) => {
            const Icon = CATEGORY_ICON[f.category as Category];
            return (
              <li key={f.id} className="border-b border-line">
                <a href={`#${findingAnchor(f)}`} className="group grid grid-cols-[2.25rem_1fr_auto] items-start gap-x-3 py-3.5 transition-colors duration-(--dur-quick) hover:bg-surface-2 sm:grid-cols-[2.75rem_5.5rem_1fr_auto] sm:items-center sm:gap-x-4 sm:px-2">
                  <span className="numeral pt-0.5 text-lg leading-none text-ink-3 sm:pt-0">{pad2(f.position)}</span>
                  <span className="hidden sm:block"><SeverityBadge severity={f.severity} quiet /></span>
                  <span className="min-w-0">
                    <span className="mb-1 flex items-center gap-2 sm:hidden"><SeverityBadge severity={f.severity} quiet /></span>
                    <span className="block text-base font-[560] leading-snug text-ink group-hover:underline group-hover:decoration-1 group-hover:underline-offset-3">{f.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-3">
                      {Icon && <Icon size={13} />}<span>{categoryLabel(f.category)}</span>
                      <span aria-hidden="true">·</span><PlaceLabel url={f.pageUrl} host={host} />
                      <span aria-hidden="true">·</span><span>{DIFFICULTY_LABEL[f.difficulty]}</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="hidden md:block"><ConfidenceBadge confidence={f.confidence} /></span>
                    <IconArrowRight size={16} className="text-ink-3 transition-transform duration-(--dur-quick) group-hover:translate-x-0.5 group-hover:text-ink" />
                  </span>
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function PlaceLabel({ url, host }: { url: string | null; host: string }) {
  const label = pageLabel(url, host) || host;
  return <span className={isHomeLabel(label) ? undefined : 'mono'}>{truncateMiddle(label, 48)}</span>;
}

function FindingsSection({ id, title, count, intro, children }: { id: string; title: string; count: number; intro: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mx-auto mt-16 max-w-content scroll-mt-6 px-gutter md:mt-24">
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id={`${id}-title`} className="display-s text-ink">{title} <span className="numeral text-ink-3">{count}</span></h2>
        <p className="max-w-[48ch] text-sm text-ink-2">{intro}</p>
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ score breakdown */

function ScoreBreakdownSection({ data }: { data: ReportData }) {
  const b = data.scan.breakdown;
  if (!b) return null;
  const scored = b.categories.filter((c) => c.score !== null);
  const totalW = scored.reduce((s, c) => s + c.weight, 0);
  const avg = totalW ? Math.round(scored.reduce((s, c) => s + (c.score ?? 0) * c.weight, 0) / totalW) : null;
  const hasConfirmed = (sev: Severity) => data.findings.some((f) => f.confidence === 'confirmed' && f.severity === sev);
  const capped = b.score !== null && avg !== null && avg > b.score;
  const capReason = !capped ? null
    : b.score === 59 && hasConfirmed('critical') ? 'a confirmed critical problem caps the score at 59'
    : b.score === 79 && hasConfirmed('high') ? 'a confirmed high-severity problem caps the score at 79'
    : 'a cap in the method below applies';
  const order = [...b.categories].sort((x, y) => y.weight - x.weight);
  return (
    <section id="score" aria-labelledby="score-title" className="mx-auto mt-16 max-w-content scroll-mt-6 px-gutter md:mt-24">
      <div className="grid grid-cols-12 gap-x-4 md:gap-x-8 gap-y-6 border-t border-line-strong pt-8">
        <div className="col-span-12 lg:col-span-4">
          <h2 id="score-title" className="display-s text-ink">How the score is calculated</h2>
          <p className="mt-3 text-sm text-ink-2">
            Each area starts at 100 and loses points for what failed. The overall score is the weighted average of the areas we could test
            {avg !== null && <>: <span className="mono text-ink">{avg}</span></>}
            {capped && <>, then <span className="text-ink">{capReason}</span></>}.
            {b.score !== null && <> Result: <span className="numeral text-ink">{b.score}</span>.</>}
          </p>
          <p className="mt-3 text-sm text-ink-2">{b.testedChecks} checks counted; {b.untestedChecks} could not be tested and change nothing.</p>
          <details className="group mt-4">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-[560] text-accent-ink md:min-h-8 [&::-webkit-details-marker]:hidden">
              <span className="transition-transform duration-(--dur-quick) group-open:rotate-90" aria-hidden="true">›</span>The full method
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">{b.method}</p>
          </details>
        </div>
        <ol className="col-span-12 lg:col-span-8">
          {order.map((c) => {
            const Icon = CATEGORY_ICON[c.category];
            const n = c.counts;
            const counts = [n.passed && `${n.passed} passed`, n.failed && `${n.failed} failed`, n.suspected && `${n.suspected} suspected`, n.untested && `${n.untested} not tested`, n.not_applicable && `${n.not_applicable} did not apply`].filter(Boolean).join(' · ');
            return (
              <li key={c.category} className="fl-avoid-break border-b border-line py-3.5 first:pt-0">
                <ScoreMeter label={<>{c.label}<span className="ml-2 text-xs text-ink-3">weight {c.weight}</span></>} score={c.score} icon={Icon ? <Icon size={16} /> : undefined} />
                <p className="mt-1.5 text-xs text-ink-3">{counts || 'No checks in this area'}</p>
                {c.deductions.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {c.deductions.map((d) => (
                      <li key={d.checkKey} className="grid grid-cols-[3rem_1fr] text-xs">
                        <span className={cn('mono', d.status === 'suspected' ? 'text-medium-ink' : 'text-critical-ink')}>−{d.points}</span>
                        <span className="text-ink-2">{d.title}<span className="text-ink-3"> · {d.status === 'suspected' ? 'suspected (half points)' : 'failed'}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ pages visited */

function PagesVisited({ data, access }: { data: ReportData; access: ReportAccess }) {
  const { pages, scan } = data;
  if (!pages.length) return null;
  const host = scan.hostname;
  const sorted = [...pages].sort((a, b) => (a.depth - b.depth) || shortUrl(a.url, host).localeCompare(shortUrl(b.url, host)));
  return (
    <section id="pages" aria-labelledby="pages-title" className="mx-auto mt-16 max-w-content scroll-mt-6 px-gutter md:mt-24">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="pages-title" className="display-s text-ink">Pages we visited <span className="numeral text-ink-3">{pages.length}</span></h2>
        <p className="max-w-[52ch] text-sm text-ink-2">Each page was opened on {(scan.limits.viewports?.length ?? 2) > 1 ? 'a desktop screen and a phone-sized screen' : 'one screen size'}. Times are from one lab visit.</p>
      </div>
      <ol className="mt-5 border-t border-line-strong">
        {sorted.map((p) => {
          const bad = p.error !== null || p.statusCode === null || p.statusCode >= 400;
          const lcp = p.timings.mobile?.lcpMs ?? p.timings.desktop?.lcpMs ?? null;
          return (
            <li key={p.id} className="grid grid-cols-1 gap-x-6 gap-y-1.5 border-b border-line py-3 md:grid-cols-[minmax(0,1fr)_7.5rem_9rem_8rem] md:items-center">
              <div className="min-w-0" style={{ paddingLeft: `${Math.min(p.depth, 3) * 1.125}rem` }}>
                <p className="flex min-w-0 items-center gap-2">
                  <span className={cn('size-2 shrink-0', bad ? 'bg-critical' : 'bg-ink')} aria-hidden="true" />
                  <PageLink url={p.url} host={host} className="text-sm" max={72} />
                </p>
                {p.title && <p className="mt-0.5 truncate pl-4 text-xs text-ink-3">{p.title}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 pl-4 md:contents">
              <p className="text-xs md:pl-0">
                <span className={cn('mono font-[560]', bad ? 'text-critical-ink' : 'text-ink')}>{p.statusCode ?? '—'}</span>{' '}
                <span className={bad ? 'text-critical-ink' : 'text-ink-3'}>{p.error ? 'Could not open' : statusMeaning(p.statusCode)}</span>
              </p>
              <p className="flex items-center gap-3 text-xs md:pl-0">
                {(['desktop', 'mobile'] as Viewport[]).map((vp) => {
                  const a = p.screenshots[vp];
                  const Icon = vp === 'mobile' ? IconMobile : IconDesktop;
                  return a
                    ? <a key={vp} href={artifactSrc(access, a.id)} target="_blank" rel="noopener noreferrer" className="fl-no-print inline-flex min-h-11 items-center gap-1 text-accent-ink hover:underline md:min-h-0"><Icon size={14} />{vp === 'mobile' ? 'Phone' : 'Desktop'}<span className="sr-only"> screenshot of {shortUrl(p.url, host)} (opens the image)</span></a>
                    : <span key={vp} className="inline-flex items-center gap-1 text-ink-3"><Icon size={14} />—</span>;
                })}
              </p>
              <p className="text-xs text-ink-3 md:pl-0">{lcp !== null ? <>Main content in <span className="tabular text-ink-2">{formatMetric(lcp, 'ms')}</span></> : null}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ not tested, limitations, details */

function Coverage({ data }: { data: ReportData }) {
  const { scan, checks, pages } = data;
  const tally = tallyChecks(checks);
  const untested = checks.filter((c) => c.status === 'untested');
  const na = checks.filter((c) => c.status === 'not_applicable');
  const limits = scan.limits;
  const viewports = (limits.viewports?.length ? limits.viewports : ['desktop', 'mobile']) as Viewport[];
  return (
    <section aria-label="Coverage" className="mx-auto mt-16 max-w-content px-gutter md:mt-24">
      <div className="grid grid-cols-12 gap-x-4 md:gap-x-8 gap-y-14 border-t border-line-strong pt-8">
        <div id="not-tested" className="col-span-12 scroll-mt-6 lg:col-span-6">
          <h2 className="display-s text-ink">Not tested <span className="numeral text-ink-3">{untested.length}</span></h2>
          <p className="mt-3 text-sm text-ink-2">Checks we could not run on this visit. They are not a pass and not a fail, and they do not change the score.</p>
          {untested.length ? (
            <ul className="mt-4 border-t border-line">
              {untested.map((c) => {
                const Icon = CATEGORY_ICON[c.category as Category];
                return (
                  <li key={c.key} className="grid grid-cols-[1.5rem_1fr] gap-x-2 border-b border-dashed border-line-strong py-3">
                    <IconUntested size={16} className="mt-0.5 text-untested" />
                    <div>
                      <p className="text-sm font-[560] text-ink">{c.title}</p>
                      <p className="mt-0.5 text-sm text-ink-2">{c.summary}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-3">{Icon && <Icon size={12} />}{categoryLabel(c.category)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="mt-4 border-t border-line pt-3 text-sm text-ink-2">Every check could run on this site.</p>}
          {na.length > 0 && (
            <details className="group mt-4">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-ink-2 hover:text-ink md:min-h-8 [&::-webkit-details-marker]:hidden">
                <span className="transition-transform duration-(--dur-quick) group-open:rotate-90" aria-hidden="true">›</span>{na.length} checks did not apply to this site
              </summary>
              <ul className="mt-2 space-y-2">
                {na.map((c) => <li key={c.key} className="text-xs text-ink-2"><span className="text-ink">{c.title}.</span> {c.summary}</li>)}
              </ul>
            </details>
          )}
        </div>

        <div id="limitations" className="col-span-12 scroll-mt-6 lg:col-span-5 lg:col-start-8">
          <h2 className="display-s text-ink">What this report cannot tell you</h2>
          <ul className="mt-4 space-y-3 text-sm text-ink-2">
            <Limit>One visit at one moment ({formatDateTime(scan.finishedAt ?? scan.startedAt)}). Problems that come and go can be missed; a fixed problem stays here until the next scan.</Limit>
            <Limit>We only looked. No form was submitted, nobody logged in, nothing was booked or bought, so we cannot say whether messages sent through your forms arrive.</Limit>
            <Limit>At most {limits.maxPages ?? pages.length} pages{typeof limits.maxDepth === 'number' ? `, up to ${limits.maxDepth} ${limits.maxDepth === 1 ? 'click' : 'clicks'} from the start page` : ''}{limits.maxDurationMs ? `, within ${Math.round(limits.maxDurationMs / 1000)} seconds` : ''}. Pages beyond that were not visited.</Limit>
            <Limit>Speed comes from a single lab visit from our server. Your customers, on other networks and devices, will see different times.</Limit>
            <Limit>Automated accessibility checks cover only part of the accessibility criteria. This is not a compliance statement.</Limit>
            <Limit>Suspected problems come from heuristics: strong signals that need a person to confirm them.</Limit>
            <Limit>We follow robots.txt, so pages it asks robots to avoid were not opened. Full-page screenshots stop at 6,000 pixels of page height.</Limit>
          </ul>
        </div>

        <div id="details" className="col-span-12 scroll-mt-6">
          <h2 className="text-sm font-semibold text-ink">Scan details</h2>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 border-t border-line lg:grid-cols-4 lg:gap-x-8">
            <Detail term="Website" value={<span className="mono break-all">{scan.hostname}</span>} />
            <Detail term="Started" value={formatDateTime(scan.startedAt)} />
            <Detail term="Finished" value={formatDateTime(scan.finishedAt)} />
            <Detail term="Duration" value={formatDuration(scan.stats.durationMs) || '—'} />
            <Detail term="Pages visited" value={String(scan.stats.pagesVisited ?? pages.length)} />
            <Detail term="Links and pictures checked" value={scan.stats.linksChecked !== undefined ? formatInt(scan.stats.linksChecked) : '—'} />
            <Detail term="Checks" value={`${tally.tested} run, ${tally.untested} not tested, ${tally.notApplicable} did not apply`} />
            <Detail term="Screens" value={viewports.map((v) => `${v === 'mobile' ? 'Phone' : 'Desktop'} ${VIEWPORTS[v].width} × ${VIEWPORTS[v].height}`).join(', ')} />
            <Detail term="Type of visit" value={scan.kind === 'public' ? 'Public, read-only' : 'Authorised'} />
            <Detail term="Engine" value={<span className="mono">{scan.engineVersion ?? '—'}</span>} />
            <Detail term="Reference" value={<span className="mono">{scan.id.slice(0, 8)}</span>} />
            {scan.shareExpiresAt && <Detail term="This link works until" value={formatDate(scan.shareExpiresAt)} />}
          </dl>
        </div>
      </div>
    </section>
  );
}

function Limit({ children }: { children: ReactNode }) {
  return <li className="grid grid-cols-[1rem_1fr] gap-x-2"><span className="mt-[0.6rem] h-px w-2.5 bg-line-strong" aria-hidden="true" /><span>{children}</span></li>;
}
function Detail({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div className="border-b border-line py-2.5">
      <dt className="text-xs text-ink-3">{term}</dt>
      <dd className="mt-0.5 text-sm text-ink">{value}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ free reports: keep watching */

function KeepWatching({ host }: { host: string }) {
  const { free, starter, professional } = PLANS;
  const alertsPlanned = PLANNED_FEATURES.some((f) => /alert/i.test(f));
  return (
    <section aria-labelledby="watch-title" data-theme="dark" className="fl-no-print mt-20 border-y border-line bg-bg md:mt-28">
      <div className="mx-auto grid max-w-content grid-cols-12 gap-x-4 md:gap-x-8 gap-y-8 px-gutter py-14 md:py-20">
        <div className="col-span-12 lg:col-span-7">
          <h2 id="watch-title" className="display-m text-ink">This was one visit.</h2>
          <p className="lede mt-5 max-w-[46ch]">
            Websites change: a plugin update, a moved page, a new cookie banner. On a paid plan, {BRAND.name} visits <span className={cn('mono text-ink', host.length > 26 ? 'break-all' : 'whitespace-nowrap')}>{host}</span> again on a schedule and keeps a history of the reports, so you can see when something broke.
          </p>
        </div>
        <div className="col-span-12 flex flex-col justify-end lg:col-span-5 lg:col-start-8 xl:col-span-4 xl:col-start-9">
          <dl className="border-t border-line-strong text-sm">
            <PlanLine name={free.name} text={`${free.scansPerMonth} scans a month of one site, started by hand`} price="€0" />
            <PlanLine name={starter.name} text={`every week, up to ${starter.scan.maxPages} pages`} price={`€${starter.priceEur}`} />
            <PlanLine name={professional.name} text={`every day, up to ${professional.maxSites} sites`} price={`€${professional.priceEur}`} />
          </dl>
          <p className="mt-2 text-xs text-ink-3">Prices per month, excluding VAT.{alertsPlanned && ' Email alerts are planned, not available yet.'}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/pricing" variant="accent" size="lg" iconRight={<IconArrowRight size={16} />}>See plans</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function PlanLine({ name, text, price }: { name: string; text: string; price: string }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_auto] items-baseline gap-x-3 border-b border-line py-2.5">
      <dt className="text-ink">{name}</dt>
      <dd className="text-ink-2">{text}</dd>
      <dd className="mono text-ink">{price}</dd>
    </div>
  );
}

function Disclosure({ free, brandMode }: { free: boolean; brandMode: 'product' | 'white-label' }) {
  return (
    <section aria-label="About this scan" className="mx-auto mt-14 max-w-content px-gutter">
      <p className="border-t border-line pt-5 text-xs leading-relaxed text-ink-3"><span className="block max-w-[80ch]">
        This report comes from an automated, read-only visit to public pages, the way a customer would browse them. The scanner follows robots.txt, identifies itself in every request, and never submits forms, logs in or buys anything.
        {brandMode === 'product' && free && <> Anyone with this link can open it until it expires. If this is your website and you do not want it scanned, <Link href="/bot#opt-out" className="link">you can opt out</Link>.</>}
      </span></p>
    </section>
  );
}
