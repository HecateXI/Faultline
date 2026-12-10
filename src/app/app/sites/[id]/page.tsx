import Link from 'next/link';
import type { Metadata } from 'next';
import { requestTime } from '@/components/app/format';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { IssueList } from '@/components/app/issues/issue-list';
import { LiveScanRow } from '@/components/app/scans/live';
import { ScanList } from '@/components/app/scans/scan-list';
import { PageTitle, SectionTitle } from '@/components/app/section';
import { ScoreHistoryChart } from '@/components/app/sites/history-chart';
import { ScoreExplanation } from '@/components/app/sites/score-explanation';
import { SiteMap } from '@/components/app/sites/site-map';
import { ArchiveForm, RunScanForm, ScheduleForm, SharePanel, SiteDetailsForm, VerifyPanel } from '@/components/app/sites/site-forms';
import { SubNav } from '@/components/app/subnav';
import { SCHEDULE_LABEL, timeAgo } from '@/components/app/format';
import { IconCheck, IconExternal, IconLock, IconPage } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/panel';
import { ScoreDial, scoreWord } from '@/components/ui/score';
import { PLANS } from '@/lib/plans';
import { hasRole, requireOrg } from '@/server/auth';
import { getSiteDetail, getSiteName } from '@/server/queries/sites';
import { VERIFICATION_FILE_PATH, VERIFICATION_META_NAME, verificationTxtRecord } from '@/server/sites/service';
import {
  archiveSiteAction, retestIssueAction, revokeShareAction, setIssueStatusAction, shareReportAction, startScanAction, updateSiteAction, verifySiteAction,
} from '../../actions';

type Tab = 'overview' | 'issues' | 'pages' | 'scans' | 'settings';
const TABS: Tab[] = ['overview', 'issues', 'pages', 'scans', 'settings'];

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const s = await requireOrg('viewer');
  const site = await getSiteName({ orgId: s.org.id, userId: s.user.id }, (await params).id);
  return { title: site?.name ?? 'Site' };
}

export default async function SitePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const s = await requireOrg('viewer');
  const d = await getSiteDetail({ orgId: s.org.id, userId: s.user.id }, id);
  if (!d) notFound();
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : 'overview';
  const now = requestTime();
  const { site } = d;
  const plan = PLANS[s.org.plan];
  const canScan = hasRole(s.org.role, 'member');
  const canManage = hasRole(s.org.role, 'admin');
  const running = d.scans.find((x) => x.status === 'queued' || x.status === 'running') ?? null;
  const archived = !!site.archivedAt;
  const base = `/app/sites/${site.id}`;
  const origin = (() => { try { return new URL(site.url).origin; } catch { return site.url; } })();
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const openTotal = d.openCounts.critical + d.openCounts.high + d.openCounts.medium + d.openCounts.low;

  return (
    <>
      <PageTitle
        crumbs={[{ href: '/app/sites', label: 'Sites' }, ...(site.clientName ? [{ label: site.clientName }] : [])]}
        title={site.name}
        badges={<>
          <a href={site.url} target="_blank" rel="noopener noreferrer nofollow" className="mono inline-flex min-h-8 items-center gap-1 text-xs text-ink-2 hover:text-ink lg:min-h-0">{site.hostname}<IconExternal size={12} /><span className="sr-only"> (opens the website in a new tab)</span></a>
          {archived ? <Badge tone="outline">Archived</Badge> : null}
          {site.verifiedAt ? <Badge tone="pass"><IconLock size={11} />Verified</Badge> : <Badge tone="untested">Not verified</Badge>}
          <Badge tone="neutral">{SCHEDULE_LABEL[site.schedule]}</Badge>
        </>}
        actions={canScan && !archived ? (
          <RunScanForm action={startScanAction} siteId={site.id} disabled={!!running} reason={running ? 'A scan of this site is already running.' : undefined} label={d.latest ? 'Scan again' : 'Run the first scan'} />
        ) : undefined}
      />

      {running && (
        <div className="app-glass-card mb-8 rounded-xl px-4 sm:px-5">
          <LiveScanRow scanId={running.id} siteName={running.status === 'queued' ? 'Scan waiting to start' : 'Scanning now'} host={site.hostname} href={`/app/scans/${running.id}`}
            initial={{ status: running.status as 'queued' | 'running', progress: running.progress, score: null, error: null, finishedAt: null }} />
        </div>
      )}

      <SubNav label="Site sections" items={[
        { href: base, label: 'Health', active: tab === 'overview' },
        { href: `${base}?tab=issues`, label: 'Open issues', count: openTotal, active: tab === 'issues' },
        { href: `${base}?tab=pages`, label: 'Pages', count: d.pages.length || null, active: tab === 'pages' },
        { href: `${base}?tab=scans`, label: 'Scans', count: d.scans.length, active: tab === 'scans' },
        { href: `${base}?tab=settings`, label: 'Settings', active: tab === 'settings' },
      ]} />

      {tab === 'overview' && (
        !d.latest ? (
          <EmptyState icon={<IconPage size={20} />} title={running ? 'The first scan is running' : 'Not scanned yet'}>
            {running ? 'Health, issues and the site map appear here when it finishes. You can leave this page.' : canScan ? 'Run the first scan to see how this website works for customers.' : 'A member of the team can start the first scan.'}
          </EmptyState>
        ) : (
          <div className="space-y-14">
            <section aria-labelledby="hist-h" className="grid gap-x-12 gap-y-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
              <div className="flex items-center gap-6 lg:flex-col lg:items-start">
                <ScoreDial score={site.lastScore} size={152} showWord label="Health score" />
                <dl className="space-y-2 text-sm">
                  <div><dt className="text-2xs text-ink-3">Since the previous scan</dt><dd className="text-ink"><Delta now={d.latest.score} before={d.previousScore} /></dd></div>
                  {d.changes && (
                    <div><dt className="text-2xs text-ink-3">Changes</dt><dd className="text-ink-2">{d.changes.newSinceLast} new · {d.changes.resolvedSinceLast} resolved</dd></div>
                  )}
                  <div><dt className="text-2xs text-ink-3">Last scan</dt><dd className="text-ink-2"><Link href={`/app/scans/${d.latest.id}`} className="link inline-flex min-h-11 items-center lg:min-h-0">{timeAgo(d.latest.finishedAt, now)}</Link></dd></div>
                </dl>
              </div>
              <div className="min-w-0">
                <SectionTitle id="hist-h" title="Health over time">Each square is a completed scan; open one to see its report. Gaps are scans that ended without a score.</SectionTitle>
                <ScoreHistoryChart history={d.history} now={now} />
              </div>
            </section>
            {d.latest.breakdown && (
              <section aria-labelledby="why-h">
                <SectionTitle id="why-h" title={`Why ${d.latest.score ?? 'no score'}${d.latest.score !== null ? `, ${scoreWord(d.latest.score).toLowerCase()}` : ''}`}>
                  The score of the latest scan, category by category, with the points each check took off. Categories that could not be tested are left out.
                </SectionTitle>
                <ScoreExplanation breakdown={d.latest.breakdown} />
              </section>
            )}
          </div>
        )
      )}

      {tab === 'issues' && (
        d.issues.length ? (
          <section aria-labelledby="iss-h">
            <SectionTitle id="iss-h" title="Open issues, ranked" aside={<Link href={`/app/issues?site=${site.id}&status=all`} className="link text-xs">Resolved and ignored</Link>}>
              Most severe first, confirmed before suspected, then problems that keep coming back.
            </SectionTitle>
            <IssueList items={d.issues} now={now} showSite={false} actions={{ status: setIssueStatusAction, retest: retestIssueAction, canAct: canScan }} />
          </section>
        ) : (
          <EmptyState icon={<IconCheck size={20} />} title={d.latest ? 'No open issues' : 'Not scanned yet'}>
            {d.latest ? 'The latest scan found nothing that needs fixing. Scans keep checking.' : 'Issues appear here after the first scan.'}
          </EmptyState>
        )
      )}

      {tab === 'pages' && (
        d.pages.length ? (
          <section aria-labelledby="map-h">
            <SectionTitle id="map-h" title="Site map">Pages the latest scan opened ({d.latest?.finishedAt ? timeAgo(d.latest.finishedAt, now) : ''}), with the result and the problems found on each.</SectionTitle>
            <SiteMap pages={d.pages} siteId={site.id} host={site.hostname} />
          </section>
        ) : (
          <EmptyState icon={<IconPage size={20} />} title="No pages yet">The map appears after the first completed scan.</EmptyState>
        )
      )}

      {tab === 'scans' && (
        d.scans.length ? (
          <section aria-labelledby="scans-h">
            <SectionTitle id="scans-h" title="Scan history">Newest first. Failed and canceled scans do not count against your monthly allowance.</SectionTitle>
            <ScanList rows={d.scans.map((x) => ({ ...x, durationMs: null }))} now={now} showSite={false} />
          </section>
        ) : (
          <EmptyState icon={<IconPage size={20} />} title="No scans yet">{canScan ? 'Use “Run the first scan” above.' : 'A member of the team can start a scan.'}</EmptyState>
        )
      )}

      {tab === 'settings' && (
        <div className="space-y-12">
          <SettingsBlock id="sched-h" title="Schedule" note={canManage ? undefined : 'Only admins and owners can change the schedule.'}>
            <ScheduleForm action={updateSiteAction} siteId={site.id} current={site.schedule} allowed={plan.schedules} planName={plan.name} disabled={!canManage || archived} nextScanAt={site.nextScanAt} />
          </SettingsBlock>
          <SettingsBlock id="share-h" title="Share the latest report">
            {d.latest ? (
              <SharePanel shareAction={shareReportAction} revokeAction={revokeShareAction} scanId={d.latest.id} appUrl={appUrl} token={d.latest.shareToken} expiresAt={d.latest.shareExpiresAt} canShare={canScan} canRevoke={canManage} />
            ) : <p className="text-sm text-ink-3">There is no completed scan to share yet.</p>}
          </SettingsBlock>
          <SettingsBlock id="verify-h" title="Domain verification">
            <VerifyPanel action={verifySiteAction} siteId={site.id} hostname={site.hostname} origin={origin} metaName={VERIFICATION_META_NAME} filePath={VERIFICATION_FILE_PATH}
              txtRecord={verificationTxtRecord(site.verificationToken)} token={site.verificationToken} verifiedAt={site.verifiedAt} method={site.verificationMethod} canManage={canManage} />
          </SettingsBlock>
          {canManage && (
            <SettingsBlock id="details-h" title="Name">
              <SiteDetailsForm action={updateSiteAction} siteId={site.id} name={site.name} clientName={site.clientName} agency={s.org.kind === 'agency'} disabled={false} />
            </SettingsBlock>
          )}
          {canManage && (
            <SettingsBlock id="archive-h" title={archived ? 'Restore' : 'Archive'}>
              <ArchiveForm action={archiveSiteAction} siteId={site.id} name={site.name} archived={archived} />
            </SettingsBlock>
          )}
        </div>
      )}
    </>
  );
}

function Delta({ now, before }: { now: number | null; before: number | null }) {
  if (now === null || before === null) return <span className="text-ink-3">no earlier reading</span>;
  const d = now - before;
  if (d === 0) return <span>unchanged</span>;
  return <span className={d < 0 ? 'text-critical-ink' : 'text-pass-ink'}>{d > 0 ? '+' : '−'}{Math.abs(d)} points <span className="text-ink-3">(was {before})</span></span>;
}

function SettingsBlock({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-x-10 gap-y-3 border-t border-line pt-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <div>
        <h2 id={id} className="text-sm font-[600] text-ink">{title}</h2>
        {note && <p className="mt-1 text-xs text-ink-3">{note}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
