/**
 * Non-image evidence, server-rendered: HTTP requests with their status, console messages, elements, conflicting
 * values with the page each came from, quoted text, and metrics against their thresholds. Everything here was
 * captured from the scanned site and is shown as text (never HTML); links to it are http(s) only, noreferrer.
 */
import type { ReactNode } from 'react';
import { EVIDENCE_ICON } from '@/components/icons';
import type { Evidence } from '@/engine/types';
import { cn } from '@/lib/cn';
import { formatMetric, isHomeLabel, pageLabel, safeHref, shortUrl, statusMeaning, statusTone, truncateMiddle } from '../format';

type Http = Extract<Evidence, { kind: 'http' }>;
type Console = Extract<Evidence, { kind: 'console' }>;
type Element = Extract<Evidence, { kind: 'element' }>;
type Comparison = Extract<Evidence, { kind: 'comparison' }>;
type Metric = Extract<Evidence, { kind: 'metric' }>;
type Text = Extract<Evidence, { kind: 'text' }>;

function Block({ kind, title, children, className }: { kind: Evidence['kind']; title: ReactNode; children: ReactNode; className?: string }) {
  const Icon = EVIDENCE_ICON[kind];
  return (
    <section className={cn('fl-avoid-break border-t border-line pt-3', className)}>
      <h5 className="flex items-center gap-2 text-xs font-[560] text-ink-2"><Icon size={14} className="text-ink-3" />{title}</h5>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function PageLink({ url, host, className, max = 64 }: { url: string | null | undefined; host: string; className?: string; max?: number }) {
  if (!url) return null;
  const label = pageLabel(url, host) || url;
  const text = truncateMiddle(label, max);
  const mono = !isHomeLabel(label);
  const href = safeHref(url);
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className={cn(mono && 'mono', 'break-all text-accent-ink underline decoration-1 underline-offset-3 decoration-[color-mix(in_oklab,currentColor_40%,transparent)] hover:decoration-current', className)} title={url}>{text}</a>
    : <span className={cn(mono && 'mono', 'break-all', className)} title={url}>{text}</span>;
}

function StatusChip({ status, error }: { status: number | null; error?: string | null }) {
  const tone = statusTone(status);
  return (
    <span className={cn('mono inline-flex h-5 shrink-0 items-center gap-1.5 rounded-xs border px-1.5 text-2xs leading-none',
      tone === 'bad' ? 'border-transparent bg-critical-soft text-critical-ink' : tone === 'warn' ? 'border-transparent bg-medium-soft text-medium-ink' : 'border-line-strong text-ink-2')}>
      <span className="font-[560]">{status ?? '—'}</span><span className="font-sans">{statusMeaning(status, error)}</span>
    </span>
  );
}

function HttpRecords({ items, host }: { items: Http[]; host: string }) {
  // One row per requested address, listing every place that links to it.
  const groups = new Map<string, { e: Http; sources: Array<{ foundOn?: string; linkText?: string }> }>();
  for (const e of items) {
    const key = `${e.url}|${e.status}|${e.error ?? ''}`;
    const g = groups.get(key) ?? { e, sources: [] };
    if (e.foundOn || e.linkText) g.sources.push({ foundOn: e.foundOn, linkText: e.linkText });
    groups.set(key, g);
  }
  const rows = [...groups.values()];
  return (
    <Block kind="http" title={rows.length === 1 ? 'What the server answered' : `What the server answered (${rows.length} addresses)`}>
      <ul className="space-y-3">
        {rows.slice(0, 6).map(({ e, sources }) => (
          <li key={`${e.url}|${e.status}`} className="text-sm">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusChip status={e.status} error={e.error} />
              <PageLink url={e.url} host={host} className="text-xs" />
            </div>
            {e.error && <p className="diag mt-1 text-ink-3">{truncateMiddle(e.error, 160)}</p>}
            {sources.length > 0 && (
              <p className="mt-1 text-xs text-ink-3">
                Linked from{' '}
                {dedupeSources(sources).slice(0, 5).map((s, i, arr) => (
                  <span key={i}>
                    <span className={cn('text-ink-2', !isHomeLabel(pageLabel(s.foundOn, host)) && 'mono')}>{truncateMiddle(pageLabel(s.foundOn, host) || '?', 40)}</span>
                    {s.linkText && <span className="text-ink-2"> (“{truncateMiddle(s.linkText, 60)}”)</span>}
                    {s.count > 1 && <span> ×{s.count}</span>}
                    {i < arr.length - 1 ? ', ' : ''}
                  </span>
                ))}
                {dedupeSources(sources).length > 5 && <span> and {dedupeSources(sources).length - 5} more</span>}
              </p>
            )}
          </li>
        ))}
      </ul>
      {rows.length > 6 && <p className="mt-2 text-xs text-ink-3">and {rows.length - 6} more addresses with the same problem</p>}
    </Block>
  );
}
function dedupeSources(s: Array<{ foundOn?: string; linkText?: string }>) {
  const m = new Map<string, { foundOn?: string; linkText?: string; count: number }>();
  for (const x of s) { const k = `${x.foundOn}|${x.linkText}`; const v = m.get(k); if (v) v.count++; else m.set(k, { ...x, count: 1 }); }
  return [...m.values()];
}

function ComparisonRecord({ e, host }: { e: Comparison; host: string }) {
  return (
    <Block kind="comparison" title={<>Conflicting values: <span className="text-ink">{e.label}</span></>}>
      <ol className="fl-compare">
        {e.values.slice(0, 6).map((v, i) => (
          <li key={i} className="grid grid-cols-[1.5rem_1fr] gap-x-2 border-b border-line py-2 last:border-b-0">
            <span className="mono pt-0.5 text-2xs text-ink-3" aria-hidden="true">{String.fromCharCode(65 + i)}</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2"><span className="mono text-sm font-[560] text-ink">{truncateMiddle(v.value, 120)}</span><span className="text-xs text-ink-3">on <PageLink url={v.sourceUrl} host={host} className="text-xs" /></span></p>
              {v.context && <p className="fl-quote mt-1.5 text-xs text-ink-2">{truncateMiddle(v.context, 280)}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Block>
  );
}

function MetricRecord({ e, host }: { e: Metric; host: string }) {
  const max = Math.max(e.value, e.threshold ?? 0) * 1.2 || 1;
  const over = e.threshold !== undefined && e.value > e.threshold;
  return (
    <Block kind="metric" title={e.label}>
      <div className="flex items-baseline justify-between gap-3">
        <span className={cn('numeral text-xl', over ? 'text-critical-ink' : 'text-ink')}>{formatMetric(e.value, e.unit)}</span>
        {e.threshold !== undefined && <span className="text-xs text-ink-3">limit <span className="mono text-ink-2">{formatMetric(e.threshold, e.unit)}</span></span>}
      </div>
      <div className="relative mt-2 h-1.5" role="img" aria-label={`${formatMetric(e.value, e.unit)}${e.threshold !== undefined ? `, limit ${formatMetric(e.threshold, e.unit)}` : ''}`}>
        <div className="absolute inset-0 bg-surface-3" />
        <div className="absolute inset-y-0 left-0 bg-ink" style={{ width: `${(Math.min(e.value, e.threshold ?? e.value) / max) * 100}%` }} />
        {over && <div className="absolute inset-y-0 bg-critical" style={{ left: `${(e.threshold! / max) * 100}%`, width: `${((e.value - e.threshold!) / max) * 100}%` }} />}
        {e.threshold !== undefined && <div className="absolute -top-1 -bottom-1 w-px bg-ink" style={{ left: `${(e.threshold / max) * 100}%` }} />}
      </div>
      {e.pageUrl && <p className="mt-2 text-xs text-ink-3">Measured on <PageLink url={e.pageUrl} host={host} className="text-xs" /> in one lab visit</p>}
    </Block>
  );
}

function ConsoleRecord({ e, host }: { e: Console; host: string }) {
  return (
    <Block kind="console" title={e.level === 'error' ? 'Error in the browser console' : 'Warning in the browser console'}>
      <pre className="mono overflow-x-auto whitespace-pre-wrap break-words rounded-sm bg-surface-2 p-2.5 text-xs text-ink">{truncateMiddle(e.message, 600)}</pre>
      <p className="mt-1.5 text-xs text-ink-3">On <PageLink url={e.pageUrl} host={host} className="text-xs" /></p>
    </Block>
  );
}

function ElementRecord({ e, host }: { e: Element; host: string }) {
  return (
    <Block kind="element" title="The element">
      {e.note && <p className="text-sm text-ink-2">{truncateMiddle(e.note, 400)}</p>}
      <p className="diag mt-1.5 break-all text-ink-3">{truncateMiddle(e.selector, 160)}</p>
      <p className="mt-1 text-xs text-ink-3">On <PageLink url={e.pageUrl} host={host} className="text-xs" /></p>
    </Block>
  );
}

function TextRecord({ e, host }: { e: Text; host: string }) {
  const urlLike = /^https?:\/\//i.test(e.value.trim());
  return (
    <Block kind="text" title={e.label}>
      {urlLike ? <PageLink url={e.value.trim()} host={host} className="text-sm" /> : <p className="fl-quote text-sm text-ink">{truncateMiddle(e.value, 400)}</p>}
      {e.sourceUrl && !urlLike && <p className="mt-1.5 text-xs text-ink-3">On <PageLink url={e.sourceUrl} host={host} className="text-xs" /></p>}
    </Block>
  );
}

export function EvidenceRecords({ evidence, host }: { evidence: Evidence[]; host: string }) {
  const http = evidence.filter((e): e is Http => e.kind === 'http');
  const rest = evidence.filter((e) => e.kind !== 'http' && e.kind !== 'screenshot');
  if (!http.length && !rest.length) return null;
  return (
    <div className="space-y-4">
      {http.length > 0 && <HttpRecords items={http} host={host} />}
      {rest.slice(0, 8).map((e, i) => {
        switch (e.kind) {
          case 'comparison': return <ComparisonRecord key={i} e={e} host={host} />;
          case 'metric': return <MetricRecord key={i} e={e} host={host} />;
          case 'console': return <ConsoleRecord key={i} e={e} host={host} />;
          case 'element': return <ElementRecord key={i} e={e} host={host} />;
          case 'text': return <TextRecord key={i} e={e} host={host} />;
          default: return null;
        }
      })}
      {rest.length > 8 && <p className="text-xs text-ink-3">and {rest.length - 8} more records</p>}
    </div>
  );
}
