/**
 * /r/[token]: the shareable report. While the scan is queued or running it is the live scan (driven only by
 * the status endpoint); when it completes the same URL resolves into the report through a view transition;
 * blocked, failed and canceled scans get a plain explanation. Unknown and expired tokens are a 404 that does
 * not reveal whether a report exists. Data access: resolveShareToken + withScanScope (never ownerDb).
 * ?print=1 renders the print layout used by the PDF export.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, ViewTransition } from 'react';
import { StaticField } from '@/components/fault-field';
import { ReportFooter, ReportShell } from '@/components/report/chrome';
import { LiveScan } from '@/components/report/live/live-scan';
import { ReportView } from '@/components/report/report-view';
import { TerminalState } from '@/components/report/terminal-state';
import { BRAND } from '@/lib/brand';
import { loadReportByToken } from '@/server/report/load';
import type { ReportData } from '@/server/report/types';

export const dynamic = 'force-dynamic';

const load = cache(loadReportByToken);

type View = 'live' | 'report' | 'ended';
const viewOf = (data: ReportData): View =>
  data.scan.status === 'queued' || data.scan.status === 'running' ? 'live' : data.scan.status === 'completed' ? 'report' : 'ended';

export async function generateMetadata({ params }: PageProps<'/r/[token]'>): Promise<Metadata> {
  const { token } = await params;
  const loaded = await load(token);
  if (!loaded) return { title: 'Report not found' };
  const { scan, brand } = loaded.data;
  const what = viewOf(loaded.data) === 'live' ? 'Scanning' : 'Website report';
  const title = `${what}: ${scan.hostname}`;
  return brand.mode === 'white-label' ? { title: { absolute: `${title} · ${brand.name}` } } : { title };
}

export default async function ReportPage({ params, searchParams }: PageProps<'/r/[token]'>) {
  const { token } = await params;
  const sp = await searchParams;
  const loaded = await load(token);
  if (!loaded) notFound();
  const { data, access } = loaded;
  const { scan, brand, org, capabilities } = data;
  const view = viewOf(data);
  const product = brand.mode === 'product';
  const free = product && scan.origin === 'free' && (!org || org.plan === 'free');
  const print = view === 'report' && (sp.print === '1' || sp.print === 'true');
  const pdfHref = view === 'report' && capabilities.pdfExport ? `/r/${encodeURIComponent(token)}/pdf` : null;

  const footer = (
    <ReportFooter brand={brand}>
      {product && !print && (
        <nav aria-label="About the scanner" className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href="/bot" className="link inline-flex min-h-11 items-center md:min-h-0">How {BRAND.name} scans</Link>
          <Link href="/bot#opt-out" className="link inline-flex min-h-11 items-center md:min-h-0">Opt out</Link>
          <Link href="/privacy" className="link inline-flex min-h-11 items-center md:min-h-0">Privacy</Link>
        </nav>
      )}
    </ReportFooter>
  );

  return (
    <ReportShell brand={brand} print={print} live={view === 'live'} footer={footer}>
      <ViewTransition key={view} enter="fl-report-enter" exit="fl-live-exit" default="none">
        <div>
          {view === 'live' && (
            <LiveScan
              token={token} host={scan.hostname}
              initial={{ status: scan.status, progress: scan.progress, score: scan.score, stats: scan.stats, error: scan.error, finishedAt: scan.finishedAt }}
              queuedAt={scan.queuedAt} startedAt={scan.startedAt} serverNow={new Date().toISOString()}
              maxPages={scan.limits.maxPages ?? null} maxDurationMs={scan.limits.maxDurationMs ?? null}
              expiresAt={scan.shareExpiresAt}
              still={<StaticField />}
              aside={
                <p className="text-xs leading-relaxed text-ink-3">
                  A read-only visit, like a customer browsing: it follows robots.txt, identifies itself in every request and never submits forms, logs in or buys anything.
                  {product && <> <Link href="/bot" className="link">How the scanner works</Link>.</>}
                </p>
              }
            />
          )}
          {view === 'report' && <ReportView data={data} access={access} free={free} print={print} pdfHref={pdfHref} />}
          {view === 'ended' && <TerminalState scan={scan} product={product} />}
        </div>
      </ViewTransition>
    </ReportShell>
  );
}
