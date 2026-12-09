import type { ScanLimits } from '@/engine/types';

export type PlanId = 'free' | 'starter' | 'professional' | 'agency';

export interface PlanDefinition {
  id: PlanId; name: string;
  /** Provisional list price in EUR per month (not yet validated; see docs/BUSINESS_STRATEGY.md). */
  priceEur: number;
  maxSites: number; scansPerMonth: number; schedules: Array<'manual' | 'weekly' | 'daily'>;
  historyDays: number; whiteLabelReports: boolean; pdfExport: boolean; seats: number;
  scan: ScanLimits;
}

const base: ScanLimits = {
  maxPages: 8, maxDepth: 2, maxDurationMs: 120_000, viewports: ['desktop', 'mobile'],
  maxLinkChecks: 120, maxExternalLinkChecks: 30, perHostDelayMs: 400, runAccessibility: true, respectRobots: true,
};

/** Anonymous scan from the marketing site: deliberately small. */
export const FREE_SCAN_LIMITS: ScanLimits = { ...base, maxPages: 5, maxDepth: 1, maxDurationMs: 90_000, maxLinkChecks: 80, maxExternalLinkChecks: 15 };

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: { id: 'free', name: 'Free', priceEur: 0, maxSites: 1, scansPerMonth: 3, schedules: ['manual'], historyDays: 30, whiteLabelReports: false, pdfExport: false, seats: 1, scan: { ...base, maxPages: 5, maxDepth: 1 } },
  starter: { id: 'starter', name: 'Starter', priceEur: 29, maxSites: 1, scansPerMonth: 12, schedules: ['manual', 'weekly'], historyDays: 180, whiteLabelReports: false, pdfExport: true, seats: 2, scan: { ...base, maxPages: 25, maxDepth: 3, maxDurationMs: 300_000, maxLinkChecks: 400, maxExternalLinkChecks: 80 } },
  professional: { id: 'professional', name: 'Professional', priceEur: 79, maxSites: 3, scansPerMonth: 120, schedules: ['manual', 'weekly', 'daily'], historyDays: 365, whiteLabelReports: false, pdfExport: true, seats: 5, scan: { ...base, maxPages: 60, maxDepth: 4, maxDurationMs: 480_000, maxLinkChecks: 800, maxExternalLinkChecks: 150 } },
  agency: { id: 'agency', name: 'Agency', priceEur: 249, maxSites: 25, scansPerMonth: 900, schedules: ['manual', 'weekly', 'daily'], historyDays: 730, whiteLabelReports: true, pdfExport: true, seats: 15, scan: { ...base, maxPages: 60, maxDepth: 4, maxDurationMs: 480_000, maxLinkChecks: 800, maxExternalLinkChecks: 150 } },
};

export const FREE_SCAN_RATE = { perIpPerHour: 3, perIpPerDay: 6, perHostPerDay: 2, globalPerHour: 60 };
