import { CATEGORY_WEIGHTS, CHECK_CATALOG, CHECK_KEYS, type CheckKey } from '@/engine/analyze/catalog';
import { checkDeduction, computeScore, SCORING, SEVERITY_POINTS } from '@/engine/analyze/scoring';
import { CATEGORY_LABELS, type Category, type CheckResult, type CheckStatus, type Severity } from '@/engine/types';
import { CAPABILITIES } from '../capabilities';

/**
 * Data for /product, computed on the server from the engine's own catalogue and scoring code so the page can
 * never drift from what the scanner does. Pure: no I/O.
 */

/* ------------------------------------------------------------------ category map */

export interface MapCheck { key: string; title: string; weight: number; description: string; howTested: string; limitations: string }
export interface MapCategory { id: Category; label: string; weight: number; question: string; checks: MapCheck[] }

/** The eight categories, heaviest first, with every check the scanner runs in each. */
export function categoryMap(): MapCategory[] {
  const ids = (Object.keys(CATEGORY_WEIGHTS) as Category[]).sort((a, b) => CATEGORY_WEIGHTS[b] - CATEGORY_WEIGHTS[a]);
  return ids.map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    weight: CATEGORY_WEIGHTS[id],
    question: CAPABILITIES.find((c) => c.category === id)?.question ?? '',
    checks: CHECK_KEYS.filter((k) => CHECK_CATALOG[k].category === id).map((k) => {
      const c = CHECK_CATALOG[k];
      return { key: k, title: c.title, weight: c.weight, description: c.description, howTested: c.howTested, limitations: c.limitations };
    }),
  }));
}

export const CHECK_COUNT = CHECK_KEYS.length;
export const CATEGORY_COUNT = Object.keys(CATEGORY_WEIGHTS).length;

/* ------------------------------------------------------------------ worked score example */

/**
 * A fictional site, scored by the real computeScore(). Only the checks that matter for the story fail; the
 * rest pass. forms_submission is untested, as it always is in a public scan.
 */
type Outcome = { status: CheckStatus; severity?: Severity; confirmed?: boolean };
const OUTCOMES: Partial<Record<CheckKey, Outcome>> = {
  'journeys.primary_cta_works': { status: 'failed', severity: 'critical', confirmed: true },
  'journeys.form_integrity': { status: 'suspected', severity: 'medium' },
  'journeys.forms_submission': { status: 'untested' },
  'links.internal_broken': { status: 'failed', severity: 'high', confirmed: true },
  'consistency.opening_hours': { status: 'suspected', severity: 'high' },
  'performance.page_load': { status: 'failed', severity: 'medium', confirmed: true },
  'a11y.contrast': { status: 'failed', severity: 'low', confirmed: true },
};

/** Plain-language reading of each failed check in the example (what the fictional scan "saw"). */
const EXAMPLE_NOTE: Partial<Record<CheckKey, string>> = {
  'journeys.primary_cta_works': '“Request a quote” leads to a page that does not exist',
  'journeys.form_integrity': 'The quote form shows no send button at phone size',
  'links.internal_broken': 'Two menu links lead to missing pages',
  'consistency.opening_hours': 'Saturday hours differ between two pages',
  'performance.page_load': 'The home page takes long to show its main content on a phone',
  'a11y.contrast': 'Light grey footer text on white',
};

export interface LedgerDeduction { key: string; title: string; note: string; status: CheckStatus; severity: Severity; confirmed: boolean; weight: number; raw: number; points: number }
export interface LedgerRow { id: Category; label: string; weight: number; score: number | null; deductions: LedgerDeduction[]; tested: number; untested: number }
export interface Ledger { rows: LedgerRow[]; average: number; score: number; cap: number | null; capReason: string | null; weightedSum: number; weightTotal: number; tested: number; untested: number }

export function scoreExample(): Ledger {
  const checks: CheckResult[] = CHECK_KEYS.map((k) => {
    const c = CHECK_CATALOG[k];
    const o = OUTCOMES[k] ?? { status: 'passed' as CheckStatus };
    const details = o.severity ? { worstSeverity: o.severity, ...(o.confirmed ? { worstConfirmedSeverity: o.severity } : {}) } : undefined;
    return { key: k, category: c.category, title: c.title, status: o.status, summary: '', weight: c.weight, details };
  });
  const result = computeScore(checks);
  const order = (Object.keys(CATEGORY_WEIGHTS) as Category[]).sort((a, b) => CATEGORY_WEIGHTS[b] - CATEGORY_WEIGHTS[a]);
  const rows: LedgerRow[] = order.map((id) => {
    const cat = result.categories.find((c) => c.category === id)!;
    return {
      id, label: cat.label, weight: cat.weight, score: cat.score,
      tested: cat.counts.passed + cat.counts.failed + cat.counts.suspected,
      untested: cat.counts.untested,
      deductions: cat.deductions.map((d) => {
        const key = d.checkKey as CheckKey;
        const o = OUTCOMES[key]!;
        const weight = CHECK_CATALOG[key].weight;
        return {
          key, title: d.title, note: EXAMPLE_NOTE[key] ?? '', status: d.status, severity: o.severity!, confirmed: !!o.confirmed, weight,
          raw: (SEVERITY_POINTS[o.severity!] * weight) / SCORING.referenceWeight,
          points: checkDeduction({ status: d.status, weight }, o.severity!),
        };
      }),
    };
  });
  const scored = rows.filter((r) => r.score !== null);
  const weightTotal = scored.reduce((n, r) => n + r.weight, 0);
  const weightedSum = scored.reduce((n, r) => n + (r.score as number) * r.weight, 0);
  const average = Math.round(weightedSum / weightTotal);
  const score = result.score ?? average;
  const confirmedCritical = rows.some((r) => r.deductions.some((d) => d.confirmed && d.severity === 'critical'));
  const confirmedHigh = rows.some((r) => r.deductions.some((d) => d.confirmed && d.severity === 'high'));
  const cap = score < average ? (confirmedCritical ? SCORING.capConfirmedCritical : confirmedHigh ? SCORING.capConfirmedHigh : null) : null;
  return {
    rows, average, score, cap,
    capReason: cap === null ? null : confirmedCritical ? 'a confirmed critical problem exists' : 'a confirmed high-severity problem exists',
    weightedSum, weightTotal, tested: result.testedChecks, untested: result.untestedChecks,
  };
}

export const SCORE_RULES = {
  points: SEVERITY_POINTS,
  referenceWeight: SCORING.referenceWeight,
  maxPerCheck: SCORING.maxPerCheck,
  suspectedFactor: SCORING.suspectedFactor,
  minCategories: SCORING.minCategories,
  minTestedChecks: SCORING.minTestedChecks,
  capCritical: SCORING.capConfirmedCritical,
  capHigh: SCORING.capConfirmedHigh,
};
