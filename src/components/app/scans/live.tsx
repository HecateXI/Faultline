'use client';
/**
 * Live scan views for the dashboard. Everything shown comes from the polled status endpoint
 * (GET /api/app/scans/[id]/status): phase, percent, pages visited/planned, current URL and the engine's own events.
 * Nothing is simulated: with no percent yet (queued, or a phase without granular data) the bar is an honest
 * indeterminate beam. Polling pauses while the tab is hidden, backs off on errors, and stops at a terminal state,
 * after which the server component is refreshed to show the result.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ScanProgress } from '@/engine/types';
import { IconCheck, IconWarning } from '@/components/icons';
import { usePageVisible } from '@/components/ui/motion';
import { buildStructure, mergeEvents, PHASES, PHASE_HEADLINE, phaseIndex, type LiveEvent } from '@/components/report/live/structure';
import type { ScanStatusView } from '@/server/scans/service';
import { cn } from '@/lib/cn';
import { LiveMap } from './live-map';

export type LiveStatus = Pick<ScanStatusView, 'status' | 'progress' | 'score' | 'error' | 'finishedAt'>;
const ACTIVE = new Set(['queued', 'running']);

/** Poll one scan. Returns the latest status and whether the endpoint is currently unreachable. */
export function useScanStatus(scanId: string, initial: LiveStatus): { status: LiveStatus; events: LiveEvent[]; stale: boolean } {
  const [status, setStatus] = useState<LiveStatus>(initial);
  const [events, setEvents] = useState<LiveEvent[]>(() => mergeEvents([], initial.progress.events));
  const [stale, setStale] = useState(false);
  const visible = usePageVisible();
  const router = useRouter();
  const refreshed = useRef(false);
  const active = ACTIVE.has(status.status);

  useEffect(() => {
    if (!active || !visible) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const ctl = new AbortController();
    const tick = async () => {
      try {
        const res = await fetch(`/api/app/scans/${scanId}/status`, { cache: 'no-store', signal: ctl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const next = (await res.json()) as ScanStatusView;
        if (stop) return;
        failures = 0;
        setStale(false);
        setStatus(next);
        setEvents((known) => mergeEvents(known, next.progress?.events));
        if (!ACTIVE.has(next.status)) return;
      } catch {
        if (stop) return;
        failures += 1;
        if (failures >= 3) setStale(true);
      }
      timer = setTimeout(tick, Math.min(15000, 2000 * 2 ** Math.max(0, failures - 1)));
    };
    timer = setTimeout(tick, 1500);
    return () => { stop = true; ctl.abort(); clearTimeout(timer); };
  }, [scanId, active, visible]);

  useEffect(() => {
    if (!active && ACTIVE.has(initial.status) && !refreshed.current) {
      refreshed.current = true;
      router.refresh();
    }
  }, [active, initial.status, router]);

  return { status, events, stale };
}

function phaseLabel(p: Partial<ScanProgress>, status: string): string {
  if (status === 'queued') return 'In the queue';
  return PHASES.find((x) => x.id === p.phase)?.label ?? 'Starting';
}

/** Progress rule: real percent when the engine reports one, an indeterminate beam otherwise. */
export function ProgressRule({ percent, className, label }: { percent: number | null; className?: string; label: string }) {
  if (percent === null) {
    return <div className={cn('beam-track relative h-[3px] overflow-hidden bg-line', className)} role="progressbar" aria-label={label} aria-valuetext="In progress, no percentage reported yet" />;
  }
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div className={cn('relative h-[3px] bg-line', className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}>
      <div className="live-rule-fill absolute inset-y-0 left-0 bg-accent" style={{ width: `${p}%` }} />
    </div>
  );
}

const pct = (s: LiveStatus) => (s.status === 'running' && typeof s.progress.percent === 'number' && s.progress.percent > 0 ? s.progress.percent : null);

function pathFrom(url: string | undefined, host: string): string | null {
  if (!url) return null;
  try { const u = new URL(url); return u.host === host ? `${u.pathname}${u.search}` : url; } catch { return null; }
}

/** Compact row for the overview and site pages. */
export function LiveScanRow({ scanId, siteName, host, initial, href }: { scanId: string; siteName: string; host: string; initial: LiveStatus; href: string }) {
  const { status, stale } = useScanStatus(scanId, initial);
  const p = status.progress;
  const done = !ACTIVE.has(status.status);
  const current = p.phase === 'crawling' ? pathFrom(p.currentUrl, host) : null;
  return (
    <Link href={href} className="group block py-3 focus-visible:outline-offset-2">
      <span className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          {done ? (status.status === 'completed' ? <IconCheck size={13} className="shrink-0 text-pass" /> : <IconWarning size={13} className="shrink-0 text-medium" />) : <span className="live-dot shrink-0" />}
          <span className="truncate text-sm font-[600] text-ink group-hover:underline group-hover:underline-offset-4">{siteName}</span>
        </span>
        <span className="diag shrink-0 tabular text-ink-2">
          {done ? (status.status === 'completed' ? `Done · ${status.score ?? '—'}` : status.status === 'canceled' ? 'Canceled' : 'Did not finish') : pct(status) !== null ? `${Math.round(pct(status)!)}%` : phaseLabel(p, status.status)}
        </span>
      </span>
      {!done && <ProgressRule percent={pct(status)} label={`Scan of ${siteName}`} className="mt-2" />}
      <span className="mt-1.5 flex items-baseline justify-between gap-3 text-2xs text-ink-3">
        <span className="min-w-0 truncate">
          {done ? 'Open the results' : stale ? 'Waiting for an update…' : `${phaseLabel(p, status.status)}${current ? ` · ${current}` : ''}`}
        </span>
        {!done && (p.pagesPlanned ?? 0) > 0 && <span className="shrink-0 tabular">{p.pagesVisited ?? 0} of {p.pagesPlanned} pages</span>}
      </span>
    </Link>
  );
}

/** Full live view for /app/scans/[id] while the scan is queued or running. */
export function LiveScanPanel({ scanId, host, initial }: { scanId: string; host: string; initial: LiveStatus }) {
  const { status, events, stale } = useScanStatus(scanId, initial);
  const p = status.progress;
  const { nodes, current } = useMemo(() => buildStructure(events, p, host), [events, p, host]);
  const idx = status.status === 'queued' ? 0 : phaseIndex(p.phase);
  const done = !ACTIVE.has(status.status);
  const headline = done ? (status.status === 'completed' ? 'Scan complete. Loading the results…' : 'The scan stopped. Loading the details…') : PHASE_HEADLINE[status.status === 'queued' ? 'queued' : (p.phase ?? 'preflight')] ?? 'Scanning.';
  const log = events.slice(-12).reverse();
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <section aria-labelledby="live-h">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="live-h" className="title text-lg text-ink" aria-live="polite">{headline}</h2>
          <p className="diag tabular text-ink-2">
            {(p.pagesPlanned ?? 0) > 0 ? `${p.pagesVisited ?? 0} of ${p.pagesPlanned} pages` : 'Pages not counted yet'}
            {pct(status) !== null ? ` · ${Math.round(pct(status)!)}%` : ''}
          </p>
        </div>
        {!done && <ProgressRule percent={pct(status)} label="Scan progress" className="mt-3" />}
        {stale && <p className="mt-2 text-xs text-ink-3" role="status">No update for a while. The scan keeps running on the server; this page will catch up.</p>}

        <ol className="mt-6 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Scan phases">
          {PHASES.map((ph, i) => {
            const state = done && status.status === 'completed' ? 'done' : i < idx ? 'done' : i === idx && !done ? 'now' : 'later';
            return (
              <li key={ph.id} className={cn('border-t-2 pt-1.5 text-2xs', state === 'done' ? 'border-ink text-ink-2' : state === 'now' ? 'border-accent text-ink' : 'border-line text-ink-3')} aria-current={state === 'now' ? 'step' : undefined}>
                <span className="font-[560]">{ph.label}</span>
                <span className="sr-only">{state === 'done' ? ' (done)' : state === 'now' ? ' (now)' : ''}</span>
              </li>
            );
          })}
        </ol>

        <h3 className="mt-8 text-xs font-[600] text-ink-2">Pages opened so far</h3>
        {nodes.length === 0 ? (
          <p className="mt-2 border-t border-line pt-3 text-sm text-ink-3">{status.status === 'queued' ? 'The scan has not started yet. Pages appear here as the scanner opens them.' : 'No pages opened yet.'}</p>
        ) : (
          <>
          <div className="mt-2 hidden md:block"><LiveMap nodes={nodes} current={current} host={host} /></div>
          <ul className="mt-2 divide-y divide-line border-y border-line md:sr-only">
            {nodes.map((n) => {
              const bad = n.failed || (n.errorStatus !== null && n.errorStatus >= 400);
              return (
                <li key={n.path} className="live-row-in flex min-h-9 items-center gap-3 py-1.5" style={{ paddingLeft: `${n.depth * 14}px` }}>
                  <span className={cn('size-1.5 shrink-0', bad ? 'bg-critical' : n.path === current ? 'bg-accent' : 'bg-ink-3')} aria-hidden="true" />
                  <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{n.path}</span>
                  <span className="flex shrink-0 items-center gap-2 text-2xs text-ink-3">
                    {n.path === current && <span className="text-accent-ink">opening now</span>}
                    {n.errorStatus !== null && <span className="text-critical-ink">HTTP {n.errorStatus}</span>}
                    {n.failed && <span className="text-critical-ink">could not open</span>}
                    {n.desktop && <span>desktop</span>}
                    {n.mobile && <span>phone</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          </>
        )}
      </section>
      <section aria-labelledby="log-h" className="lg:border-l lg:border-line lg:pl-6">
        <h3 id="log-h" className="text-xs font-[600] text-ink-2">What the scanner reported</h3>
        {log.length === 0 ? <p className="mt-2 text-sm text-ink-3">Nothing yet.</p> : (
          <ol className="mt-2 space-y-2">
            {log.map((e) => (
              <li key={e.key} className="grid grid-cols-[52px_minmax(0,1fr)] gap-2 text-xs">
                <time className="diag tabular text-ink-3" dateTime={e.at}>{new Date(e.at).toISOString().slice(11, 19)}</time>
                <span className={cn('min-w-0 break-words', e.kind === 'warning' ? 'text-medium-ink' : e.kind === 'finding' ? 'text-ink' : 'text-ink-2')}>{e.text}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-4 text-2xs text-ink-3">Times in UTC. The list shows the scanner&apos;s own messages as they arrive.</p>
      </section>
    </div>
  );
}
