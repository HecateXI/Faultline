/**
 * Faultline detection engine contract.
 *
 * Pipeline:  collectSite()  ->  SiteSnapshot  ->  analyzeSite()  ->  AnalysisResult
 *   - collect: real-browser crawl (Playwright). Passive only: navigates and observes. Never submits
 *     forms, never authenticates, never clicks state-changing controls.
 *   - analyze: PURE functions over the snapshot (no network, no browser, no clock) so detectors are
 *     deterministic and unit-testable.
 *
 * This file must stay free of Node/browser imports so the UI can import the types.
 */
export const ENGINE_VERSION = '0.1.0';

export type Viewport = 'desktop' | 'mobile';
export const VIEWPORTS: Record<Viewport, { width: number; height: number; isMobile: boolean; deviceScaleFactor: number }> = {
  desktop: { width: 1366, height: 800, isMobile: false, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
};

export type Category =
  | 'availability'   // pages and site reachable
  | 'navigation'     // links, buttons, images that lead nowhere
  | 'journeys'       // can a customer reach contact / booking / checkout
  | 'mobile'         // layout and tap problems on phones
  | 'performance'    // slow pages
  | 'consistency'    // conflicting or outdated business information
  | 'accessibility'  // basic automated accessibility checks
  | 'errors';        // visible errors, script errors, failed requests

export const CATEGORY_LABELS: Record<Category, string> = {
  availability: 'Availability', navigation: 'Links & buttons', journeys: 'Customer journeys', mobile: 'Mobile experience',
  performance: 'Speed', consistency: 'Business information', accessibility: 'Accessibility', errors: 'Errors',
};

export type CheckStatus = 'passed' | 'failed' | 'suspected' | 'untested' | 'not_applicable';
export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type Confidence = 'confirmed' | 'suspected';
export type Difficulty = 'easy' | 'moderate' | 'hard';
export type PageType = 'home' | 'contact' | 'booking' | 'checkout' | 'pricing' | 'about' | 'services' | 'legal' | 'other';

/* ------------------------------------------------------------------ limits & progress */

export interface ScanLimits {
  maxPages: number;
  maxDepth: number;
  maxDurationMs: number;
  viewports: Viewport[];
  /** Max distinct link/asset URLs verified with HTTP requests (internal first). */
  maxLinkChecks: number;
  maxExternalLinkChecks: number;
  /** Politeness delay between requests to the same host. */
  perHostDelayMs: number;
  runAccessibility: boolean;
  /** Always true for public scans. Authorized scans of verified sites may override. */
  respectRobots: boolean;
}

export interface ScanTarget {
  url: string;
  /** 'public' scans are passive. 'authorized' is reserved for verified, consenting customers. */
  kind: 'public' | 'authorized';
}

export type ScanPhase = 'queued' | 'preflight' | 'crawling' | 'checking_links' | 'analyzing' | 'saving' | 'done';
export interface ProgressEvent { at: string; kind: 'info' | 'page' | 'finding' | 'warning'; text: string }
export interface ScanProgress {
  phase: ScanPhase;
  message: string;
  percent: number;          // 0..100, monotonic
  pagesVisited: number;
  pagesPlanned: number;
  currentUrl?: string;
  /** Most recent events, newest last (capped by the engine, ~30). */
  events: ProgressEvent[];
}

/* ------------------------------------------------------------------ snapshot (collector output) */

export interface Rect { x: number; y: number; width: number; height: number }
export interface ArtifactRef { id: string; width?: number; height?: number }

export interface ArtifactSink {
  /** Persist a binary artifact and return a reference usable in Evidence. */
  put(input: { kind: 'screenshot' | 'element_screenshot'; contentType: string; data: Buffer | Uint8Array; width?: number; height?: number }): Promise<ArtifactRef>;
}

export type LinkKind = 'http' | 'mailto' | 'tel' | 'anchor' | 'javascript' | 'empty' | 'other';
export interface LinkRef {
  rawHref: string | null;
  /** Absolute URL for http links, otherwise the raw value. */
  href: string;
  kind: LinkKind;
  text: string;
  internal: boolean;
  inNav: boolean;       // inside <nav>/<header>/<footer>
  selector: string;
  nofollow: boolean;
  /** For kind 'anchor': does the #fragment target exist on the page? */
  anchorTargetExists?: boolean;
}

export interface ImageRef {
  src: string; alt: string | null; selector: string;
  /** complete && naturalWidth > 0 after load + lazy-load scroll. */
  loaded: boolean;
  visible: boolean; width: number; height: number;
}

export type FormPurpose = 'contact' | 'quote' | 'booking' | 'newsletter' | 'search' | 'login' | 'checkout' | 'unknown';
export interface FormRef {
  selector: string; action: string | null; method: string; purpose: FormPurpose;
  fields: Array<{ name: string | null; type: string; label: string | null; required: boolean }>;
  hasSubmitControl: boolean; submitText: string | null;
  /** Embedded third-party form/booking widget (iframe) rather than a native form. */
  embeddedProvider?: string;
}

export interface FactMention { raw: string; normalized: string; context: string; selector?: string; source: 'text' | 'link' | 'jsonld' | 'meta' }
export interface OpeningHoursMention { raw: string; normalized: Record<string, string> | null; context: string; source: 'text' | 'jsonld' }
export interface PriceMention { raw: string; amount: number; currency: string; label: string; context: string }
export interface ExtractedFacts {
  phones: FactMention[]; emails: FactMention[]; addresses: FactMention[];
  openingHours: OpeningHoursMention[]; prices: PriceMention[];
  copyrightYears: number[]; socialLinks: string[]; businessNames: string[];
}

export type ControlPurpose = 'booking' | 'contact' | 'quote' | 'checkout' | 'call' | 'email' | 'menu' | 'other';
export interface InteractiveRef {
  selector: string; tag: string; role: string | null; text: string; href: string | null;
  rect: Rect;           // page coordinates (CSS px) in this viewport
  visible: boolean; disabled: boolean; purpose: ControlPurpose;
  /** Looks like a primary call-to-action (prominent button, purpose != other). */
  isPrimaryCta: boolean;
  /** Smaller than 24x24 CSS px (WCAG 2.2 target size minimum). */
  smallTapTarget: boolean;
  /** Another element covers the control's centre when scrolled into view (elementFromPoint hit test). */
  obstruction: { bySelector: string; byText: string; byPosition: string; coveredPoints: number; testedPoints: number } | null;
  /** Partly or fully outside the horizontal viewport. */
  offscreenX: boolean;
  /** <a> without usable href, or <button> outside a form with no detectable handler. Heuristic. */
  deadControlHint: boolean;
  elementScreenshot?: ArtifactRef;
}

export interface ConsoleEntry { level: 'error' | 'warning'; text: string; sourceUrl?: string }
export interface FailedRequest { url: string; resourceType: string; status: number | null; failure: string | null; sameOrigin: boolean; blockedByGuard?: boolean }
export interface A11yViolation { id: string; impact: 'minor' | 'moderate' | 'serious' | 'critical'; help: string; helpUrl: string; nodeCount: number; sampleSelector: string; sampleHtml: string }

export interface ViewSnapshot {
  viewport: Viewport; width: number; height: number;
  screenshot?: ArtifactRef;      // full-page (height-capped) screenshot
  timings: { ttfbMs: number | null; domContentLoadedMs: number | null; loadMs: number | null; lcpMs: number | null; cls: number | null; transferBytes: number | null; requestCount: number };
  consoleErrors: ConsoleEntry[]; pageErrors: string[]; failedRequests: FailedRequest[];
  /** documentElement.scrollWidth - viewport width (px), 0 when no horizontal scroll. */
  horizontalOverflowPx: number;
  overflowCulprits: Array<{ selector: string; rightEdgePx: number }>;
  interactive: InteractiveRef[];
  /** Error-looking text visible to visitors ("Fatal error", "404", "database connection", stack traces). */
  visibleErrorTexts: Array<{ text: string; selector: string }>;
  a11y: A11yViolation[] | null;  // null = not run
  smallTextRatio?: number;       // share of text under 12px on mobile
  hasViewportMeta?: boolean;
}

export interface PageSnapshot {
  url: string; finalUrl: string; depth: number; discoveredFrom: string | null;
  status: number | null; navError: string | null; redirectChain: string[]; contentType: string | null;
  title: string; lang: string | null; metaDescription: string | null; pageType: PageType;
  text: string;                  // visible text, whitespace-collapsed, truncated
  links: LinkRef[]; images: ImageRef[]; forms: FormRef[]; jsonLd: unknown[];
  facts: ExtractedFacts;
  views: Partial<Record<Viewport, ViewSnapshot>>;
}

export interface LinkCheck {
  url: string; kind: 'page' | 'image' | 'document' | 'external';
  internal: boolean; status: number | null; ok: boolean;
  /** Network-level failure (DNS, TLS, timeout). */
  error: string | null; finalUrl: string | null; method: 'HEAD' | 'GET' | 'BROWSER';
  /** Could not be judged (blocked by robots, rate-limited 429, bot protection 403/999, guard-blocked). */
  inconclusive: boolean;
  sources: Array<{ pageUrl: string; text: string; selector: string }>;
}

export interface DocumentRef { url: string; contentType: string | null; text: string | null; sourcePage: string }

export interface SiteSnapshot {
  target: ScanTarget; origin: string; startedAt: string; finishedAt: string; engineVersion: string;
  robots: { fetched: boolean; startAllowed: boolean; disallowedSkipped: number; crawlDelayMs: number | null };
  /** Set when the scan could not or must not run (opt-out, robots disallow, private address, unreachable). */
  blocked: { reason: 'unreachable' | 'robots_disallowed' | 'forbidden_target' | 'opted_out' | 'bot_protection'; detail: string } | null;
  pages: PageSnapshot[];
  linkChecks: LinkCheck[];
  documents: DocumentRef[];      // linked PDFs etc. (text extraction is a later phase; may be empty)
  skipped: Array<{ url: string; reason: string }>;
  limitsHit: string[];           // e.g. 'maxPages', 'maxDurationMs'
}

/* ------------------------------------------------------------------ analysis output */

export type Evidence =
  | { kind: 'screenshot'; artifactId: string; caption: string; viewport: Viewport; pageUrl: string; highlight?: Rect; width?: number; height?: number }
  | { kind: 'text'; label: string; value: string; sourceUrl?: string }
  | { kind: 'http'; url: string; method: string; status: number | null; error?: string | null; foundOn?: string; linkText?: string }
  | { kind: 'console'; level: 'error' | 'warning'; message: string; pageUrl: string; sourceUrl?: string }
  | { kind: 'element'; selector: string; html?: string; pageUrl: string; note?: string }
  | { kind: 'comparison'; label: string; values: Array<{ value: string; sourceUrl: string; context: string }> }
  | { kind: 'metric'; label: string; value: number; unit: string; threshold?: number; pageUrl?: string };

export interface CheckResult {
  key: string;                   // stable id, e.g. 'links.internal_broken'
  category: Category; title: string; status: CheckStatus;
  /** One plain-language sentence: what was tested and what happened. */
  summary: string;
  /** Relative importance inside its category (1..5). */
  weight: number;
  details?: Record<string, unknown>;
}

export interface FindingDraft {
  checkKey: string; category: Category;
  /** Stable identity parts (no volatile data) -> fingerprint, so the same problem matches across scans. */
  fingerprintParts: string[];
  severity: Severity; confidence: Confidence; title: string;
  explanation: string; impact: string; recommendation: string; difficulty: Difficulty;
  pageUrl?: string; viewport?: Viewport | 'both';
  evidence: Evidence[]; reproSteps: string[]; affectedCount: number;
}
export interface RankedFinding extends FindingDraft { fingerprint: string; rank: number }

export interface CategoryScore {
  category: Category; label: string;
  score: number | null;          // null = nothing testable in this category (never treated as pass or fail)
  weight: number;
  counts: Record<CheckStatus, number>;
  deductions: Array<{ checkKey: string; title: string; points: number; status: CheckStatus }>;
}
export interface ScoreBreakdown {
  score: number | null; categories: CategoryScore[];
  testedChecks: number; untestedChecks: number;
  /** Human-readable description of how the score is computed. */
  method: string;
}

export interface ScanStats {
  pagesVisited: number; linksChecked: number; checksRun: number; checksPassed: number; checksFailed: number;
  checksSuspected: number; checksUntested: number; findings: number; critical: number; high: number; medium: number; low: number;
  durationMs: number;
}

export interface AnalysisResult { checks: CheckResult[]; findings: RankedFinding[]; score: ScoreBreakdown; stats: ScanStats }

export interface ScanHooks { onProgress?: (p: ScanProgress) => void | Promise<void>; artifacts: ArtifactSink; signal?: AbortSignal }

/** A detector inspects the snapshot and reports every check it ran plus any findings. */
export interface Detector {
  id: string;
  run(snapshot: SiteSnapshot): { checks: CheckResult[]; findings: FindingDraft[] };
}
