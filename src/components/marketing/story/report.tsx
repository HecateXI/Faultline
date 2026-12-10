import { CATEGORY_ICON } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import { ScoreDial } from '@/components/ui/score';
import { CATEGORY_LABELS } from '@/engine/types';
import { cn } from '@/lib/cn';
import { DIFFICULTY_LABEL, EXAMPLE, RANKED } from '@/components/marketing/demo/example';

/**
 * The example report (Act 4): ranked fix list built from the real UI primitives. Plain server markup with no
 * focusable elements, so it can sit invisible in the stage until the reconstruction reaches it.
 */
export function ExampleReport({ className, panelClassName }: { className?: string; panelClassName?: string }) {
  const counts = RANKED.reduce<Record<string, number>>((a, p) => ({ ...a, [p.severity]: (a[p.severity] ?? 0) + 1 }), {});
  const summary = (['critical', 'high', 'medium', 'low'] as const).filter((s) => counts[s]).map((s) => `${counts[s]} ${s}`).join(', ');
  return (
    <div className={className} data-report>
      <div className={cn('w-full rounded-lg border border-line-strong bg-surface', panelClassName)} data-report-panel>
        <div className="flex items-center gap-5 border-b border-line px-5 py-4 sm:px-6" data-report-head>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-[560] text-ink-3">{EXAMPLE.label}</p>
            <p className="title mt-1 text-xl leading-tight text-ink sm:text-2xl">What to fix first</p>
            <p className="diag mt-1.5 truncate">{EXAMPLE.host} · phone and desktop · {RANKED.length} problems: {summary}</p>
          </div>
          <ScoreDial score={EXAMPLE.score} size={84} label="Example health score" />
        </div>
        <ol className="divide-y divide-line">
          {RANKED.map((p) => {
            const Icon = CATEGORY_ICON[p.category];
            return (
              <li key={p.id} data-row={p.id} className="grid grid-cols-[1.75rem_1fr] gap-x-3 px-5 py-3.5 sm:grid-cols-[2rem_1fr_auto] sm:px-6">
                <span className="diag pt-0.5 text-ink-3">{String(p.rank).padStart(2, '0')}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span data-row-sev={p.id}><SeverityBadge severity={p.severity} /></span>
                    <h3 className="text-base font-[600] leading-snug text-ink">{p.title}</h3>
                  </div>
                  <dl className="mt-1.5 grid gap-x-5 gap-y-1 text-sm leading-[1.4rem] text-ink-2 md:grid-cols-2" data-row-body>
                    <div><dt className="sr-only">What a customer experiences</dt><dd>{p.impact}</dd></div>
                    <div><dt className="sr-only">What to do</dt><dd className="text-ink"><span aria-hidden="true" className="text-ink-3">Fix: </span>{p.recommendation}</dd></div>
                  </dl>
                </div>
                <div className="col-start-2 mt-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:mt-0 sm:flex-col sm:items-end sm:gap-1.5">
                  <ConfidenceBadge confidence={p.confidence} />
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-3"><Icon size={14} aria-hidden="true" />{CATEGORY_LABELS[p.category]}</span>
                  <span className="text-xs text-ink-3">{DIFFICULTY_LABEL[p.difficulty]}</span>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
