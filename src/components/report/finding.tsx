/**
 * One finding as a report entry: severity, certainty, what a customer experiences, what we found, what to do,
 * how to check it yourself, and the evidence (screenshots in the inspector, records below). Server component;
 * the inspector is the only client island. Reusable by the dashboard (pass access.token = null).
 */
import type { ReactNode } from 'react';
import { CATEGORY_ICON } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import type { Category } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { ArtifactInfo, ReportAccess, ReportFinding, ReportPage } from '@/server/report/types';
import { EvidenceInspector } from './evidence/inspector';
import { EvidenceRecords, PageLink } from './evidence/records';
import { shotsForFinding } from './evidence/shots';
import { categoryLabel, DIFFICULTY_HINT, DIFFICULTY_LABEL, pageLabel, shortUrl, viewportWords } from './format';

export const findingAnchor = (f: Pick<ReportFinding, 'position'>) => `finding-${f.position}`;
export const pad2 = (n: number) => String(n).padStart(2, '0');

export function FindingEntry({ finding: f, host, pages, artifacts, access, print = false }: { finding: ReportFinding; host: string; pages: ReportPage[]; artifacts: Record<string, ArtifactInfo>; access: ReportAccess; print?: boolean }) {
  const Icon = CATEGORY_ICON[f.category as Category];
  const shots = shotsForFinding(f, pages, artifacts);
  const path = pageLabel(f.pageUrl, host) || host;
  const hasRecords = f.evidence.some((e) => e.kind !== 'screenshot');
  const vp = viewportWords(f.viewport);
  return (
    <article id={findingAnchor(f)} aria-labelledby={`${findingAnchor(f)}-t`} className="fl-finding scroll-mt-6 border-t border-line-strong py-8 md:py-10" data-severity={f.severity} data-confidence={f.confidence}>
      <header className="fl-finding-head grid grid-cols-1 md:grid-cols-[4rem_1fr] md:gap-x-6">
        <span className="numeral hidden pt-0.5 text-3xl leading-none text-ink-3 md:block" aria-hidden="true">{pad2(f.position)}</span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="numeral mr-1 text-2xl leading-none text-ink-3 md:hidden" aria-hidden="true">{pad2(f.position)}</span>
            <SeverityBadge severity={f.severity} />
            <ConfidenceBadge confidence={f.confidence} />
            <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">{Icon && <Icon size={14} className="text-ink-3" />}{categoryLabel(f.category)}</span>
          </div>
          <h3 id={`${findingAnchor(f)}-t`} className="title mt-3 max-w-[34em] text-balance text-lg leading-snug text-ink md:text-xl md:leading-tight">
            <span className="sr-only">Problem {f.position}: </span>{f.title}
          </h3>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
            <span>On <PageLink url={f.pageUrl} host={host} className="text-xs" /></span>
            {vp && <><span aria-hidden="true">·</span><span>{vp}</span></>}
            {f.affectedCount > 1 && <><span aria-hidden="true">·</span><span>{f.affectedCount} places affected</span></>}
            <span aria-hidden="true">·</span><span>{DIFFICULTY_LABEL[f.difficulty]}</span>
          </p>
        </div>
      </header>

      <div className={cn('mt-6 grid gap-x-10 gap-y-8 md:ml-[5.5rem]', shots.length || hasRecords ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : '')}>
        <div className="min-w-0 space-y-5">
          <Part title="What a customer experiences"><p className="text-md leading-relaxed text-ink">{f.impact}</p></Part>
          <Part title="What we found"><p className="text-sm leading-relaxed text-ink-2">{f.explanation}</p></Part>
          <Part title="What to do">
            <p className="text-sm leading-relaxed text-ink-2">{f.recommendation}</p>
            <p className="mt-1.5 text-xs text-ink-3">{DIFFICULTY_LABEL[f.difficulty]}: {DIFFICULTY_HINT[f.difficulty]}</p>
          </Part>
          {f.reproSteps.length > 0 && (
            <Part title="Check it yourself">
              <ol className="space-y-1.5">
                {f.reproSteps.map((s, i) => (
                  <li key={i} className="grid grid-cols-[1.5rem_1fr] text-sm text-ink-2">
                    <span className="diag pt-0.5 text-ink-3">{i + 1}.</span><span className="min-w-0 break-words">{s}</span>
                  </li>
                ))}
              </ol>
            </Part>
          )}
          {f.confidence === 'suspected' && (
            <p className="border-l-2 border-dashed border-line-strong pl-3 text-xs text-ink-2">
              Suspected: a strong signal, not a certainty. We never press buttons or submit forms on a public scan, so please confirm it yourself.
            </p>
          )}
        </div>
        {(shots.length > 0 || hasRecords) && (
          <div className="min-w-0 space-y-5">
            {shots.length > 0 && <EvidenceInspector shots={shots} srcBase={{ token: access.token }} path={path} title={f.title} print={print} />}
            <EvidenceRecords evidence={f.evidence} host={host} />
          </div>
        )}
      </div>
    </article>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="text-xs font-semibold text-ink-3">{title}</h4>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}
