/**
 * Executive summary of a completed scan, generated deterministically from the stored data (no AI, no
 * invented figures). Every number below is counted from the findings, checks and pages of this scan.
 * Pure: safe to import anywhere (tests, server and client components).
 */
import type { Severity } from '@/engine/types';
import type { ReportCheck, ReportData, ReportFinding } from './types';

export interface ExecutiveSummary {
  /** One short line next to the score. */
  headline: string;
  /** Two to four plain-language paragraphs. */
  paragraphs: string[];
}

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function severityCounts(findings: Pick<ReportFinding, 'severity'>[]): Record<Severity, number> {
  const c: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) c[f.severity]++;
  return c;
}

export interface CheckTally { passed: number; failed: number; suspected: number; untested: number; notApplicable: number; tested: number }
export function tallyChecks(checks: Pick<ReportCheck, 'status'>[]): CheckTally {
  const t = { passed: 0, failed: 0, suspected: 0, untested: 0, notApplicable: 0, tested: 0 };
  for (const c of checks) {
    if (c.status === 'passed') t.passed++;
    else if (c.status === 'failed') t.failed++;
    else if (c.status === 'suspected') t.suspected++;
    else if (c.status === 'untested') t.untested++;
    else t.notApplicable++;
  }
  t.tested = t.passed + t.failed + t.suspected;
  return t;
}

const firstSentence = (s: string): string => {
  const m = /^(.+?[.!?])(\s|$)/.exec(s.trim());
  return (m ? m[1] : s.trim()).slice(0, 280);
};
const withPeriod = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

export function viewportPhrase(viewports: string[] | undefined): string {
  const v = viewports?.length ? viewports : ['desktop', 'mobile'];
  const words = v.map((x) => (x === 'mobile' ? 'a phone-sized screen' : x === 'desktop' ? 'a desktop screen' : x));
  return listJoin(words);
}

export function summarize(data: Pick<ReportData, 'scan' | 'findings' | 'checks' | 'pages'>, opts: { dateLabel?: string } = {}): ExecutiveSummary {
  const { scan, findings, checks, pages } = data;
  const host = scan.hostname;
  const pagesVisited = pages.length || scan.stats.pagesVisited || 0;
  const tally = tallyChecks(checks);
  const sev = severityCounts(findings);
  const confirmed = findings.filter((f) => f.confidence === 'confirmed').length;
  const suspected = findings.length - confirmed;
  const top = findings[0];

  const did = `${opts.dateLabel ? `On ${opts.dateLabel}, we` : 'We'} visited ${plural(pagesVisited, 'page')} of ${host} the way a customer would, on ${viewportPhrase(scan.limits.viewports)}. We only looked: no forms were submitted and nothing was booked or bought.`;

  if (findings.length === 0) {
    const headline = scan.score === null
      ? 'Too little could be tested for a score.'
      : 'No problems found in the checks we could run.';
    const coverage = tally.tested
      ? `${plural(tally.passed, 'check')} passed.${tally.untested ? ` ${plural(tally.untested, 'check')} could not be tested and ${tally.untested === 1 ? 'is' : 'are'} not counted as a pass or a fail.` : ''}`
      : 'None of the checks could be completed, so there is no score.';
    return { headline, paragraphs: [did, `${coverage} A clean result covers only what one passive visit can see; the limitations below say what that leaves out.`] };
  }

  const sevParts = SEVERITIES.filter((s) => sev[s] > 0).map((s) => `${sev[s]} ${s}`);
  const found = `We found ${plural(findings.length, 'problem')}${sevParts.length ? ` (${listJoin(sevParts)} severity)` : ''}. ${
    suspected === 0 ? `${findings.length === 1 ? 'It is' : 'All are'} confirmed with evidence from this visit.`
    : confirmed === 0 ? `${findings.length === 1 ? 'It is' : 'All are'} suspected: strong signals that need a quick look from you.`
    : `${confirmed} ${confirmed === 1 ? 'is' : 'are'} confirmed with evidence; ${suspected} ${suspected === 1 ? 'is' : 'are'} suspected and need${suspected === 1 ? 's' : ''} a quick look from you.`}`;
  const urgent = top ? `Start with this one: ${withPeriod(top.title)} ${firstSentence(top.impact)}` : '';
  const coverage = tally.tested
    ? `${tally.passed} of ${plural(tally.tested, 'check')} we could run passed.${tally.untested ? ` ${plural(tally.untested, 'check')} could not be tested and ${tally.untested === 1 ? 'is' : 'are'} left out of the score.` : ''}`
    : '';

  const headline = sev.critical
    ? `${plural(findings.length, 'problem')} found, ${sev.critical} critical.`
    : `${plural(findings.length, 'problem')} found.`;
  return { headline, paragraphs: [did, found, urgent, coverage].filter(Boolean) };
}
