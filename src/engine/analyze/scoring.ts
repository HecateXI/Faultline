/**
 * Transparent scoring. Every point deducted is traceable to one stored check (ScoreBreakdown.deductions),
 * untested / not-applicable checks never move a score, and the method text says exactly how it works.
 * Pure: no Node or browser imports, so the UI can import it to explain a score.
 */
import { CATEGORY_LABELS, type Category, type CategoryScore, type CheckResult, type CheckStatus, type FindingDraft, type ScoreBreakdown, type Severity } from '../types';
import { CATEGORY_ORDER, CATEGORY_WEIGHTS } from './catalog';

/** Points deducted for a failed check, by the worst severity among its findings, for a check of weight 3. */
export const SEVERITY_POINTS: Record<Severity, number> = { critical: 40, high: 25, medium: 12, low: 5 };
export const SCORING = {
  /** A check of weight w deducts SEVERITY_POINTS × w / REFERENCE_WEIGHT. */
  referenceWeight: 3,
  /** No single check can take more than this from its category. */
  maxPerCheck: 50,
  /** Suspected checks deduct this share of the failed amount. */
  suspectedFactor: 0.5,
  /** Severity assumed for a failed/suspected check that has no finding attached (should not happen). */
  fallbackSeverity: 'medium' as Severity,
  minCategories: 3,
  minTestedChecks: 6,
  capConfirmedCritical: 59,
  capConfirmedHigh: 79,
} as const;

const SEV_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const TESTED: CheckStatus[] = ['passed', 'failed', 'suspected'];

/**
 * Points a check deducts. A suspected check deducts half its worst problem. A failed check deducts its worst
 * CONFIRMED problem in full, or half its worst suspected problem when that is more: a heuristic signal never weighs
 * as much as a confirmed fault just because the same check also confirmed something smaller. When the worst
 * confirmed severity is not known (older stored checks), the worst severity counts in full.
 */
export function checkDeduction(check: Pick<CheckResult, 'status' | 'weight'>, worstSeverity: Severity | null, worstConfirmedSeverity?: Severity | null): number {
  if (check.status !== 'failed' && check.status !== 'suspected') return 0;
  const points = (sev: Severity) => Math.min(SCORING.maxPerCheck, (SEVERITY_POINTS[sev] * Math.max(1, check.weight)) / SCORING.referenceWeight);
  const sev = worstSeverity ?? worstConfirmedSeverity ?? SCORING.fallbackSeverity;
  if (check.status === 'suspected') return Math.round(points(sev) * SCORING.suspectedFactor);
  if (!worstConfirmedSeverity) return Math.round(points(sev));
  return Math.round(Math.max(points(worstConfirmedSeverity), points(sev) * SCORING.suspectedFactor));
}

export const SCORE_METHOD = [
  'Each category starts at 100. Every failed check deducts points by the most severe confirmed problem it found',
  `(critical ${SEVERITY_POINTS.critical}, high ${SEVERITY_POINTS.high}, medium ${SEVERITY_POINTS.medium}, low ${SEVERITY_POINTS.low}),`,
  `scaled by the check's weight (weight ÷ ${SCORING.referenceWeight}) and capped at ${SCORING.maxPerCheck} points per check;`,
  'a suspected problem (a strong signal that needs a human look) counts for half, and a check deducts whichever is larger.',
  'Category scores never go below 0.',
  'Checks we could not test, and checks that do not apply, never add or remove points; a category with nothing tested has no score.',
  'The overall score is the average of the category scores, weighted journeys 22, availability 18, links & buttons 15, mobile 15,',
  'errors 10, business information 8, speed 7, accessibility 5 (categories without a score are left out).',
  `There is no overall score when fewer than ${SCORING.minCategories} categories or fewer than ${SCORING.minTestedChecks} checks could be tested.`,
  `Finally, the overall score is capped at ${SCORING.capConfirmedCritical} when any confirmed critical problem exists,`,
  `and at ${SCORING.capConfirmedHigh} when any confirmed high-severity problem exists.`,
].join(' ');

const isSeverity = (v: unknown): v is Severity => typeof v === 'string' && Object.prototype.hasOwnProperty.call(SEV_ORDER, v);
const worse = (a: Severity | undefined, b: Severity | undefined): Severity | undefined => (!a ? b : !b ? a : SEV_ORDER[a] <= SEV_ORDER[b] ? a : b);

/**
 * Score breakdown from the stored checks. The worst severity of each check, and of its confirmed findings
 * (for the caps), is taken from `findings` and from the check's own details (`worstSeverity`,
 * `worstConfirmedSeverity`, written by analyzeSite), so a stored report can be re-scored from its checks
 * alone: computeScore(result.checks) equals result.score. A failed check with neither counts as medium.
 */
export function computeScore(checks: CheckResult[], findings: FindingDraft[] = []): ScoreBreakdown {
  const worstByKey = new Map<string, Severity>();
  const worstConfirmedByKey = new Map<string, Severity>();
  let worstConfirmed: Severity | undefined;
  for (const f of findings) {
    worstByKey.set(f.checkKey, worse(worstByKey.get(f.checkKey), f.severity)!);
    if (f.confidence === 'confirmed') {
      worstConfirmed = worse(worstConfirmed, f.severity);
      worstConfirmedByKey.set(f.checkKey, worse(worstConfirmedByKey.get(f.checkKey), f.severity)!);
    }
  }
  for (const c of checks) {
    if (c.status !== 'failed' && c.status !== 'suspected') continue;
    const d = c.details ?? {};
    if (isSeverity(d.worstSeverity)) worstByKey.set(c.key, worse(worstByKey.get(c.key), d.worstSeverity)!);
    if (isSeverity(d.worstConfirmedSeverity)) {
      worstConfirmed = worse(worstConfirmed, d.worstConfirmedSeverity);
      worstConfirmedByKey.set(c.key, worse(worstConfirmedByKey.get(c.key), d.worstConfirmedSeverity)!);
    }
  }
  const categories: CategoryScore[] = CATEGORY_ORDER.map((category: Category) => {
    const mine = checks.filter((c) => c.category === category);
    const counts: Record<CheckStatus, number> = { passed: 0, failed: 0, suspected: 0, untested: 0, not_applicable: 0 };
    for (const c of mine) counts[c.status]++;
    const deductions = mine
      .map((c) => ({ checkKey: c.key, title: c.title, points: checkDeduction(c, worstByKey.get(c.key) ?? null, worstConfirmedByKey.get(c.key) ?? null), status: c.status }))
      .filter((d) => d.points > 0)
      .sort((a, b) => b.points - a.points || (a.checkKey < b.checkKey ? -1 : a.checkKey > b.checkKey ? 1 : 0));
    const tested = TESTED.reduce((n, s) => n + counts[s], 0);
    const score = tested === 0 ? null : Math.max(0, 100 - deductions.reduce((n, d) => n + d.points, 0));
    return { category, label: CATEGORY_LABELS[category], score, weight: CATEGORY_WEIGHTS[category], counts, deductions };
  });
  const testedChecks = checks.filter((c) => TESTED.includes(c.status)).length;
  const untestedChecks = checks.filter((c) => c.status === 'untested').length;
  const scored = categories.filter((c) => c.score !== null);
  let score: number | null = null;
  if (scored.length >= SCORING.minCategories && testedChecks >= SCORING.minTestedChecks) {
    const wsum = scored.reduce((n, c) => n + c.weight, 0);
    score = Math.round(scored.reduce((n, c) => n + (c.score as number) * c.weight, 0) / wsum);
    if (worstConfirmed === 'critical') score = Math.min(score, SCORING.capConfirmedCritical);
    else if (worstConfirmed === 'high') score = Math.min(score, SCORING.capConfirmedHigh);
  }
  return { score, categories, testedChecks, untestedChecks, method: SCORE_METHOD };
}
