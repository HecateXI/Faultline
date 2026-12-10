'use client';
/**
 * The live scan experience on /r/<token> while a scan is queued or running.
 *
 * Every visual change is driven by a real field of GET /api/r/<token>/status:
 *   - the headline and the phase rail follow `progress.phase`;
 *   - the determinate rule (and the Fault Field's trace) follow `progress.percent`, which the engine guarantees
 *     never goes backwards; while it is unknown (queued, preflight) both are indeterminate;
 *   - the site structure grows only from 'page' events and `currentUrl`; counters from pagesVisited/pagesPlanned;
 *   - 'finding' events open a hairline fracture in the field and enter the log; 'warning' events enter the log only.
 * Nothing runs on a timer that pretends progress. The only timed beat is AFTER the server says "completed":
 * the field reconstructs (about 1 s, none under reduced motion) and the server-rendered report replaces this view.
 *
 * Polling: 1.5 s while running, 2.5 s while queued, exponential backoff on errors, paused while the tab is hidden,
 * stopped at a terminal status. Scanned text is rendered as text only.
 */
import { useRouter } from 'next/navigation';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from 'react';
import { FaultField, type FaultFieldHandle, type FieldMode } from '@/components/fault-field';
import { IconDesktop, IconFracture, IconMobile, IconWarning } from '@/components/icons';
import { AnimatedNumber, useAnimationGate, usePageVisible, useReducedMotion } from '@/components/ui/motion';
import type { ScanProgress, ScanStats } from '@/engine/types';
import { cn } from '@/lib/cn';
import { formatDate } from '../format';
import type { ScanStatus } from '@/server/report/types';
import { buildStructure, mergeEvents, PHASE_HEADLINE, PHASES, phaseIndex, type LiveEvent, type PageNode } from './structure';

export interface StatusView {
  status: ScanStatus;
  progress: Partial<ScanProgress>;
  score: number | null;
  stats: Partial<ScanStats>;
  error: string | null;
  finishedAt: string | null;
}

export interface LiveScanProps {
  token: string;
  host: string;
  initial: StatusView;
  queuedAt: string;
  startedAt: string | null;
  /** Server clock at render (corrects client clock skew for the elapsed timer). */
  serverNow: string;
  maxPages: number | null;
  maxDurationMs: number | null;
  expiresAt: string | null;
  /** Server-rendered still of the field (fallback and no-WebGL picture). */
  still: ReactNode;
  /** Server-rendered disclosure block ("what this scan does"). */
  aside?: ReactNode;
}

const TERMINAL: ScanStatus[] = ['completed', 'failed', 'blocked', 'canceled'];
const RESOLVE_MS = 1100;
const ANNOUNCE_GAP_MS = 3000;

function useAnnouncer() {
  const [text, setText] = useState('');
  const queue = useRef<string[]>([]);
  const last = useRef(0);
  const timer = useRef(0);
  const flush = useCallback(() => {
    timer.current = 0;
    const next = queue.current.shift();
    if (!next) return;
    last.current = Date.now();
    setText(next);
    if (queue.current.length) timer.current = window.setTimeout(flush, ANNOUNCE_GAP_MS);
  }, []);
  const say = useCallback((msg: string) => {
    queue.current = [...queue.current.filter((m) => m !== msg), msg].slice(-3);
    if (timer.current) return;
    const wait = Math.max(0, ANNOUNCE_GAP_MS - (Date.now() - last.current));
    timer.current = window.setTimeout(flush, wait);
  }, [flush]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { text, say };
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function LiveScan({ token, host, initial, queuedAt, startedAt, serverNow, maxPages, maxDurationMs, expiresAt, still, aside }: LiveScanProps) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const rootRef = useRef<HTMLElement>(null);
  const field = useRef<FaultFieldHandle | null>(null);
  const [fieldMode, setFieldMode] = useState<FieldMode>('still');
  const [view, setView] = useState<StatusView>(initial);
  const [events, setEvents] = useState<LiveEvent[]>(() => mergeEvents([], initial.progress.events));
  const [resolving, setResolving] = useState(false);
  const [started, setStarted] = useState<string | null>(startedAt);
  const { text: announcement, say } = useAnnouncer();
  const gate = useAnimationGate(rootRef);

  const progress = view.progress;
  const phase = resolving ? 'done' : view.status === 'queued' ? 'queued' : (progress.phase ?? 'preflight');
  const pIndex = phaseIndex(phase);
  const percent = typeof progress.percent === 'number' && Number.isFinite(progress.percent) ? Math.max(0, Math.min(100, progress.percent)) : null;
  // Percent means something only once the scanner is working on the site.
  const determinate = resolving ? 100 : (view.status === 'running' && pIndex >= 2 && percent !== null ? percent : null);
  const structure = useMemo(() => buildStructure(events, progress, host), [events, progress, host]);
  const visited = typeof progress.pagesVisited === 'number' ? progress.pagesVisited : structure.nodes.filter((n) => n.desktop || n.mobile).length;
  const planned = typeof progress.pagesPlanned === 'number' && progress.pagesPlanned > 0 ? progress.pagesPlanned : null;

  /* ---------------- polling ---------------- */
  const statusRef = useRef(view.status);
  useEffect(() => { statusRef.current = view.status; }, [view.status]);
  useEffect(() => {
    if (TERMINAL.includes(statusRef.current) || !visible) return;
    let stopped = false;
    let timer = 0;
    let fails = 0;
    let ctrl: AbortController | null = null;
    const schedule = (ms: number) => { if (!stopped) timer = window.setTimeout(tick, ms); };
    async function tick() {
      ctrl = new AbortController();
      try {
        const res = await fetch(`/api/r/${encodeURIComponent(token)}/status`, { cache: 'no-store', signal: ctrl.signal, headers: { accept: 'application/json' } });
        if (stopped) return;
        if (res.status === 404) { stopped = true; startTransition(() => router.refresh()); return; }
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as StatusView;
        if (stopped) return;
        fails = 0;
        setView(body);
        setEvents((prev) => mergeEvents(prev, body.progress?.events));
        if (TERMINAL.includes(body.status)) { stopped = true; return; }
        schedule(body.status === 'queued' ? 2500 : 1500);
      } catch {
        if (stopped) return;
        fails++;
        schedule(Math.min(15000, 1500 * 2 ** fails));
      }
    }
    schedule(statusRef.current === 'queued' ? 1200 : 700);
    return () => { stopped = true; window.clearTimeout(timer); ctrl?.abort(); };
  }, [token, visible, router]);

  /* ---------------- elapsed clock (real time since queued / started) ---------------- */
  const skew = useMemo(() => new Date(serverNow).getTime() - Date.now(), [serverNow]);
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => {
    if (resolving || !visible) return;
    const tick = () => setNow(Date.now() + skew);
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [skew, resolving, visible]);
  useEffect(() => { if (view.status === 'running' && !started) setStarted(new Date(now).toISOString()); }, [view.status, started, now]);
  const since = view.status === 'queued' ? queuedAt : (started ?? queuedAt);
  const elapsed = clock(now - new Date(since).getTime());

  /* ---------------- field: real progress and real finding events ---------------- */
  useEffect(() => {
    if (fieldMode !== 'live') return;
    field.current?.setScanProgress(determinate === null ? null : determinate / 100);
  }, [determinate, fieldMode]);
  // The moment a scanner picks the scan up: one pulse from the fault, then the beam follows real progress.
  const prevStatus = useRef(view.status);
  useEffect(() => {
    const prev = prevStatus.current;
    prevStatus.current = view.status;
    if (fieldMode === 'live' && prev === 'queued' && view.status === 'running') field.current?.beginScan();
  }, [view.status, fieldMode]);
  const fedFindings = useRef(new Set<string>());
  useEffect(() => {
    if (fieldMode !== 'live') return;
    for (const e of events) {
      if (e.kind !== 'finding' || fedFindings.current.has(e.key)) continue;
      fedFindings.current.add(e.key);
      // Progress events carry no severity, so the fracture uses the neutral steel tone (never a guessed severity).
      field.current?.addFinding('low');
    }
  }, [events, fieldMode]);

  /* ---------------- announcements (one polite region, at most one message per 3 s) ---------------- */
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (lastPhase.current === phase) return;
    lastPhase.current = phase;
    say(phase === 'done' ? 'Scan complete. Opening the report.' : `${PHASES[pIndex]?.label ?? ''}.`);
  }, [phase, pIndex, say]);
  const announced = useRef(new Set(events.map((e) => e.key)));
  useEffect(() => {
    for (const e of events) {
      if (announced.current.has(e.key)) continue;
      announced.current.add(e.key);
      if (e.kind === 'finding' || e.kind === 'warning') say(e.text);
    }
  }, [events, say]);

  /* ---------------- terminal: resolve into the report ---------------- */
  useEffect(() => {
    if (!TERMINAL.includes(view.status)) return;
    if (view.status !== 'completed') { startTransition(() => router.refresh()); return; }
    setResolving(true);
    const animate = !reduced && fieldMode === 'live';
    if (animate) field.current?.resolve();
    try { sessionStorage.setItem(`fl-report-arrived:${token}`, '1'); } catch {}
    const t = window.setTimeout(() => {
      if (window.scrollY < 480) window.scrollTo({ top: 0 });
      startTransition(() => router.refresh());
    }, animate ? RESOLVE_MS : 0);
    // If the swap never arrives (network), fall back to a plain reload.
    const fallback = window.setTimeout(() => window.location.reload(), (animate ? RESOLVE_MS : 0) + 9000);
    return () => { window.clearTimeout(t); window.clearTimeout(fallback); };
    // fieldMode/reduced are read once at completion on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.status, token, router]);

  const headline = PHASE_HEADLINE[phase] ?? PHASE_HEADLINE.crawling;
  const message = resolving ? 'Opening the report.' : view.status === 'queued' ? (progress.message && progress.message !== 'Waiting to start' ? progress.message : 'Your scan is in the queue and starts as soon as a scanner is free.') : (progress.message ?? '');
  const recent = [...events].reverse();

  return (
    <section
      ref={rootRef} aria-labelledby="live-title" className="fl-live relative overflow-x-clip"
      data-phase={phase} data-status={view.status} data-anim={gate ? 'on' : 'off'} data-resolving={resolving ? '' : undefined}
    >
      <div className="mx-auto grid max-w-page grid-cols-12 gap-x-6 px-gutter pt-8 md:pt-12 lg:pt-14">
        {/* ---- statement ---- */}
        <div className="col-span-12 lg:col-span-5 lg:row-start-1">
          <p className="flex items-center gap-2.5 text-sm text-ink-2">
            <span className={cn('live-dot', resolving && 'fl-live-dot-done')} aria-hidden="true" />
            <span className="font-[560] text-ink">{resolving ? 'Scan finished' : view.status === 'queued' ? 'In the queue' : 'Live scan'}</span>
            <span aria-hidden="true" className="text-ink-3">·</span>
            <span className="diag text-ink-2"><span className="sr-only">{view.status === 'queued' ? 'Waiting for ' : 'Running for '}</span>{elapsed}</span>
          </p>
          <h1 id="live-title" className="display-m mt-5 text-ink" tabIndex={-1}>
            <span key={phase} className="fl-live-headline block">{headline}</span>
          </h1>
          <p className="mono mt-4 break-all text-md text-ink lg:text-lg">{host}</p>
          <p className="mt-2 min-h-[2.75rem] max-w-[40ch] text-sm text-ink-2" aria-hidden="true">{message}</p>
        </div>

        {/* ---- pages (below the field on phones and tablets) ---- */}
        <div className="col-span-12 row-start-3 lg:col-span-5 lg:row-start-2">
          <PhaseCompact index={pIndex} percent={determinate} resolving={resolving} />
          <PagesPanel nodes={structure.nodes} current={structure.current} visited={visited} planned={planned} maxPages={maxPages} queued={view.status === 'queued'} host={host} resolving={resolving} />
        </div>

        {/* ---- the field (morph target of the homepage hero) ---- */}
        <div className="relative col-span-12 row-start-2 mt-4 lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1 lg:mt-0">
          <div className="fl-live-stage relative -mx-gutter lg:mr-[calc(-1*var(--spacing-gutter))] lg:ml-0">
            <ViewTransition name="fault-field" share="fl-field-morph" default="none">
              <div className="relative">
                <FaultField ref={field} eager initialState="scanning" fallback={still} onModeChange={setFieldMode} className="fl-live-field" />
              </div>
            </ViewTransition>
          </div>
          <p className="mt-3 hidden max-w-[56ch] text-xs text-ink-3 sm:block">
            Live view. The beam advances only as far as the scanner reports; each crack stands for a problem signal it has sent so far.
          </p>
        </div>
      </div>

      {/* ---- phase rail + real percent ---- */}
      <PhaseRail index={pIndex} percent={determinate} resolving={resolving} />

      {/* ---- log + disclosure ---- */}
      <div className="mx-auto grid max-w-page grid-cols-12 gap-x-6 gap-y-10 px-gutter pb-16 pt-10 md:pb-24">
        <div className="col-span-12 lg:col-span-7">
          <h2 className="text-sm font-semibold text-ink">What the scanner has done so far</h2>
          <Log events={recent} since={startedAt ?? queuedAt} />
        </div>
        <div className="col-span-12 lg:col-span-4 lg:col-start-9">
          {aside}
          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {maxPages !== null && <><dt className="text-ink-3">Pages</dt><dd className="text-ink-2">at most {maxPages}</dd></>}
            {maxDurationMs !== null && <><dt className="text-ink-3">Time limit</dt><dd className="text-ink-2">{Math.round(maxDurationMs / 1000)} s</dd></>}
            {expiresAt && <><dt className="text-ink-3">Link valid until</dt><dd className="text-ink-2">{formatDate(expiresAt)}</dd></>}
          </dl>
        </div>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
      {/* Without JavaScript the page refreshes itself until the scan is done. */}
      <noscript><meta httpEquiv="refresh" content="4" /></noscript>
    </section>
  );
}

/* ------------------------------------------------------------------ pages / structure */

function PagesPanel({ nodes, current, visited, planned, maxPages, queued, host, resolving }: { nodes: PageNode[]; current: string | null; visited: number; planned: number | null; maxPages: number | null; queued: boolean; host: string; resolving: boolean }) {
  const shown = nodes.length ? nodes : [{ path: '/', desktop: false, mobile: false, errorStatus: null, failed: false, order: 0, depth: 0 } satisfies PageNode];
  const placeholders = resolving ? 0 : Math.max(0, Math.min(6, (planned ?? 0) - shown.length));
  const morePlanned = resolving ? 0 : Math.max(0, (planned ?? 0) - shown.length - placeholders);
  return (
    <div className="mt-8 lg:mt-10">
      <div className="flex items-end justify-between gap-4 border-b border-line-strong pb-2.5">
        <h2 className="text-sm font-semibold text-ink">Pages</h2>
        <p className="text-sm text-ink-2" aria-live="off">
          <AnimatedNumber value={visited} className="numeral text-xl text-ink" />
          {planned !== null ? <span> of {planned} {planned === 1 ? 'page' : 'pages'}</span> : <span> {visited === 1 ? 'page' : 'pages'} visited</span>}
        </p>
      </div>
      <ol className="fl-structure" aria-label={`Pages found on ${host}`}>
        {shown.map((n) => {
          const isCurrent = !resolving && current === n.path;
          const opened = n.desktop || n.mobile;
          const broken = n.failed || (n.errorStatus !== null && n.errorStatus >= 400);
          const state = broken ? 'broken' : isCurrent ? 'current' : opened ? 'done' : 'pending';
          return (
            <li key={n.path} className="fl-node" data-state={state} data-depth={n.depth} style={{ '--depth': n.depth } as CSSProperties}>
              <span className="fl-node-mark" aria-hidden="true" />
              <span className="mono min-w-0 flex-1 truncate text-sm text-ink" title={n.path}>{n.path}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <IconDesktop size={15} className={n.desktop ? 'text-ink' : 'text-ink-3 opacity-40'} />
                <IconMobile size={15} className={n.mobile ? 'text-ink' : 'text-ink-3 opacity-40'} />
                <span className="sr-only">{`${n.desktop ? 'Opened' : 'Not yet opened'} on desktop, ${n.mobile ? 'opened' : 'not yet opened'} on phone`}</span>
              </span>
              <span className="diag w-12 shrink-0 text-right">
                {n.failed ? <span className="text-critical-ink">failed</span> : n.errorStatus !== null ? <span className="text-critical-ink">{n.errorStatus}</span> : isCurrent ? <span className="text-accent-ink">open</span> : null}
              </span>
              {broken && <svg className="fl-node-crack" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M0 9 L38 9 L44 2 L50 8 L56 1 L62 9 L100 9" /></svg>}
            </li>
          );
        })}
        {Array.from({ length: placeholders }, (_, i) => (
          <li key={`p${i}`} className="fl-node" data-state="planned" data-depth={1} style={{ '--depth': 1 } as CSSProperties}>
            <span className="fl-node-mark" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm text-ink-3">Not opened yet</span>
          </li>
        ))}
      </ol>
      {morePlanned > 0 && <p className="mt-2 text-xs text-ink-3">and {morePlanned} more planned</p>}
      {queued && <p className="mt-3 text-xs text-ink-3">Up to {maxPages ?? 5} pages, chosen as a customer would browse: menu, contact, booking and service pages first.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ phase rail */

function ProgressBar({ percent, resolving }: { percent: number | null; resolving: boolean }) {
  return (
    <div className="flex items-center gap-4">
      {percent === null ? (
        <div className="beam-track flex-1" role="progressbar" aria-label="Scan progress" aria-valuetext="Waiting for the first measurement" />
      ) : (
        <div className="fl-rule relative h-0.5 flex-1 bg-surface-3" role="progressbar" aria-label="Scan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
          <div className="fl-rule-fill absolute inset-y-0 left-0 bg-ink" style={{ width: `${percent}%` }} />
          {!resolving && <div className="fl-rule-tip absolute -top-1 bottom-[-4px] w-px bg-accent" style={{ left: `${percent}%` }} aria-hidden="true" />}
        </div>
      )}
      <span className="diag w-12 shrink-0 text-right">{percent === null ? '' : `${Math.round(percent)} %`}</span>
    </div>
  );
}

/** Phones and tablets: the step and the real progress in one line, right under the field. */
function PhaseCompact({ index, percent, resolving }: { index: number; percent: number | null; resolving: boolean }) {
  const current = PHASES[Math.min(index, PHASES.length - 1)];
  return (
    <div className="mt-5 lg:hidden">
      <p className="text-sm text-ink-2">
        <span className="text-ink-3">Step {Math.min(index + 1, PHASES.length)} of {PHASES.length}</span>
        <span className="ml-2 font-[560] text-ink">{resolving ? 'Done' : current.label}</span>
      </p>
      <div className="mt-2.5"><ProgressBar percent={percent} resolving={resolving} /></div>
    </div>
  );
}

function PhaseRail({ index, percent, resolving }: { index: number; percent: number | null; resolving: boolean }) {
  return (
    <div className="mx-auto mt-10 hidden max-w-page px-gutter md:mt-12 lg:block">
      <div className="border-t border-line-strong pt-4">
        <ol className="flex items-center gap-3" aria-label="Scan steps">
          {PHASES.map((p, i) => {
            const st = resolving || i < index ? 'done' : i === index ? 'now' : 'next';
            return (
              <li key={p.id} className="fl-step flex min-w-0 items-center gap-3" data-state={st} aria-current={st === 'now' ? 'step' : undefined}>
                <span className="fl-step-mark" aria-hidden="true" />
                <span className={cn('truncate text-sm', st === 'next' ? 'text-ink-3' : st === 'now' ? 'font-[560] text-ink' : 'text-ink-2')}>{p.label}</span>
                {i < PHASES.length - 1 && <span className="fl-step-line h-px min-w-4 flex-1" aria-hidden="true" />}
              </li>
            );
          })}
        </ol>
        <div className="mt-4"><ProgressBar percent={percent} resolving={resolving} /></div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ log */

function Log({ events, since }: { events: LiveEvent[]; since: string }) {
  const t0 = new Date(since).getTime();
  if (!events.length) return <p className="mt-4 border-t border-line pt-4 text-sm text-ink-3">Nothing yet. Entries appear here as the scanner works.</p>;
  const head = events.slice(0, 14);
  const rest = events.slice(14);
  const row = (e: LiveEvent) => (
    <li key={e.key} className="fl-log-row grid grid-cols-[3.25rem_1.25rem_1fr] items-start gap-x-3 border-b border-line py-2.5" data-kind={e.kind}>
      <span className="diag pt-px text-ink-3">{clock(new Date(e.at).getTime() - t0)}</span>
      <span className="flex h-5 items-center" aria-hidden="true">
        {e.kind === 'finding' ? <IconFracture size={15} className="text-critical" />
          : e.kind === 'warning' ? <IconWarning size={15} className="text-medium" />
          : e.kind === 'page' ? <span className="size-2 bg-ink" />
          : <span className="h-px w-2.5 bg-ink-3" />}
      </span>
      <span className={cn('min-w-0 break-words text-sm', e.kind === 'finding' ? 'text-ink' : e.kind === 'warning' ? 'text-medium-ink' : 'text-ink-2')}>
        <span className="sr-only">{e.kind === 'finding' ? 'Problem signal: ' : e.kind === 'warning' ? 'Warning: ' : ''}</span>{e.text}
      </span>
    </li>
  );
  return (
    <div className="mt-3 border-t border-line">
      <ol className="fl-log">{head.map(row)}</ol>
      {rest.length > 0 && (
        <details className="group mt-2">
          <summary className="flex h-11 cursor-pointer items-center text-sm text-ink-2 hover:text-ink md:h-9">{rest.length} earlier {rest.length === 1 ? 'entry' : 'entries'}</summary>
          <ol>{rest.map(row)}</ol>
        </details>
      )}
    </div>
  );
}
