/**
 * The verified facts an outreach message may use, and nothing else.
 *
 * Every element of a draft (finding, page, label, HTTP status, date, link) comes from a stored record: the lead
 * scan's confirmed findings with evidence, their verifications, the contact row and the report link. The validator
 * (./validator.ts) checks that every number and URL in the final text appears here, so neither a template bug nor AI
 * output nor injected website text can add a claim that is not backed by evidence.
 */
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import type { Evidence, Severity } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { randomToken, sha256 } from '@/server/crypto';
import { localDay, type GrowthConfig } from '../settings';
import { registrableDomain } from '../suppression';
import { LANGUAGES, type Language } from '../types';
import { publicBaseUrl } from '../email/config';
import { HOME_PAGE, PAGE_PREFIX, SOME_PAGE, supportsCheck, type Viewport } from './i18n';

const DAY_MS = 864e5;
export const REPORT_LINK_DAYS = 30;
const SEVERITY_RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
/** Problems that stop a customer from acting are the strongest reason to write. */
const CUSTOMER_ACTION = /^(journeys\.|mobile\.cta_obstructed|layout\.cta_obstructed|links\.internal_broken|links\.contact_links_valid|links\.dead_controls|availability\.)/;

export interface CitedFinding {
  id: string;
  scanId: string;
  checkKey: string;
  severity: Severity;
  title: string;
  /** Engine explanation (plain text written by our analyzer; may quote site text). Given to AI as data only. */
  explanation: string;
  pageUrl: string | null;
  /** Localised page reference ("your home page", "the page /contact"). */
  pageRef: string;
  viewport: Viewport;
  /** Sanitised site text (link/button/image label) or null when it could not be quoted safely. */
  label: string | null;
  status: number | null;
  verification: { result: 'reproduced' | 'not_reproduced' | 'disputed'; method: 'human' | 'rescan'; at: string } | null;
}

export interface DraftFacts {
  version: 1;
  kind: 'initial' | 'followup';
  language: Language;
  brand: string;
  businessId: string;
  businessName: string;
  /** Registrable domain of the business website (what the reader recognises). */
  domain: string;
  siteHost: string;
  scanId: string;
  scanDate: string;
  pagesVisited: number | null;
  findings: CitedFinding[];
  /** Follow-up: findings already cited in the first message. */
  previousFindingIds: string[];
  reportUrl: string | null;
  reportLinkId: string | null;
  reportExpiresOn: string | null;
  parentSentOn: string | null;
  recheckOn: string | null;
  senderName: string;
  contact: { id: string; email: string; sourceUrl: string | null; capturedOn: string };
  followupsAllowed: boolean;
  allowedNumbers: string[];
  allowedUrls: string[];
  allowedDomains: string[];
}

/* ------------------------------------------------------------------ language */

export function recipientLanguage(business: { language: string | null; country: string | null }, cfg: GrowthConfig): Language {
  const allowed = new Set<Language>([...cfg.targeting.languages, 'en']);
  const fromSite = business.language?.toLowerCase();
  if (fromSite && (LANGUAGES as readonly string[]).includes(fromSite) && allowed.has(fromSite as Language)) return fromSite as Language;
  const byCountry: Record<string, Language> = { NL: 'nl', FR: 'fr', DE: 'de', AT: 'de', LU: 'fr', GB: 'en', IE: 'en', US: 'en' };
  const c = business.country ? byCountry[business.country.toUpperCase()] : undefined;
  if (c && allowed.has(c)) return c;
  return 'en';
}

/* ------------------------------------------------------------------ untrusted site text */

const CONTROL = /[\u0000-\u001f\u007f-\u009f​-‏ -‮⁠-⁯﻿]/g;
const SUSPICIOUS = /(@|:\/\/|www\.|\.(com|net|org|io|be|nl|fr|de|eu|co|info|biz|xyz|ru|app|dev)\b|[<>{}[\]"`\\|]|ignore|instruction|system|prompt|assistant|recipient|unsubscribe)/i;

/** A short, safe quote of website text, or null (then the wording describes it generically). */
export function quoteSiteText(raw: string | null | undefined, max = 40): string | null {
  if (!raw) return null;
  const s = String(raw).replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s.length > max || SUSPICIOUS.test(s) || /['‘’«»„“”]/.test(s)) return null;
  return s;
}

function labelFromTitle(title: string): string | null {
  const m = /'([^']{1,60})'/.exec(title);
  return quoteSiteText(m?.[1] ?? null);
}
function statusFromEvidence(ev: Evidence[]): number | null {
  for (const e of ev) if (e.kind === 'http' && typeof e.status === 'number' && e.status >= 400 && e.status <= 599) return e.status;
  return null;
}
function pageRef(lang: Language, pageUrl: string | null): string {
  if (!pageUrl) return HOME_PAGE[lang];
  let path = '/';
  try { path = new URL(pageUrl).pathname || '/'; } catch { return HOME_PAGE[lang]; }
  if (path === '/' || path === '') return HOME_PAGE[lang];
  const clean = path.replace(/\/+$/, '');
  if (!/^\/[A-Za-z0-9/_.-]{1,48}$/.test(clean) || /\.\./.test(clean)) return SOME_PAGE[lang];
  return PAGE_PREFIX[lang](clean);
}
const asViewport = (v: string | null): Viewport => (v === 'mobile' || v === 'desktop' || v === 'both' ? v : null);

/* ------------------------------------------------------------------ findings */

export interface LeadScanRef { scanId: string; finishedAt: Date; pagesVisited: number | null; shareToken: string | null; shareExpiresAt: Date | null }

export async function latestCompletedLeadScan(businessId: string, db: Db = ownerDb()): Promise<LeadScanRef | null> {
  const rows = (await db.execute(sql`
    SELECT s.id, s.finished_at, s.stats, s.share_token, s.share_expires_at
    FROM scans s
    WHERE s.origin = 'lead' AND s.status = 'completed' AND s.finished_at IS NOT NULL
      AND (s.id IN (SELECT scan_id FROM growth_lead_scans WHERE business_id = ${businessId})
           OR s.id = (SELECT last_scan_id FROM growth_businesses WHERE id = ${businessId}))
    ORDER BY s.finished_at DESC LIMIT 1`)) as unknown as Array<{ id: string; finished_at: Date | string; stats: { pagesVisited?: number } | null; share_token: string | null; share_expires_at: Date | string | null }>;
  const r = rows[0];
  if (!r) return null;
  const pv = Number(r.stats?.pagesVisited);
  return { scanId: r.id, finishedAt: new Date(r.finished_at), pagesVisited: Number.isFinite(pv) && pv > 0 ? pv : null, shareToken: r.share_token, shareExpiresAt: r.share_expires_at ? new Date(r.share_expires_at) : null };
}

/** Confirmed findings with evidence from one scan, strongest first; refuted/disputed findings are excluded. */
export async function citableFindings(scanId: string, lang: Language, opts: { minSeverity?: Severity; db?: Db } = {}): Promise<CitedFinding[]> {
  const db = opts.db ?? ownerDb();
  const rows = (await db.execute(sql`
    SELECT f.id, f.scan_id, f.check_key, f.severity, f.title, f.explanation, f.page_url, f.viewport, f.evidence, f.rank,
           v.result AS v_result, v.method AS v_method, v.verified_at AS v_at
    FROM findings f
    LEFT JOIN LATERAL (SELECT result, method, verified_at FROM growth_finding_verifications gv WHERE gv.finding_id = f.id ORDER BY verified_at DESC LIMIT 1) v ON true
    WHERE f.scan_id = ${scanId} AND f.confidence = 'confirmed' AND jsonb_array_length(f.evidence) > 0`)) as unknown as Array<{
      id: string; scan_id: string; check_key: string; severity: Severity; title: string; explanation: string; page_url: string | null; viewport: string | null;
      evidence: Evidence[]; rank: number; v_result: 'reproduced' | 'not_reproduced' | 'disputed' | null; v_method: 'human' | 'rescan' | null; v_at: Date | string | null;
    }>;
  const floor = SEVERITY_RANK[opts.minSeverity ?? 'medium'];
  const out = rows
    .filter((r) => r.v_result !== 'not_reproduced' && r.v_result !== 'disputed')
    .filter((r) => SEVERITY_RANK[r.severity] >= floor)
    .map((r) => ({
      row: r,
      score: (r.v_result === 'reproduced' ? 100 : 0) + SEVERITY_RANK[r.severity] * 10 + (CUSTOMER_ACTION.test(r.check_key) ? 15 : 0) + (supportsCheck(lang, r.check_key) ? 5 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.row.rank - b.row.rank || a.row.id.localeCompare(b.row.id))
    .map(({ row: r }): CitedFinding => ({
      id: r.id, scanId: r.scan_id, checkKey: r.check_key, severity: r.severity, title: r.title, explanation: String(r.explanation ?? '').slice(0, 600),
      pageUrl: r.page_url, pageRef: pageRef(lang, r.page_url), viewport: asViewport(r.viewport), label: labelFromTitle(r.title),
      status: statusFromEvidence(r.evidence ?? []),
      verification: r.v_result && r.v_method && r.v_at ? { result: r.v_result, method: r.v_method, at: new Date(r.v_at).toISOString() } : null,
    }));
  return out;
}

/** Pick 1-2 findings: the strongest, plus a second of a different kind when available. */
export function pickFindings(all: CitedFinding[], lang: Language, opts: { max?: number; exclude?: string[]; requirePhrase?: boolean } = {}): CitedFinding[] {
  const max = Math.min(2, Math.max(1, opts.max ?? 2));
  const excluded = new Set(opts.exclude ?? []);
  const pool = all.filter((f) => !excluded.has(f.id) && (!opts.requirePhrase || supportsCheck(lang, f.checkKey) || lang === 'en'));
  const picked: CitedFinding[] = [];
  for (const f of pool) {
    if (picked.length >= max) break;
    if (picked.some((p) => p.checkKey === f.checkKey)) continue;
    picked.push(f);
  }
  return picked;
}

/* ------------------------------------------------------------------ report link */

/**
 * The private report link offered in the email: the lead scan's existing share link (/r/<token>, noindex,
 * unguessable). Its expiry is shortened to REPORT_LINK_DAYS (playbook: 30 days) and recorded in growth_report_links
 * (token hash only), so it can be revoked on an objection. No click or view tracking is added.
 * Returns null when the link was revoked (objection) or the scan has gone.
 */
export async function ensureReportLink(input: { businessId: string; scanId: string; now?: Date }, db: Db = ownerDb()): Promise<{ id: string; url: string; expiresAt: Date } | null> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    const [scan] = await tx.select({ id: schema.scans.id, origin: schema.scans.origin, token: schema.scans.shareToken, expires: schema.scans.shareExpiresAt })
      .from(schema.scans).where(eq(schema.scans.id, input.scanId)).for('update').limit(1);
    if (!scan || scan.origin !== 'lead') return null;
    const revoked = await tx.select({ id: schema.growthReportLinks.id }).from(schema.growthReportLinks)
      .where(and(eq(schema.growthReportLinks.businessId, input.businessId), sql`${schema.growthReportLinks.revokedAt} IS NOT NULL`)).limit(1);
    if (revoked.length) return null;
    let token = scan.token;
    let expiresAt = scan.expires;
    const cap = new Date(now.getTime() + REPORT_LINK_DAYS * DAY_MS);
    if (!token || (expiresAt && expiresAt.getTime() <= now.getTime())) { token = randomToken(24); expiresAt = cap; }
    if (!expiresAt || expiresAt > cap) expiresAt = cap;
    await tx.update(schema.scans).set({ shareToken: token, shareExpiresAt: expiresAt }).where(eq(schema.scans.id, scan.id));
    const tokenHash = sha256(token);
    const [existing] = await tx.select().from(schema.growthReportLinks).where(eq(schema.growthReportLinks.tokenHash, tokenHash)).limit(1);
    let id = existing?.id;
    if (existing) {
      await tx.update(schema.growthReportLinks).set({ expiresAt }).where(eq(schema.growthReportLinks.id, existing.id));
    } else {
      const [row] = await tx.insert(schema.growthReportLinks).values({ businessId: input.businessId, scanId: scan.id, tokenHash, expiresAt }).returning({ id: schema.growthReportLinks.id });
      id = row.id;
    }
    return { id: id!, url: `${publicBaseUrl()}/r/${token}`, expiresAt };
  });
}

/** Revoke every report link of a business (objection, erasure). The scan's share token is removed too. */
export async function revokeReportLinks(businessId: string, reason: string, db: Db = ownerDb()): Promise<number> {
  const links = await db.update(schema.growthReportLinks).set({ revokedAt: sql`now()`, revokedReason: reason.slice(0, 200) })
    .where(and(eq(schema.growthReportLinks.businessId, businessId), isNull(schema.growthReportLinks.revokedAt))).returning({ scanId: schema.growthReportLinks.scanId });
  const scanIds = [...new Set(links.map((l) => l.scanId))];
  if (scanIds.length) await db.update(schema.scans).set({ shareToken: null, shareExpiresAt: null }).where(and(inArray(schema.scans.id, scanIds), eq(schema.scans.origin, 'lead')));
  return links.length;
}

/* ------------------------------------------------------------------ facts */

function numbersIn(s: string | null | undefined): string[] {
  return (String(s ?? '').match(/\d+(?:[.,]\d+)?/g) ?? []);
}
function dateNumbers(isoDay: string | null): string[] {
  if (!isoDay) return [];
  const [y, m, d] = isoDay.split('-');
  return [y, String(Number(m)), m, String(Number(d)), d];
}

export function buildAllowLists(f: Omit<DraftFacts, 'allowedNumbers' | 'allowedUrls' | 'allowedDomains'>, cfg: GrowthConfig): Pick<DraftFacts, 'allowedNumbers' | 'allowedUrls' | 'allowedDomains'> {
  const nums = new Set<string>();
  const add = (xs: string[]) => xs.forEach((x) => nums.add(x));
  add(dateNumbers(f.scanDate)); add(dateNumbers(f.reportExpiresOn)); add(dateNumbers(f.parentSentOn)); add(dateNumbers(f.recheckOn));
  if (f.pagesVisited) nums.add(String(f.pagesVisited));
  for (const x of f.findings) { add(numbersIn(x.title)); add(numbersIn(x.explanation)); add(numbersIn(x.label)); if (x.status) nums.add(String(x.status)); }
  const urls = new Set<string>();
  if (f.reportUrl) urls.add(f.reportUrl);
  for (const x of f.findings) if (x.pageUrl) urls.add(x.pageUrl);
  if (cfg.sender.websiteUrl) urls.add(cfg.sender.websiteUrl);
  const domains = new Set<string>([f.domain, f.siteHost].filter(Boolean));
  for (const u of [cfg.sender.websiteUrl, publicBaseUrl()]) {
    try { const h = new URL(u).hostname.toLowerCase(); domains.add(h); const r = registrableDomain(h); if (r) domains.add(r); } catch { /* not set */ }
  }
  return { allowedNumbers: [...nums].sort(), allowedUrls: [...urls].sort(), allowedDomains: [...domains].sort() };
}

export interface FactsInput {
  kind: 'initial' | 'followup';
  businessId: string;
  contactId: string;
  parentMessageId?: string | null;
  cfg: GrowthConfig;
  now?: Date;
  db?: Db;
}
export type FactsResult = { ok: true; facts: DraftFacts } | { ok: false; reason: string };

/** Assemble the facts for one draft from the database. */
export async function loadDraftFacts(input: FactsInput): Promise<FactsResult> {
  const db = input.db ?? ownerDb();
  const now = input.now ?? new Date();
  const cfg = input.cfg;
  const [biz] = await db.select().from(schema.growthBusinesses).where(eq(schema.growthBusinesses.id, input.businessId)).limit(1);
  if (!biz) return { ok: false, reason: 'business_not_found' };
  if (!biz.hostname) return { ok: false, reason: 'business_has_no_website' };
  const [contact] = await db.select().from(schema.growthContacts).where(and(eq(schema.growthContacts.id, input.contactId), eq(schema.growthContacts.businessId, biz.id))).limit(1);
  if (!contact) return { ok: false, reason: 'contact_not_found' };
  const lang = recipientLanguage(biz, cfg);
  const scan = await latestCompletedLeadScan(biz.id, db);
  if (!scan) return { ok: false, reason: 'no_completed_lead_scan' };
  const all = await citableFindings(scan.scanId, lang, { minSeverity: cfg.targeting.minSeverity, db });

  let previous: string[] = [];
  let parentSentOn: string | null = null;
  let recheckOn: string | null = null;
  let chosen: CitedFinding[];
  if (input.kind === 'followup') {
    if (!input.parentMessageId) return { ok: false, reason: 'followup_without_parent' };
    const [parent] = await db.select().from(schema.growthMessages).where(eq(schema.growthMessages.id, input.parentMessageId)).limit(1);
    if (!parent || parent.status !== 'sent' || !parent.sentAt) return { ok: false, reason: 'parent_not_sent' };
    previous = parent.findingIds ?? [];
    parentSentOn = localDay(parent.sentAt, cfg.timezone);
    // The first finding must have been re-verified (reproduced) within the last 24 hours (playbook 6).
    const [fresh] = previous.length ? await db.select().from(schema.growthFindingVerifications)
      .where(and(inArray(schema.growthFindingVerifications.findingId, previous), eq(schema.growthFindingVerifications.result, 'reproduced'), sql`${schema.growthFindingVerifications.verifiedAt} > ${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`))
      .orderBy(desc(schema.growthFindingVerifications.verifiedAt)).limit(1) : [];
    if (!fresh) return { ok: false, reason: 'finding_not_reverified_today' };
    recheckOn = localDay(fresh.verifiedAt, cfg.timezone);
    const [stillThere] = await db.select({ id: schema.findings.id, scanId: schema.findings.scanId }).from(schema.findings).where(eq(schema.findings.id, fresh.findingId)).limit(1);
    if (!stillThere) return { ok: false, reason: 'finding_gone' };
    const recheckedRows = await citableFindings(stillThere.scanId, lang, { minSeverity: 'low', db });
    const rechecked = recheckedRows.find((f) => f.id === fresh.findingId);
    if (!rechecked) return { ok: false, reason: 'finding_gone' };
    const extra = pickFindings(all, lang, { max: 1, exclude: previous, requirePhrase: true }).filter((f) => f.checkKey !== rechecked.checkKey);
    chosen = [rechecked, ...extra.slice(0, 1)];
  } else {
    chosen = pickFindings(all, lang, { max: 2 });
  }
  if (!chosen.length) return { ok: false, reason: 'no_citable_confirmed_finding' };

  const report = await ensureReportLink({ businessId: biz.id, scanId: scan.scanId, now }, db);
  const domain = registrableDomain(biz.hostname) ?? biz.hostname.replace(/^www\./, '');
  const base = {
    version: 1 as const, kind: input.kind, language: lang, brand: BRAND.name, businessId: biz.id, businessName: biz.name, domain,
    siteHost: biz.hostname, scanId: scan.scanId, scanDate: localDay(scan.finishedAt, cfg.timezone), pagesVisited: scan.pagesVisited,
    findings: chosen, previousFindingIds: previous, reportUrl: report?.url ?? null, reportLinkId: report?.id ?? null,
    reportExpiresOn: report ? localDay(report.expiresAt, cfg.timezone) : null, parentSentOn, recheckOn,
    senderName: cfg.sender.fromName || cfg.sender.tradingName || BRAND.name,
    contact: { id: contact.id, email: contact.email, sourceUrl: contact.sourceUrl, capturedOn: localDay(contact.capturedAt, cfg.timezone) },
    followupsAllowed: cfg.followUps.max >= 1 && input.kind === 'initial',
  };
  return { ok: true, facts: { ...base, ...buildAllowLists(base, cfg) } };
}
