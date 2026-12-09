import type { ScanLimits } from '@/engine/types';

export type PlanId = 'free' | 'starter' | 'professional' | 'studio' | 'agency';

/**
 * Plan limits. Everything here is enforced server-side (scan service, sites service, worker).
 * Prices are introductory and unvalidated; see docs/BUSINESS_STRATEGY.md (plan table and experiments).
 * Features that are not built yet are NOT listed here; marketing pages show them as "Planned".
 */
export interface PlanDefinition {
  id: PlanId; name: string; audience: string;
  /** Introductory list price in EUR per month, excl. VAT. */
  priceEur: number;
  /** Monitored sites (for Studio/Agency: client sites). */
  maxSites: number;
  /** Full scans per calendar month across all sites (manual + scheduled + retests). */
  scansPerMonth: number;
  /** Scans of sites the customer does not monitor (agency prospecting). Passive public scans only. */
  prospectScansPerMonth: number;
  schedules: Array<'manual' | 'weekly' | 'daily'>;
  historyDays: number; whiteLabelReports: boolean; pdfExport: boolean; seats: number;
  scan: ScanLimits;
}

const base: ScanLimits = {
  maxPages: 8, maxDepth: 2, maxDurationMs: 120_000, viewports: ['desktop', 'mobile'],
  maxLinkChecks: 120, maxExternalLinkChecks: 30, perHostDelayMs: 400, runAccessibility: true, respectRobots: true,
};
const medium: ScanLimits = { ...base, maxPages: 25, maxDepth: 3, maxDurationMs: 300_000, maxLinkChecks: 400, maxExternalLinkChecks: 80 };
const large: ScanLimits = { ...base, maxPages: 60, maxDepth: 4, maxDurationMs: 480_000, maxLinkChecks: 800, maxExternalLinkChecks: 150 };

/** Anonymous scan from the marketing site: deliberately small. */
export const FREE_SCAN_LIMITS: ScanLimits = { ...base, maxPages: 5, maxDepth: 1, maxDurationMs: 90_000, maxLinkChecks: 80, maxExternalLinkChecks: 15 };

export const PLANS: Record<PlanId, PlanDefinition> = {
  free: { id: 'free', name: 'Free', audience: 'Try it on your own site', priceEur: 0, maxSites: 1, scansPerMonth: 3, prospectScansPerMonth: 0, schedules: ['manual'], historyDays: 30, whiteLabelReports: false, pdfExport: false, seats: 1, scan: { ...base, maxPages: 5, maxDepth: 1 } },
  starter: { id: 'starter', name: 'Starter', audience: 'One business website', priceEur: 29, maxSites: 1, scansPerMonth: 12, prospectScansPerMonth: 0, schedules: ['manual', 'weekly'], historyDays: 180, whiteLabelReports: false, pdfExport: true, seats: 2, scan: medium },
  professional: { id: 'professional', name: 'Professional', audience: 'Businesses that depend on online bookings or sales', priceEur: 79, maxSites: 3, scansPerMonth: 120, prospectScansPerMonth: 0, schedules: ['manual', 'weekly', 'daily'], historyDays: 365, whiteLabelReports: false, pdfExport: true, seats: 5, scan: large },
  studio: { id: 'studio', name: 'Studio', audience: 'Freelancers looking after client sites', priceEur: 99, maxSites: 10, scansPerMonth: 60, prospectScansPerMonth: 30, schedules: ['manual', 'weekly'], historyDays: 365, whiteLabelReports: true, pdfExport: true, seats: 3, scan: medium },
  agency: { id: 'agency', name: 'Agency', audience: 'Agencies with many client sites', priceEur: 249, maxSites: 25, scansPerMonth: 900, prospectScansPerMonth: 150, schedules: ['manual', 'weekly', 'daily'], historyDays: 395, whiteLabelReports: true, pdfExport: true, seats: 15, scan: large },
};

export const PLAN_ORDER: PlanId[] = ['free', 'starter', 'professional', 'studio', 'agency'];

/** Planned, not built. Marketing may mention these only as "Planned". */
export const PLANNED_FEATURES = [
  'Daily key-page check (home, contact, booking or checkout) on Starter and Studio',
  'Email alerts after re-verification',
  'Authorised customer-journey tests with delivery confirmation (Professional, Agency)',
  'Comparison against owner-approved business facts and uploaded documents (Professional, Agency)',
  'Online checkout (paid plans are activated by hand during early access)',
] as const;

export const FREE_SCAN_RATE = { perIpPerHour: 3, perIpPerDay: 6, perHostPerDay: 2, globalPerHour: 60 };
