import { cn } from '@/lib/cn';

export interface TraceStep { label: string; path: string; note: string; state: 'ok' | 'fault' | 'unreached' }

export const DEFAULT_TRACE: TraceStep[] = [
  { label: 'Home', path: '/', note: 'Loaded · 200', state: 'ok' },
  { label: 'Services', path: '/treatments', note: 'Loaded · 200', state: 'ok' },
  { label: 'Contact', path: '/contact', note: '"Book now" is covered', state: 'fault' },
  { label: 'Booking form', path: '/book', note: 'Seen, never submitted', state: 'unreached' },
];

/**
 * A customer's path drawn as a level trace that slips where it breaks (the Faultline motif).
 * Horizontal from `sm`, vertical on phones. Steps after the fault are dashed: not reached is not the same as passed.
 */
export function JourneyTrace({ steps = DEFAULT_TRACE, title = 'Journey trace', caption, className }: { steps?: TraceStep[]; title?: string; caption?: string; className?: string }) {
  const n = steps.length;
  const fault = Math.max(0, steps.findIndex((s) => s.state === 'fault'));
  const cx = (i: number) => ((i + 0.5) / n) * 1000;
  const slipStart = cx(fault) + (1000 / n) * 0.5 - 14;
  const summary = steps.map((s, i) => `${i + 1}. ${s.label}: ${s.note}`).join('. ');
  return (
    <figure className={cn('rounded-lg border border-line bg-surface', className)}>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2.5">
        <span className="eyebrow">{title}</span>
        {caption && <span className="mono text-2xs text-ink-3">{caption}</span>}
      </figcaption>
      <p className="sr-only">{summary}</p>

      {/* Horizontal */}
      <div className="hidden px-2 pb-5 pt-6 sm:block" aria-hidden="true">
        <div className="relative h-[44px]">
          <svg viewBox="0 0 1000 44" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <path d={`M0 12H${slipStart}`} fill="none" strokeWidth="1.5" className="stroke-ink" />
            <path d={`M${slipStart} 12L${slipStart + 28} 32`} fill="none" strokeWidth="1.5" className="stroke-critical" />
            <path d={`M${slipStart + 28} 32H1000`} fill="none" strokeWidth="1.5" strokeDasharray="5 5" className="stroke-line-strong" />
          </svg>
          {steps.map((s, i) => (
            <span key={s.path} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${(cx(i) / 1000) * 100}%`, top: i > fault ? 32 : 12 }}>
              <Node state={s.state} />
            </span>
          ))}
          <span className="mono absolute -translate-x-1/2 whitespace-nowrap text-2xs font-medium uppercase tracking-[0.08em] text-critical-ink" style={{ left: `${((slipStart + 14) / 1000) * 100}%`, top: -14 }}>breaks here</span>
        </div>
        <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {steps.map((s, i) => (
            <li key={s.path} className="px-2 text-center">
              <p className={cn('text-sm font-medium', s.state === 'unreached' ? 'text-ink-3' : 'text-ink')}><span className="mono mr-1.5 text-2xs font-normal text-ink-3">{String(i + 1).padStart(2, '0')}</span>{s.label}</p>
              <p className="mono mt-0.5 truncate text-2xs text-ink-3">{s.path}</p>
              <p className={cn('mt-1.5 text-xs leading-[1.125rem]', s.state === 'fault' ? 'text-critical-ink' : 'text-ink-2')}>{s.note}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* Vertical (phones) */}
      <ol className="px-4 py-4 sm:hidden" aria-hidden="true">
        {steps.map((s, i) => (
          <li key={s.path} className="relative flex gap-3.5 pb-5 last:pb-0">
            {i < n - 1 && (
              <span className={cn('absolute bottom-0 top-3 w-px', i >= fault ? 'left-[11px] border-l border-dashed border-line-strong' : 'left-[5px] bg-ink')} />
            )}
            {i === fault && <span className="absolute left-[5px] top-3 h-px w-[7px] bg-critical" />}
            <span className={cn('relative mt-[3px] shrink-0', i > fault && 'ml-[6px]')}><Node state={s.state} /></span>
            <div className="min-w-0 flex-1">
              <p className={cn('flex items-baseline justify-between gap-3 text-sm font-medium', s.state === 'unreached' ? 'text-ink-3' : 'text-ink')}>
                <span>{s.label}</span><span className="mono truncate text-2xs font-normal text-ink-3">{s.path}</span>
              </p>
              <p className={cn('mt-0.5 text-xs leading-[1.125rem]', s.state === 'fault' ? 'text-critical-ink' : 'text-ink-2')}>{s.note}{s.state === 'fault' && ' — the journey breaks here'}</p>
            </div>
          </li>
        ))}
      </ol>
    </figure>
  );
}

function Node({ state }: { state: TraceStep['state'] }) {
  if (state === 'fault') return <span className="block size-[11px] rotate-45 border-2 border-critical bg-surface" />;
  if (state === 'unreached') return <span className="block size-[11px] rounded-full border border-dashed border-ink-3 bg-surface" />;
  return <span className="block size-[11px] rounded-full border-2 border-ink bg-ink" />;
}
