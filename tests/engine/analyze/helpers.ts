import { expect } from 'vitest';
import type { AnalysisResult, CheckResult, RankedFinding, SiteSnapshot } from '@/engine/types';
import { analyzeSite, CHECK_KEYS } from '@/engine/analyze';

/** Invariants every analysis must satisfy, whatever the snapshot. */
export function assertInvariants(r: AnalysisResult, opts: { allKeys?: boolean } = { allKeys: true }) {
  if (opts.allKeys !== false) {
    expect(r.checks.map((c) => c.key)).toEqual(CHECK_KEYS); // every catalogue key exactly once, in order
  }
  const byKey = new Map(r.checks.map((c) => [c.key, c]));
  r.findings.forEach((f, i) => {
    expect(f.rank).toBe(i);
    expect(f.fingerprint).toMatch(/^[0-9a-f]{24}$/);
    expect(f.evidence.length).toBeGreaterThan(0);
    expect(f.reproSteps.length).toBeGreaterThan(0);
    expect(f.affectedCount).toBeGreaterThanOrEqual(1);
    expect(f.title.length).toBeGreaterThan(5);
    // Impact describes potential impact in words: never a number, percentage or amount of money.
    expect(f.impact).not.toMatch(/\d|€|\$|£/);
    const check = byKey.get(f.checkKey);
    expect(check, `check for ${f.checkKey}`).toBeDefined();
    expect(['failed', 'suspected']).toContain(check!.status);
    expect(f.category).toBe(check!.category);
  });
  expect(new Set(r.findings.map((f) => f.fingerprint)).size).toBe(r.findings.length);
}

export function analyze(s: SiteSnapshot): AnalysisResult {
  const r = analyzeSite(s);
  assertInvariants(r, { allKeys: !s.blocked });
  return r;
}
export const check = (r: AnalysisResult, key: string): CheckResult => {
  const c = r.checks.find((x) => x.key === key);
  if (!c) throw new Error(`no check ${key}`);
  return c;
};
export const findingsOf = (r: AnalysisResult, key: string): RankedFinding[] => r.findings.filter((f) => f.checkKey === key);
export const only = (r: AnalysisResult, key: string): RankedFinding => {
  const fs = findingsOf(r, key);
  expect(fs, `exactly one finding for ${key}; got ${fs.map((f) => f.title).join(' | ')}`).toHaveLength(1);
  return fs[0]!;
};
export const kinds = (f: RankedFinding) => f.evidence.map((e) => e.kind);
