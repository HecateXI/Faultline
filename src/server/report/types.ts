/**
 * Read model of a scan report: what the report page (/r/[token]), the print/PDF route and the dashboard
 * (/app/scans/[id]) render. Plain serialisable data (no Date objects) so it can cross into client components.
 * Every string that came from the scanned website (titles, quoted text, URLs, evidence) is untrusted and must be
 * rendered as text, never as HTML.
 */
import type {
  CheckStatus, Confidence, Difficulty, Evidence, ScanLimits, ScanProgress, ScanStats, ScoreBreakdown, Severity, Viewport,
} from '@/engine/types';
import type { PlanId } from '@/lib/plans';

export type ScanStatus = 'queued' | 'running' | 'completed' | 'failed' | 'blocked' | 'canceled';
export const TERMINAL_STATUSES: readonly ScanStatus[] = ['completed', 'failed', 'blocked', 'canceled'];
export const isTerminal = (s: ScanStatus): boolean => TERMINAL_STATUSES.includes(s);

export interface ReportScan {
  id: string;
  status: ScanStatus;
  origin: 'free' | 'dashboard' | 'scheduled' | 'retest' | 'lead';
  kind: 'public' | 'authorized';
  targetUrl: string;
  /** host incl. non-default port, e.g. "example.com" or "127.0.0.1:4102" */
  hostname: string;
  score: number | null;
  breakdown: ScoreBreakdown | null;
  stats: Partial<ScanStats>;
  progress: Partial<ScanProgress>;
  limits: Partial<ScanLimits>;
  /** Plain-language reason for failed / blocked / canceled (written for visitors). */
  error: string | null;
  engineVersion: string | null;
  queuedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** When the share link stops working (null: never, or not a share view). */
  shareExpiresAt: string | null;
}

export interface ReportOrg {
  id: string;
  name: string;
  plan: PlanId;
  isDemo: boolean;
}

/** How the report presents itself: our own brand, or the organisation's (white-label plans only). */
export interface ReportBrand {
  mode: 'product' | 'white-label';
  /** Name shown in the report header. */
  name: string;
  /** Validated #rrggbb accent for white-label reports, else null (Beam cyan). */
  accent: string | null;
  /** Footer line for white-label reports (plain text). */
  footer: string | null;
}

export interface ArtifactInfo { id: string; kind: string; width: number | null; height: number | null }

export interface ReportPage {
  id: string;
  url: string;
  finalUrl: string | null;
  statusCode: number | null;
  title: string | null;
  depth: number;
  pageType: string | null;
  error: string | null;
  screenshots: Partial<Record<Viewport, ArtifactInfo>>;
  /** Lab timings per viewport as stored by the worker (ms). */
  timings: Partial<Record<Viewport, { lcpMs: number | null; loadMs: number | null; ttfbMs: number | null }>>;
}

export interface ReportCheck {
  key: string;
  category: string;
  status: CheckStatus;
  title: string;
  summary: string;
  weight: number;
}

export interface ReportFinding {
  id: string;
  /** 1-based position in the "what to fix first" order (engine rank). */
  position: number;
  checkKey: string;
  category: string;
  severity: Severity;
  confidence: Confidence;
  title: string;
  explanation: string;
  impact: string;
  recommendation: string;
  difficulty: Difficulty;
  pageUrl: string | null;
  viewport: Viewport | 'both' | null;
  evidence: Evidence[];
  reproSteps: string[];
  affectedCount: number;
  /** Dashboard only: the long-lived issue this finding belongs to. */
  issueId: string | null;
}

export interface ReportCapabilities {
  /** Server-side PDF download (plan feature). Browser printing is always available. */
  pdfExport: boolean;
  whiteLabel: boolean;
}

/** Everything needed to render any state of a report. Pages/checks/findings are empty until the scan is completed. */
export interface ReportData {
  scan: ReportScan;
  org: ReportOrg | null;
  brand: ReportBrand;
  capabilities: ReportCapabilities;
  pages: ReportPage[];
  checks: ReportCheck[];
  findings: ReportFinding[];
  artifacts: Record<string, ArtifactInfo>;
}

/** How images are fetched: a share token (public report) or the signed-in session (dashboard, no token). */
export interface ReportAccess { token: string | null }

export function artifactSrc(access: ReportAccess, id: string): string {
  const base = `/api/artifacts/${encodeURIComponent(id)}`;
  return access.token ? `${base}?t=${encodeURIComponent(access.token)}` : base;
}
