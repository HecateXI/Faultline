/**
 * Pricing helpers. Pure: every number comes from src/lib/plans.ts (PLANS), never typed in here.
 */
import { PLANS, PLAN_ORDER, type PlanDefinition, type PlanId } from '@/lib/plans';
import { historyLabel, plural } from '../site';

export type Audience = 'own' | 'few' | 'many';
export type Cadence = 'manual' | 'weekly' | 'daily';

export const AUDIENCES: Array<{ id: Audience; label: string; hint: string; defaultSites: number }> = [
  { id: 'own', label: 'My own business', hint: 'One website, maybe a second one', defaultSites: 1 },
  { id: 'few', label: 'A few client sites', hint: 'Freelancer or small studio', defaultSites: 5 },
  { id: 'many', label: 'Many client sites', hint: 'An agency with care plans', defaultSites: 20 },
];

export const CADENCES: Array<{ id: Cadence; label: string; hint: string }> = [
  { id: 'manual', label: 'When I ask', hint: 'Start each scan yourself' },
  { id: 'weekly', label: 'Every week', hint: 'Scheduled, set once' },
  { id: 'daily', label: 'Every day', hint: 'Scheduled, set once' },
];

export const MAX_SITES_INPUT = 40;
/** Average weeks and days in a month, for "about N scans a month" estimates. */
const PER_MONTH: Record<Cadence, number> = { manual: 1, weekly: 52 / 12, daily: 365 / 12 };

export const scansNeeded = (sites: number, cadence: Cadence) => Math.ceil(sites * PER_MONTH[cadence]);

const fits = (p: PlanDefinition, sites: number, cadence: Cadence) =>
  p.maxSites >= sites && p.schedules.includes(cadence) && (cadence === 'manual' || p.scansPerMonth >= scansNeeded(sites, cadence));

export interface Recommendation {
  id: PlanId;
  /** More sites than any plan covers: Agency is shown, with an honest note. */
  overflow: boolean;
  reasons: string[];
}

/** The cheapest plan whose limits cover the answers. Client work prefers plans with white-label reports. */
export function recommend(audience: Audience, sites: number, cadence: Cadence): Recommendation {
  const clients = audience !== 'own';
  let pool = PLAN_ORDER.filter((id) => fits(PLANS[id], sites, cadence));
  if (clients) {
    const wl = pool.filter((id) => PLANS[id].whiteLabelReports);
    if (wl.length) pool = wl;
  }
  pool.sort((a, b) => PLANS[a].priceEur - PLANS[b].priceEur);
  const overflow = pool.length === 0;
  const id: PlanId = pool[0] ?? 'agency';
  return { id, overflow, reasons: reasonsFor(id, audience, sites, cadence, overflow) };
}

function reasonsFor(id: PlanId, audience: Audience, sites: number, cadence: Cadence, overflow: boolean): string[] {
  const p = PLANS[id];
  const clients = audience !== 'own';
  const noun = (n: number) => (clients ? plural(n, 'client site', 'client sites') : plural(n, 'website', 'websites'));
  const out: string[] = [];
  if (overflow) out.push(`${p.name} covers up to ${noun(p.maxSites)}. For ${sites}, tell us how many and we will talk it through; there is no larger plan to buy yet.`);
  else if (sites === 1 && p.maxSites === 1) out.push(clients ? 'One client site, which is what you need.' : 'One website, which is what you need.');
  else out.push(`Room for ${noun(p.maxSites)}; you need ${sites}.`);
  if (cadence === 'manual') out.push(`You start each scan, up to ${p.scansPerMonth} a month across all sites.`);
  else if (!overflow) out.push(`${cadence === 'daily' ? 'A daily' : 'A weekly'} scan of ${sites === 1 ? 'the site' : 'each site'} is about ${scansNeeded(sites, cadence)} scans a month; ${p.name} includes ${p.scansPerMonth}.`);
  if (clients && p.whiteLabelReports) out.push(`Reports under your own name, and ${p.prospectScansPerMonth} prospect scans a month for sites you do not look after yet.`);
  if (p.priceEur === 0) out.push('No card and no invoice. Scans are started by hand.');
  return out;
}

/* ------------------------------------------------------------------ comparison dimensions */

export type DimValue = { text: string; n?: number; on?: boolean };
export interface Dimension {
  id: string;
  label: string;
  /** What the dimension means, shown when it is expanded. */
  explain: string;
  kind: 'number' | 'bool' | 'schedule';
  /** Scale for the bars: log for ranges that span orders of magnitude. */
  scale?: 'linear' | 'log';
  get: (p: PlanDefinition) => DimValue;
}

const minutes = (ms: number) => Math.round(ms / 60000);

export const DIMENSIONS: Dimension[] = [
  { id: 'sites', label: 'Websites', kind: 'number', scale: 'linear',
    explain: 'Sites kept in your workspace and scanned on a schedule. On Studio and Agency these are client sites.',
    get: (p) => ({ text: String(p.maxSites), n: p.maxSites }) },
  { id: 'scans', label: 'Scans per month', kind: 'number', scale: 'log',
    explain: 'Full scans across all sites in a calendar month. A scan counts the same whether you start it, a schedule starts it, or you re-test after a fix.',
    get: (p) => ({ text: String(p.scansPerMonth), n: p.scansPerMonth }) },
  { id: 'pages', label: 'Pages per scan', kind: 'number', scale: 'linear',
    explain: 'Pages visited in one scan, each at phone and at desktop size. The scanner follows links from the address you give it.',
    get: (p) => ({ text: `up to ${p.scan.maxPages}`, n: p.scan.maxPages }) },
  { id: 'schedule', label: 'Scheduled scans', kind: 'schedule',
    explain: 'How often a scan can start on its own. On Free you start every scan yourself.',
    get: (p) => ({ text: p.schedules.includes('daily') ? 'Daily or weekly' : p.schedules.includes('weekly') ? 'Weekly' : 'By hand only' }) },
  { id: 'prospect', label: 'Prospect scans', kind: 'number', scale: 'linear',
    explain: 'Passive public scans of sites you do not look after yet, for example before a first conversation. Nothing is sent to the business: you review the result.',
    get: (p) => (p.prospectScansPerMonth > 0 ? { text: `${p.prospectScansPerMonth} a month`, n: p.prospectScansPerMonth } : { text: 'None', n: 0 }) },
  { id: 'history', label: 'Issue history', kind: 'number', scale: 'linear',
    explain: 'How long scans and their issue history are kept. Older scans are deleted automatically, except the latest scan of each site.',
    get: (p) => ({ text: historyLabel(p.historyDays), n: p.historyDays }) },
  { id: 'seats', label: 'Seats', kind: 'number', scale: 'linear',
    explain: 'People who can sign in to the workspace, each with a role: owner, admin, member or viewer.',
    get: (p) => ({ text: String(p.seats), n: p.seats }) },
  { id: 'links', label: 'Links checked per scan', kind: 'number', scale: 'linear',
    explain: 'Distinct link and file addresses verified with a request in one scan, your own pages first.',
    get: (p) => ({ text: `up to ${p.scan.maxLinkChecks}`, n: p.scan.maxLinkChecks }) },
  { id: 'time', label: 'Time limit per scan', kind: 'number', scale: 'linear',
    explain: 'A scan stops after this long, whatever it has reached. It keeps everything it found until then.',
    get: (p) => ({ text: `${minutes(p.scan.maxDurationMs)} min`, n: minutes(p.scan.maxDurationMs) }) },
  { id: 'pdf', label: 'PDF export', kind: 'bool',
    explain: 'Download a report as a PDF to send or print.',
    get: (p) => ({ text: p.pdfExport ? 'Included' : 'Not included', on: p.pdfExport }) },
  { id: 'whitelabel', label: 'White-label reports', kind: 'bool',
    explain: 'Shared reports carry your name instead of ours: for agencies and freelancers who report to clients.',
    get: (p) => ({ text: p.whiteLabelReports ? 'Included' : 'Not included', on: p.whiteLabelReports }) },
];

/** 0..1 bar length for a value within a dimension (all plans share the scale). */
export function barLength(d: Dimension, n: number): number {
  const max = Math.max(...PLAN_ORDER.map((id) => d.get(PLANS[id]).n ?? 0));
  if (max <= 0 || n <= 0) return 0;
  if (d.scale === 'log') return Math.log10(1 + n) / Math.log10(1 + max);
  return n / max;
}
