import { collectSite } from './collect';
import { analyzeSite } from './analyze';
import type { AnalysisResult, ScanHooks, ScanLimits, ScanTarget, SiteSnapshot } from './types';

export * from './types';
export { collectSite, analyzeSite };

/** Full scan: real-browser collection followed by deterministic analysis. */
export async function runScan(target: ScanTarget, limits: ScanLimits, hooks: ScanHooks): Promise<{ snapshot: SiteSnapshot; analysis: AnalysisResult }> {
  const snapshot = await collectSite(target, limits, hooks);
  const analysis = analyzeSite(snapshot);
  return { snapshot, analysis };
}
