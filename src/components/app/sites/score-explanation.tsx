/**
 * The transparent score explanation for one scan, straight from the stored score_breakdown: each category's score,
 * its weight, how many checks passed / failed / were suspected / were not tested, and the points each check took
 * off. Untested checks are listed as excluded: they never count as a pass or a fail. Server component.
 */
import { CATEGORY_ICON, IconUntested } from '@/components/icons';
import { ScoreMeter } from '@/components/ui/score';
import type { Category, CategoryScore, ScoreBreakdown } from '@/engine/types';
import { cn } from '@/lib/cn';

const STATUS_WORD: Record<string, string> = { failed: 'failed', suspected: 'suspected', passed: 'passed', untested: 'not tested', not_applicable: 'did not apply' };

function counts(c: CategoryScore): string {
  const k = c.counts ?? {};
  const parts: string[] = [];
  if (k.passed) parts.push(`${k.passed} passed`);
  if (k.failed) parts.push(`${k.failed} failed`);
  if (k.suspected) parts.push(`${k.suspected} suspected`);
  if (k.untested) parts.push(`${k.untested} not tested`);
  return parts.join(' · ') || 'no checks';
}

export function ScoreExplanation({ breakdown }: { breakdown: ScoreBreakdown }) {
  const cats = [...breakdown.categories].sort((a, b) => (a.score === null ? 1 : 0) - (b.score === null ? 1 : 0) || (a.score ?? 0) - (b.score ?? 0));
  const totalWeight = cats.filter((c) => c.score !== null).reduce((n, c) => n + c.weight, 0);
  return (
    <div>
      <ul className="grid gap-x-10 border-t border-line md:grid-cols-2">
        {cats.map((c) => {
          const Icon = CATEGORY_ICON[c.category as Category];
          const share = c.score !== null && totalWeight > 0 ? Math.round((c.weight / totalWeight) * 100) : null;
          return (
            <li key={c.category} className="border-b border-line py-3">
              <ScoreMeter label={c.label} score={c.score} icon={Icon ? <Icon size={14} /> : undefined} />
              <p className="mt-1 flex flex-wrap gap-x-2 text-2xs text-ink-3">
                <span>{counts(c)}</span>
                {share !== null && <span>· {share}% of the overall score</span>}
                {c.score === null && <span>· left out of the score</span>}
              </p>
              {c.deductions.length > 0 && (
                <details className="app-disclosure group mt-1.5">
                  <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 text-xs text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
                    <span className="transition-transform duration-(--dur-quick) group-open:rotate-90" aria-hidden="true">›</span>
                    {c.deductions.length} {c.deductions.length === 1 ? 'check' : 'checks'} took points off
                  </summary>
                  <ul className="mt-1 space-y-1 pl-3.5">
                    {c.deductions.map((d) => (
                      <li key={d.checkKey} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-xs">
                        <span className="min-w-0 text-ink-2">{d.title} <span className={cn('text-2xs', d.status === 'suspected' ? 'text-medium-ink' : 'text-critical-ink')}>({STATUS_WORD[d.status] ?? d.status})</span></span>
                        <span className="tabular text-ink">−{Math.round(d.points * 10) / 10}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-4 grid gap-x-10 gap-y-3 text-xs text-ink-3 md:grid-cols-2">
        <p>{breakdown.method}</p>
        <p className="flex items-start gap-2">
          <IconUntested size={14} className="mt-px shrink-0 text-untested" />
          <span>{breakdown.testedChecks} checks counted, {breakdown.untestedChecks} could not be tested on this visit and are excluded. Missing data is never counted as a pass or a fail.</span>
        </p>
      </div>
    </div>
  );
}
