/**
 * Growth Engine settings and gates.
 *
 *   loadGrowthSettings()        typed settings (zod) from the single growth_settings row; safe defaults
 *   canPerform(action, ctx)     THE gate. Every external or automated action calls it first; with
 *                               { consume: true } it also reserves the daily quota / AI budget atomically.
 *   consumeQuota / releaseQuota daily (and hourly) counters in the growth timezone
 *   settleAiUsage / releaseAiReservation   close an AI budget reservation
 *   getAutonomousReadiness()    the configurable autonomous-mode checklist, computed from real data
 *   update / mode / kill switch / autonomous / legal review mutations: admin only, audited, dangerous ones need a
 *                               step-up (fresh second factor within 5 minutes, checked in the database)
 *
 * Defaults (CONVENTIONS + growth brief): mode supervised, kill switch off, discovery 200/day, scans 40/day,
 * real emails 0/day until a real transport is verified (sandbox outbox 100/day), follow-ups max 1 after >= 5
 * business days, min score 60, AI budget EUR 20/month (and never above AI_MONTHLY_BUDGET_EUR, which is 0 = AI off
 * when unset). Hard ceilings are enforced by the schema: nothing in the admin UI can exceed them.
 *
 * No Next.js imports: used by the web app, the growth runner and tests.
 */
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db, type Tx } from '@/db/client';
import { BRAND } from '@/lib/brand';
import { growthAudit } from './audit';
import { notify } from './notify';
import { assertElevated, assertRecentStepUp, type AdminActor, type StepUpAction } from './admin-session';
import { domainHash, isSuppressed, registrableDomain, SuppressionKeyMissingError, suppressionKeys } from './suppression';
import {
  AI_PURPOSES, JOB_TYPES, LANGUAGES, OBJECTION_CLASSES,
  type AiPurpose, type GateContext, type GateReason, type GateResult, type GrowthAction, type GrowthJobType, type GrowthMode, type QuotaKey,
} from './types';

type Exec = Db | Tx;

/* =================================================================== schema */

export const DEFAULT_TIMEZONE = 'Europe/Brussels';
/** Absolute ceilings (also encoded in the zod schema below). Raising one needs a code change and review. */
export const HARD_LIMITS = Object.freeze({
  discoveryPerDay: 1000, scansPerDay: 200, emailsPerDay: 50, emailsPerHour: 10, sandboxEmailsPerDay: 500,
  aiCallsPerDay: 2000, aiMonthlyEur: 500, maxTouchesPerDomain: 2, maxFollowups: 1, minFollowupBusinessDays: 5,
});
export const DEFAULT_CONCURRENCY: Readonly<Record<GrowthJobType, number>> = Object.freeze({
  discover: 1, ingest: 2, enrich_contacts: 2, request_scan: 2, await_scan: 4, qualify: 2, evaluate_eligibility: 2,
  draft_message: 1, send_message: 1, poll_inbox: 1, classify_reply: 1, draft_reply: 1, schedule_followups: 1,
  retention: 1, analytics_rollup: 1,
});
/** The exact text the founder types to authorise autonomous sending (plus a fresh second factor). */
export const AUTONOMOUS_CONFIRMATION_TEXT = 'I authorise autonomous sending';

const validTimezone = (tz: string): boolean => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };
const int = (min: number, max: number, def: number) => z.number().int().min(min).max(max).default(def);
const share = (def: number) => z.number().min(0).max(1).default(def);
const optEmail = z.union([z.literal(''), z.string().email().max(254)]).default('');
const optUrl = z.union([z.literal(''), z.string().url().max(500).refine((u) => /^https?:\/\//.test(u), 'http(s) only')]).default('');
const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'expected an ISO 8601 date');
const authResult = z.enum(['pass', 'fail', 'unknown']);
const SEVERITY_ORDER = ['low', 'medium', 'high', 'critical'] as const;

export const growthConfigSchema = z.object({
  timezone: z.string().refine(validTimezone, 'unknown time zone').default(DEFAULT_TIMEZONE),
  limits: z.object({
    discoveryPerDay: int(0, HARD_LIMITS.discoveryPerDay, 200),
    scansPerDay: int(0, HARD_LIMITS.scansPerDay, 40),
    /** Real transport. Effective value is 0 until a real transport is verified. */
    emailsPerDay: int(0, HARD_LIMITS.emailsPerDay, 0),
    emailsPerHour: int(0, HARD_LIMITS.emailsPerHour, 10),
    /** Local outbox only (development and dry runs). */
    sandboxEmailsPerDay: int(0, HARD_LIMITS.sandboxEmailsPerDay, 100),
    aiCallsPerDay: int(0, HARD_LIMITS.aiCallsPerDay, 300),
    maxDraftsPerLead: int(1, 5, 3),
    maxTouchesPerDomain: int(1, HARD_LIMITS.maxTouchesPerDomain, 2),
    /** No new INITIAL message to a registrable domain that received any message in the last N days. */
    initialCooldownDaysPerDomain: int(30, 365, 30),
  }).prefault({}),
  /** Per job type; missing types use DEFAULT_CONCURRENCY; 0 disables a type. */
  concurrency: z.partialRecord(z.enum(JOB_TYPES), z.number().int().min(0).max(8)).default({}),
  budgets: z.object({
    /** Operating budget; the effective budget is min(this, AI_MONTHLY_BUDGET_EUR). */
    aiMonthlyEur: z.number().min(0).max(HARD_LIMITS.aiMonthlyEur).default(20),
    aiTaskShares: z.object({ qualify: share(0.2), draft_message: share(0.6), classify_reply: share(0.05), draft_reply: share(0.15) }).prefault({}),
  }).prefault({}),
  targeting: z.object({
    countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(30).default(['BE']),
    /** Empty = every industry. */
    industries: z.array(z.string().min(1).max(120)).max(100).default([]),
    languages: z.array(z.enum(LANGUAGES)).min(1).default(['nl', 'fr', 'en']),
    minScore: int(0, 100, 60),
    minSeverity: z.enum(SEVERITY_ORDER).default('high'),
  }).prefault({}),
  followUps: z.object({
    max: int(0, HARD_LIMITS.maxFollowups, 1),
    minBusinessDays: int(HARD_LIMITS.minFollowupBusinessDays, 30, 5),
    maxBusinessDays: int(HARD_LIMITS.minFollowupBusinessDays, 30, 8),
    requireReverifiedFinding: z.literal(true).default(true),
  }).prefault({}),
  approvals: z.object({
    /** Only meaningful in autonomous mode; replies ALWAYS need a person. */
    autonomousMayApproveInitial: z.boolean().default(false),
    autonomousMayApproveFollowups: z.boolean().default(false),
    bulkApproveMax: int(1, 25, 10),
  }).prefault({}),
  /** Recipient-local business hours. */
  sendWindow: z.object({
    startHour: int(0, 23, 9),
    endHour: int(1, 24, 17),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7).default([1, 2, 3, 4, 5]),
  }).prefault({}),
  notifications: z.object({
    /** Needs a product-email transport, which does not exist yet ("needs configuration"). */
    email: z.object({ enabled: z.boolean().default(false), to: optEmail }).prefault({}),
    kinds: z.object({
      killSwitch: z.boolean().default(true), budget: z.boolean().default(true), complaint: z.boolean().default(true),
      jobDead: z.boolean().default(true), security: z.boolean().default(true), reviewQueue: z.boolean().default(true),
      dailyDigest: z.boolean().default(true),
    }).prefault({}),
  }).prefault({}),
  /** Legal identity printed (by code) in every commercial email. */
  sender: z.object({
    legalName: z.string().max(200).default(''),
    tradingName: z.string().max(100).default(BRAND.name),
    postalAddress: z.string().max(300).default(''),
    enterpriseNumber: z.string().max(40).default(''),
    vatNumber: z.string().max(40).default(''),
    fromName: z.string().max(100).default(''),
    fromEmail: optEmail,
    replyTo: optEmail,
    privacyNoticeUrl: optUrl,
    websiteUrl: optUrl,
    phone: z.string().max(40).default(''),
  }).prefault({}),
  transport: z.object({
    kind: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/).default('sandbox'),
    verifiedAt: isoDate.nullable().default(null),
    verifiedBy: z.string().uuid().nullable().default(null),
    domainAuth: z.object({ spf: authResult, dkim: authResult, dmarc: authResult, checkedAt: isoDate, detail: z.string().max(500).default('') }).nullable().default(null),
  }).prefault({}),
  inbox: z.object({ kind: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/).default('sandbox') }).prefault({}),
  /** Autonomous-mode prerequisites (floors are enforced; only stricter values can be set). */
  autonomous: z.object({
    minSupervisedSends: int(20, 2000, 50),
    maxComplaintRate: z.literal(0).default(0),
    maxHardBounceRate: z.number().min(0).max(0.05).default(0.02),
    minFindingAccuracy: z.number().min(0.9).max(1).default(0.95),
    minHumanVerifications: int(20, 2000, 100),
    domainAuthMaxAgeDays: int(1, 30, 7),
  }).prefault({}),
  retention: z.object({
    prospectNoReplyDays: int(30, 90, 90),
    unnotifiedDays: int(7, 30, 30),
    sendLogDays: int(1095, 1825, 1095),
    recontactCooldownDays: int(730, 1825, 730),
  }).prefault({}),
}).superRefine((c, ctx) => {
  if (c.sendWindow.endHour <= c.sendWindow.startHour) ctx.addIssue({ code: 'custom', path: ['sendWindow', 'endHour'], message: 'The send window must end after it starts.' });
  const s = c.budgets.aiTaskShares;
  if (s.qualify + s.draft_message + s.classify_reply + s.draft_reply > 1.0001) ctx.addIssue({ code: 'custom', path: ['budgets', 'aiTaskShares'], message: 'AI task shares must add up to at most 100%.' });
  if (c.followUps.maxBusinessDays < c.followUps.minBusinessDays) ctx.addIssue({ code: 'custom', path: ['followUps', 'maxBusinessDays'], message: 'The latest follow-up day must not be before the earliest.' });
});
export type GrowthConfig = z.infer<typeof growthConfigSchema>;
export const DEFAULT_CONFIG: GrowthConfig = growthConfigSchema.parse({});

export interface GrowthSettings {
  mode: GrowthMode;
  killSwitch: boolean;
  killSwitchReason: string | null;
  killSwitchChangedAt: Date | null;
  config: GrowthConfig;
  autonomousAuthorizedBy: string | null;
  autonomousAuthorizedAt: Date | null;
  version: number;
  updatedAt: Date;
  /** Set when the stored config failed validation; defaults are used instead (fail safe). */
  configError: string | null;
}

/* =================================================================== load */

export async function loadGrowthSettings(db: Exec = ownerDb()): Promise<GrowthSettings> {
  let [row] = await db.select().from(schema.growthSettings).where(eq(schema.growthSettings.id, 1)).limit(1);
  if (!row) {
    await db.insert(schema.growthSettings).values({ id: 1 }).onConflictDoNothing();
    [row] = await db.select().from(schema.growthSettings).where(eq(schema.growthSettings.id, 1)).limit(1);
  }
  const parsed = growthConfigSchema.safeParse(row.config ?? {});
  if (!parsed.success) console.error('[growth] stored settings are invalid; using safe defaults', parsed.error.issues.slice(0, 3));
  return {
    mode: row.mode, killSwitch: row.killSwitch, killSwitchReason: row.killSwitchReason, killSwitchChangedAt: row.killSwitchChangedAt,
    config: parsed.success ? parsed.data : DEFAULT_CONFIG, autonomousAuthorizedBy: row.autonomousAuthorizedBy,
    autonomousAuthorizedAt: row.autonomousAuthorizedAt, version: row.version, updatedAt: row.updatedAt,
    configError: parsed.success ? null : parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ').slice(0, 500),
  };
}

export const concurrencyFor = (cfg: GrowthConfig, type: GrowthJobType): number => cfg.concurrency[type] ?? DEFAULT_CONCURRENCY[type];

/* =================================================================== derived facts */

const DAY_MS = 864e5;

/** A real transport counts as verified when an admin verified it AND SPF, DKIM and DMARC passed recently. */
export function transportVerified(cfg: GrowthConfig, now: Date = new Date(), maxAgeDays = 30): boolean {
  const t = cfg.transport;
  if (t.kind === 'sandbox' || !t.verifiedAt || !t.domainAuth) return false;
  const a = t.domainAuth;
  return a.spf === 'pass' && a.dkim === 'pass' && a.dmarc === 'pass' && now.getTime() - Date.parse(a.checkedAt) <= maxAgeDays * DAY_MS;
}
export const realSendAllowedByEnv = (): boolean => process.env.GROWTH_ALLOW_REAL_SEND === 'true';

/** Effective daily email cap: sandbox outbox cap, or the real cap only once the real transport is verified. */
export function effectiveEmailCap(cfg: GrowthConfig, now: Date = new Date()): number {
  if (cfg.transport.kind === 'sandbox') return cfg.limits.sandboxEmailsPerDay;
  return transportVerified(cfg, now) ? Math.min(cfg.limits.emailsPerDay, HARD_LIMITS.emailsPerDay) : 0;
}

const SENDER_REQUIRED = ['legalName', 'tradingName', 'postalAddress', 'enterpriseNumber', 'vatNumber', 'fromName', 'fromEmail', 'replyTo', 'privacyNoticeUrl'] as const;
export function missingSenderIdentity(cfg: GrowthConfig): string[] {
  return SENDER_REQUIRED.filter((k) => !String(cfg.sender[k] ?? '').trim());
}

export function aiConfigured(): boolean { return !!process.env.ANTHROPIC_API_KEY?.trim(); }
/** AI_MONTHLY_BUDGET_EUR is the platform ceiling. Unset or empty = 0 = AI off (CONVENTIONS rule 8). */
export function aiEnvCeilingEur(): number {
  const v = Number.parseFloat(process.env.AI_MONTHLY_BUDGET_EUR ?? '');
  return Number.isFinite(v) && v > 0 ? v : 0;
}
export const effectiveAiBudgetEur = (cfg: GrowthConfig): number => Math.min(cfg.budgets.aiMonthlyEur, aiEnvCeilingEur());

/* =================================================================== time helpers (recipient-local and growth-local) */

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function parts(now: Date, tz: string): { y: string; m: string; d: string; hour: number; minute: number; weekday: number } {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
    fmtCache.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  const wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1;
  return { y: p.year, m: p.month, d: p.day, hour: Number(p.hour) % 24, minute: Number(p.minute), weekday: wd };
}
/** 'YYYY-MM-DD' in the given zone. */
export function localDay(now: Date, tz: string): string { const p = parts(now, tz); return `${p.y}-${p.m}-${p.d}`; }
export function localHour(now: Date, tz: string): number { return parts(now, tz).hour; }

export type SendWindow = GrowthConfig['sendWindow'];
export function isWithinSendWindow(now: Date, tz: string, w: SendWindow): boolean {
  const p = parts(now, tz);
  return w.weekdays.includes(p.weekday) && p.hour >= w.startHour && p.hour < w.endHour;
}
/** First instant at or after `now` (15-minute resolution) that is inside the window; null if none within 9 days. */
export function nextSendWindowStart(now: Date, tz: string, w: SendWindow): Date | null {
  if (isWithinSendWindow(now, tz, w)) return now;
  const q = 15 * 60_000;
  let t = Math.ceil(now.getTime() / q) * q;
  for (let i = 0; i < 9 * 24 * 4; i++, t += q) if (isWithinSendWindow(new Date(t), tz, w)) return new Date(t);
  return null;
}
/** Weekdays (Mon-Fri, recipient-local) after `from`'s local day up to and including `to`'s local day. Public holidays are not considered. */
export function businessDaysBetween(from: Date, to: Date, tz: string): number {
  const start = localDay(from, tz), end = localDay(to, tz);
  if (end <= start) return 0;
  const seen = new Set<string>([start]);
  let n = 0;
  // 6-hour steps never skip a local calendar day, DST included; bounded to ~400 days.
  for (let t = from.getTime(), i = 0; t <= to.getTime() + DAY_MS && i < 1600; t += 6 * 3600_000, i++) {
    const d = new Date(t);
    const day = localDay(d, tz);
    if (day > end) break;
    if (!seen.has(day)) { seen.add(day); if (parts(d, tz).weekday <= 5) n++; }
  }
  return n;
}

const COUNTRY_TZ: Record<string, string> = {
  BE: 'Europe/Brussels', NL: 'Europe/Amsterdam', LU: 'Europe/Luxembourg', FR: 'Europe/Paris', DE: 'Europe/Berlin',
  IE: 'Europe/Dublin', ES: 'Europe/Madrid', IT: 'Europe/Rome', AT: 'Europe/Vienna', PT: 'Europe/Lisbon', DK: 'Europe/Copenhagen',
  SE: 'Europe/Stockholm', FI: 'Europe/Helsinki', PL: 'Europe/Warsaw', CZ: 'Europe/Prague', GB: 'Europe/London', UK: 'Europe/London',
  CH: 'Europe/Zurich', NO: 'Europe/Oslo', US: 'America/New_York', CA: 'America/Toronto', AU: 'Australia/Sydney', NZ: 'Pacific/Auckland',
};
/** Recipient time zone from the registered-seat country (multi-zone countries fall back to their most populous zone). */
export function recipientTimezone(country: string | null | undefined, fallback = DEFAULT_TIMEZONE): string {
  return (country && COUNTRY_TZ[country.toUpperCase()]) || fallback;
}

async function nextLocalBoundary(db: Exec, now: Date, tz: string, unit: 'day' | 'hour' | 'month'): Promise<Date> {
  const rows = (await db.execute(sql`SELECT ((date_trunc(${unit}, ${now.toISOString()}::timestamptz AT TIME ZONE ${tz}) + ${'1 ' + unit}::interval) AT TIME ZONE ${tz}) AS t`)) as unknown as Array<{ t: string | Date }>;
  return new Date(rows[0].t);
}

/* =================================================================== quotas */

export interface QuotaResult { ok: boolean; count: number; day: string }
/**
 * Atomically add `n` to today's counter `key` only while it stays <= cap. Never exceeds the cap, even with
 * many concurrent callers (single INSERT ... ON CONFLICT DO UPDATE ... WHERE).
 */
export async function consumeQuota(key: string, cap: number, n = 1, opts: { db?: Exec; now?: Date; tz?: string } = {}): Promise<QuotaResult> {
  const db = opts.db ?? ownerDb();
  const day = localDay(opts.now ?? new Date(), opts.tz ?? DEFAULT_TIMEZONE);
  if (n <= 0) return { ok: true, count: await quotaUsed(key, { ...opts, db }), day };
  if (n > cap) return { ok: false, count: await quotaUsed(key, { ...opts, db }), day };
  const rows = (await db.execute(sql`
    INSERT INTO growth_daily_counters (day, key, count) VALUES (${day}::date, ${key}, ${n})
    ON CONFLICT (day, key) DO UPDATE SET count = growth_daily_counters.count + ${n}
      WHERE growth_daily_counters.count + ${n} <= ${cap}
    RETURNING count`)) as unknown as Array<{ count: number }>;
  if (rows[0]) return { ok: true, count: rows[0].count, day };
  return { ok: false, count: await quotaUsed(key, { ...opts, db }), day };
}
/** Give back unused quota (e.g. discovery returned fewer records than reserved). */
export async function releaseQuota(key: string, n: number, day: string, db: Exec = ownerDb()): Promise<void> {
  if (n <= 0) return;
  await db.execute(sql`UPDATE growth_daily_counters SET count = greatest(count - ${n}, 0) WHERE day = ${day}::date AND key = ${key}`);
}
export async function quotaUsed(key: string, opts: { db?: Exec; now?: Date; tz?: string } = {}): Promise<number> {
  const db = opts.db ?? ownerDb();
  const day = localDay(opts.now ?? new Date(), opts.tz ?? DEFAULT_TIMEZONE);
  const rows = (await db.execute(sql`SELECT count FROM growth_daily_counters WHERE day = ${day}::date AND key = ${key}`)) as unknown as Array<{ count: number }>;
  return rows[0]?.count ?? 0;
}
const hourKey = (now: Date, tz: string) => `email_hour:${String(localHour(now, tz)).padStart(2, '0')}`;

/** Job types whose daily quota is used up today (the runner does not claim them). */
export async function exhaustedJobTypes(s: GrowthSettings, db: Exec = ownerDb(), now: Date = new Date()): Promise<GrowthJobType[]> {
  const tz = s.config.timezone;
  const caps: Array<[GrowthJobType, QuotaKey, number]> = [
    ['discover', 'discovery', s.config.limits.discoveryPerDay],
    ['request_scan', 'scan', s.config.limits.scansPerDay],
    ['send_message', 'email', effectiveEmailCap(s.config, now)],
  ];
  const out: GrowthJobType[] = [];
  for (const [type, key, cap] of caps) if ((await quotaUsed(key, { db, now, tz })) >= cap) out.push(type);
  return out;
}

/* =================================================================== AI budget ledger */

export async function aiSpendThisMonthEur(opts: { db?: Exec; now?: Date; tz?: string; purpose?: AiPurpose } = {}): Promise<number> {
  const db = opts.db ?? ownerDb();
  const now = opts.now ?? new Date();
  const tz = opts.tz ?? DEFAULT_TIMEZONE;
  const rows = (await db.execute(sql`
    SELECT coalesce(sum(CASE status WHEN 'completed' THEN cost_eur WHEN 'reserved' THEN reserved_eur WHEN 'failed' THEN coalesce(cost_eur, 0) ELSE 0 END), 0)::float8 AS spent
    FROM growth_ai_usage
    WHERE created_at >= (date_trunc('month', ${now.toISOString()}::timestamptz AT TIME ZONE ${tz}) AT TIME ZONE ${tz})
      AND (${opts.purpose ?? null}::text IS NULL OR purpose::text = ${opts.purpose ?? null}::text)`)) as unknown as Array<{ spent: number }>;
  return Number(rows[0]?.spent ?? 0);
}

/** Close a reservation with the real usage reported by the API. */
export async function settleAiUsage(usageId: number, usage: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number; costEur: number; requestId?: string | null; priceVersion?: string | null; cacheKey?: string | null }, db: Db = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthAiUsage).set({
    status: 'completed', costEur: String(Math.max(0, usage.costEur)), inputTokens: usage.inputTokens, outputTokens: usage.outputTokens,
    cacheReadTokens: usage.cacheReadTokens ?? 0, cacheWriteTokens: usage.cacheWriteTokens ?? 0, requestId: usage.requestId ?? null,
    priceVersion: usage.priceVersion ?? null, cacheKey: usage.cacheKey ?? null, completedAt: sql`now()`,
  }).where(and(eq(schema.growthAiUsage.id, usageId), eq(schema.growthAiUsage.status, 'reserved'))).returning({ id: schema.growthAiUsage.id });
  return rows.length > 0;
}
/**
 * Close a reservation whose call failed. Pass costEur when the provider may have charged (unknown = pass the
 * reserved amount: the conservative choice). costEur 0/undefined marks it 'released' (nothing spent).
 */
export async function releaseAiReservation(usageId: number, opts: { error: string; costEur?: number }, db: Db = ownerDb()): Promise<void> {
  const charged = (opts.costEur ?? 0) > 0;
  await db.update(schema.growthAiUsage).set({
    status: charged ? 'failed' : 'released', costEur: charged ? String(opts.costEur) : null, error: opts.error.slice(0, 300), completedAt: sql`now()`,
  }).where(and(eq(schema.growthAiUsage.id, usageId), eq(schema.growthAiUsage.status, 'reserved')));
}

async function reserveAi(db: Db, s: GrowthSettings, ai: NonNullable<GateContext['ai']>, ctx: GateContext, now: Date): Promise<GateResult> {
  const cfg = s.config;
  const budget = effectiveAiBudgetEur(cfg);
  const est = Math.max(0, ai.estimatedCostEur);
  const tz = cfg.timezone;
  const result = await db.transaction(async (tx): Promise<GateResult & { spentAfter?: number }> => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('growth:ai_budget'))`);
    const spent = await aiSpendThisMonthEur({ db: tx, now, tz });
    if (spent + est > budget) {
      return { ok: false, reason: 'ai_budget_exceeded', message: `The monthly AI budget (EUR ${budget.toFixed(2)}) would be exceeded (spent EUR ${spent.toFixed(2)}).`, retryAt: await nextLocalBoundary(tx, now, tz, 'month') };
    }
    const shareCap = budget * cfg.budgets.aiTaskShares[ai.purpose];
    const spentPurpose = await aiSpendThisMonthEur({ db: tx, now, tz, purpose: ai.purpose });
    if (spentPurpose + est > shareCap) {
      return { ok: false, reason: 'ai_task_budget_exceeded', message: `The AI budget share for ${ai.purpose.replace('_', ' ')} (EUR ${shareCap.toFixed(2)}) is used up this month.`, retryAt: await nextLocalBoundary(tx, now, tz, 'month') };
    }
    if (ai.purpose === 'draft_message' && ai.businessId) {
      const [{ n }] = (await tx.execute(sql`SELECT count(*)::int AS n FROM growth_ai_usage WHERE purpose = 'draft_message' AND business_id = ${ai.businessId} AND status IN ('reserved', 'completed', 'failed')`)) as unknown as Array<{ n: number }>;
      if (n >= cfg.limits.maxDraftsPerLead) return { ok: false, reason: 'draft_cap', message: `This lead already had ${n} AI drafts (limit ${cfg.limits.maxDraftsPerLead}). Edit the last draft by hand.` };
    }
    const q = await consumeQuota('ai_call', cfg.limits.aiCallsPerDay, 1, { db: tx, now, tz });
    if (!q.ok) return { ok: false, reason: 'ai_daily_cap', message: `The daily limit of ${cfg.limits.aiCallsPerDay} AI calls is reached.`, retryAt: await nextLocalBoundary(tx, now, tz, 'day') };
    const [row] = await tx.insert(schema.growthAiUsage).values({
      purpose: ai.purpose, model: ai.model.slice(0, 80), status: 'reserved', reservedEur: est.toFixed(6),
      businessId: ai.businessId ?? null, messageId: ai.messageId ?? null, inboxMessageId: ai.inboxMessageId ?? null, jobId: ctx.actor.jobId ?? null,
    }).returning({ id: schema.growthAiUsage.id });
    return { ok: true, reservation: { aiUsageId: row.id, quota: [{ key: 'ai_call', n: 1, day: q.day }] }, spentAfter: spent + est };
  });
  if (result.ok && budget > 0 && result.spentAfter !== undefined && s.config.notifications.kinds.budget) {
    const month = localDay(now, tz).slice(0, 7);
    for (const pct of [50, 80, 100]) {
      if (result.spentAfter >= (budget * pct) / 100) {
        await notify({ kind: 'budget', severity: pct >= 100 ? 'critical' : pct >= 80 ? 'warning' : 'info', title: `AI budget ${pct}% used`, body: `AI spending this month has reached ${pct}% of the EUR ${budget.toFixed(2)} budget.`, dedupeKey: `ai_budget:${month}:${pct}` }, db);
      }
    }
  }
  if (result.ok) { const { spentAfter: _s, ...rest } = result; void _s; return rest; }
  return result;
}

/* =================================================================== autonomous readiness */

export interface ReadinessItem { key: string; label: string; ok: boolean; value: string; required: string }
export interface Readiness { ready: boolean; authorized: boolean; items: ReadinessItem[] }

export async function getAutonomousReadiness(db: Exec = ownerDb(), settings?: GrowthSettings, now: Date = new Date()): Promise<Readiness> {
  const s = settings ?? (await loadGrowthSettings(db));
  const cfg = s.config;
  const a = cfg.autonomous;
  const one = async <T>(q: ReturnType<typeof sql>): Promise<T> => ((await db.execute(q)) as unknown as T[])[0];
  const sends = await one<{ n: number }>(sql`SELECT count(*)::int AS n FROM growth_send_log WHERE approval_method = 'human' AND transport <> 'sandbox'`);
  const complaints = await one<{ n: number }>(sql`SELECT count(*)::int AS n FROM growth_message_events WHERE type = 'complained'`);
  const bounces = await one<{ bounced: number; sent: number }>(sql`
    SELECT count(*) FILTER (WHERE EXISTS (SELECT 1 FROM growth_message_events e WHERE e.message_id = l.message_id AND e.type = 'bounced_hard'))::int AS bounced,
           count(*)::int AS sent
    FROM growth_send_log l WHERE l.transport <> 'sandbox' AND l.sent_at > now() - interval '90 days'`);
  const acc = await one<{ ok: number; total: number }>(sql`SELECT count(*) FILTER (WHERE result = 'reproduced')::int AS ok, count(*)::int AS total FROM growth_finding_verifications WHERE method = 'human'`);
  const legal = await one<{ n: number }>(sql`SELECT count(*)::int AS n FROM growth_legal_reviews WHERE status = 'approved'`);

  const domainAuth = cfg.transport.domainAuth;
  const authFresh = !!domainAuth && domainAuth.spf === 'pass' && domainAuth.dkim === 'pass' && domainAuth.dmarc === 'pass' && now.getTime() - Date.parse(domainAuth.checkedAt) <= a.domainAuthMaxAgeDays * DAY_MS;
  const bounceRate = bounces.sent ? bounces.bounced / bounces.sent : 0;
  const accuracy = acc.total ? acc.ok / acc.total : 0;
  const missingId = missingSenderIdentity(cfg);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const items: ReadinessItem[] = [
    { key: 'real_transport_verified', label: 'A real mail transport is verified', ok: transportVerified(cfg, now), value: cfg.transport.kind === 'sandbox' ? 'sandbox only' : cfg.transport.verifiedAt ? `${cfg.transport.kind}, verified` : `${cfg.transport.kind}, not verified`, required: 'verified non-sandbox transport' },
    { key: 'domain_auth_passing', label: 'SPF, DKIM and DMARC pass', ok: authFresh, value: domainAuth ? `SPF ${domainAuth.spf}, DKIM ${domainAuth.dkim}, DMARC ${domainAuth.dmarc} (checked ${domainAuth.checkedAt.slice(0, 10)})` : 'never checked', required: `all pass, checked within ${a.domainAuthMaxAgeDays} days` },
    { key: 'real_send_enabled', label: 'Real sending enabled on the server', ok: realSendAllowedByEnv(), value: realSendAllowedByEnv() ? 'GROWTH_ALLOW_REAL_SEND=true' : 'GROWTH_ALLOW_REAL_SEND not set', required: 'GROWTH_ALLOW_REAL_SEND=true' },
    { key: 'sender_identity_complete', label: 'Sender identity complete', ok: missingId.length === 0, value: missingId.length ? `missing: ${missingId.join(', ')}` : 'complete', required: 'legal name, address, enterprise and VAT number, sender, reply-to, privacy notice' },
    { key: 'supervised_sends', label: 'Supervised real sends', ok: sends.n >= a.minSupervisedSends, value: String(sends.n), required: `>= ${a.minSupervisedSends}` },
    { key: 'complaint_rate', label: 'Complaints', ok: complaints.n === 0 && sends.n > 0, value: `${complaints.n} complaint(s)`, required: 'none' },
    { key: 'hard_bounce_rate', label: 'Hard-bounce rate (90 days)', ok: bounces.sent > 0 && bounceRate < a.maxHardBounceRate, value: `${pct(bounceRate)} of ${bounces.sent}`, required: `< ${pct(a.maxHardBounceRate)}` },
    { key: 'finding_accuracy', label: 'Finding accuracy (hand-verified)', ok: acc.total >= a.minHumanVerifications && accuracy >= a.minFindingAccuracy, value: `${pct(accuracy)} of ${acc.total}`, required: `>= ${pct(a.minFindingAccuracy)} over >= ${a.minHumanVerifications}` },
    { key: 'legal_review', label: 'At least one jurisdiction approved by a lawyer', ok: legal.n > 0, value: `${legal.n} approved`, required: '>= 1 (each message also needs its own jurisdiction approved)' },
  ];
  return { ready: items.every((i) => i.ok), authorized: s.mode === 'autonomous' && !!s.autonomousAuthorizedAt, items };
}

/* =================================================================== the gate */

const MANUAL_BLOCKS_SYSTEM: ReadonlySet<GrowthAction> = new Set<GrowthAction>(['discover', 'ingest', 'request_scan', 'ai_call', 'draft_message']);
const refuse = (reason: GateReason, message: string, retryAt?: Date): GateResult => ({ ok: false, reason, message, ...(retryAt ? { retryAt } : {}) });
const COMPLIANCE_MAX_AGE_MS = 10 * 60_000;

/**
 * THE gate. Call before every external or automated action; act only on { ok: true }.
 *   - 'apply_suppression' is always allowed (honouring an objection is never blocked, not even by the kill switch).
 *   - Everything else: kill switch, then mode, then the action's own checks.
 *   - { consume: true } reserves quota / AI budget atomically as the LAST step (only when every check passed).
 * The gate reads facts from the database itself (message, approval, evaluation, suppression); it does not trust
 * the caller for them.
 */
export async function canPerform(action: GrowthAction, ctx: GateContext, opts: { consume?: boolean; db?: Db } = {}): Promise<GateResult> {
  if (action === 'apply_suppression') return { ok: true };
  const db = opts.db ?? ownerDb();
  const now = ctx.now ?? new Date();
  const s = await loadGrowthSettings(db);
  const cfg = s.config;
  const tz = cfg.timezone;

  if (s.killSwitch) return refuse('kill_switch', `The growth kill switch is on${s.killSwitchReason ? ` (${s.killSwitchReason})` : ''}. Nothing runs until an admin releases it.`);
  if (s.mode === 'manual' && ctx.actor.initiatedBy === 'system' && MANUAL_BLOCKS_SYSTEM.has(action)) {
    return refuse('mode_manual', 'Manual mode: automatic work is paused. A staff member can still start it by hand.');
  }

  switch (action) {
    case 'poll_inbox':
    case 'ingest':
      return { ok: true };

    case 'discover': {
      const n = ctx.quantity ?? 0;
      if (!Number.isInteger(n) || n < 1) return refuse('invalid_context', 'discover needs a positive quantity.');
      const cap = cfg.limits.discoveryPerDay;
      if (!opts.consume) {
        return (await quotaUsed('discovery', { db, now, tz })) + n <= cap ? { ok: true } : refuse('daily_cap', `The daily discovery limit (${cap}) would be exceeded.`, await nextLocalBoundary(db, now, tz, 'day'));
      }
      const q = await consumeQuota('discovery', cap, n, { db, now, tz });
      return q.ok ? { ok: true, reservation: { quota: [{ key: 'discovery', n, day: q.day }] } } : refuse('daily_cap', `The daily discovery limit (${cap}) would be exceeded (${q.count} used).`, await nextLocalBoundary(db, now, tz, 'day'));
    }

    case 'request_scan':
    case 'draft_message': {
      let host = ctx.hostname ?? null;
      if (ctx.businessId) {
        const [b] = await db.select({ hostname: schema.growthBusinesses.hostname, status: schema.growthBusinesses.status }).from(schema.growthBusinesses).where(eq(schema.growthBusinesses.id, ctx.businessId)).limit(1);
        if (!b) return refuse('not_found', 'That business no longer exists.');
        if (b.status === 'do_not_contact') return refuse('suppressed', 'This business is marked do-not-contact.');
        host = host ?? b.hostname;
      }
      if (!host) return refuse('invalid_context', `${action} needs a business with a website.`);
      try {
        const sup = await isSuppressed({ hostname: host }, db);
        if (sup.matched.includes('scan_optout')) return refuse('scan_optout', 'The owner of this website asked not to be scanned or contacted.');
        if (sup.suppressed) return refuse('suppressed', 'This business is on the suppression list.');
      } catch (e) {
        if (e instanceof SuppressionKeyMissingError) return refuse('suppression_key_missing', e.message);
        throw e;
      }
      if (action === 'draft_message') return { ok: true };
      const cap = cfg.limits.scansPerDay;
      if (!opts.consume) {
        return (await quotaUsed('scan', { db, now, tz })) < cap ? { ok: true } : refuse('daily_cap', `The daily lead-scan limit (${cap}) is reached.`, await nextLocalBoundary(db, now, tz, 'day'));
      }
      const q = await consumeQuota('scan', cap, 1, { db, now, tz });
      return q.ok ? { ok: true, reservation: { quota: [{ key: 'scan', n: 1, day: q.day }] } } : refuse('daily_cap', `The daily lead-scan limit (${cap}) is reached.`, await nextLocalBoundary(db, now, tz, 'day'));
    }

    case 'ai_call': {
      const ai = ctx.ai;
      if (!ai || !(AI_PURPOSES as readonly string[]).includes(ai.purpose) || !Number.isFinite(ai.estimatedCostEur) || ai.estimatedCostEur < 0 || !ai.model) {
        return refuse('invalid_context', 'ai_call needs a purpose, a model and an estimated cost.');
      }
      if (!aiConfigured()) return refuse('ai_not_configured', 'AI is not configured (ANTHROPIC_API_KEY is empty). Write the message by hand, or ask the founder to configure it.');
      const budget = effectiveAiBudgetEur(cfg);
      if (budget <= 0) return refuse('ai_budget_exceeded', 'The AI budget is 0 (AI_MONTHLY_BUDGET_EUR is not set on the server, or the monthly budget setting is 0).');
      if (!opts.consume) {
        const spent = await aiSpendThisMonthEur({ db, now, tz });
        return spent + ai.estimatedCostEur <= budget ? { ok: true } : refuse('ai_budget_exceeded', `The monthly AI budget (EUR ${budget.toFixed(2)}) would be exceeded.`, await nextLocalBoundary(db, now, tz, 'month'));
      }
      return reserveAi(db, s, ai, ctx, now);
    }

    case 'send_message':
      return gateSend(db, s, ctx, now, !!opts.consume);
  }
  return refuse('invalid_context', `Unknown action ${String(action)}.`);
}

async function gateSend(db: Db, s: GrowthSettings, ctx: GateContext, now: Date, consume: boolean): Promise<GateResult> {
  const cfg = s.config;
  const tz = cfg.timezone;
  if (!ctx.messageId || !ctx.transport) return refuse('invalid_context', 'send_message needs messageId and transport.');
  const [m] = await db.select({ msg: schema.growthMessages, biz: schema.growthBusinesses }).from(schema.growthMessages)
    .innerJoin(schema.growthBusinesses, eq(schema.growthBusinesses.id, schema.growthMessages.businessId))
    .where(eq(schema.growthMessages.id, ctx.messageId)).limit(1);
  if (!m) return refuse('not_found', 'That message no longer exists.');
  const msg = m.msg, biz = m.biz;
  if (!['approved', 'scheduled', 'sending'].includes(msg.status)) return refuse('message_state', `The message is ${msg.status}, not approved.`);

  // Transport: must be the configured one; a real one needs the server flag and a verified set-up.
  if (ctx.transport.kind !== cfg.transport.kind) return refuse('transport_mismatch', `The configured transport is "${cfg.transport.kind}", not "${ctx.transport.kind}".`);
  if (ctx.transport.isReal) {
    if (!realSendAllowedByEnv()) return refuse('real_send_disabled', 'Real sending is disabled on this server (GROWTH_ALLOW_REAL_SEND is not "true").');
    if (!transportVerified(cfg, now)) return refuse('transport_not_verified', 'The real mail transport is not verified (SPF, DKIM and DMARC must pass and an admin must confirm it).');
  } else if (ctx.transport.kind !== 'sandbox') {
    return refuse('transport_mismatch', 'Only the sandbox transport may be used without real sending.');
  }

  const missing = missingSenderIdentity(cfg);
  if (missing.length) return refuse('sender_identity_incomplete', `The sender identity is incomplete (${missing.join(', ')}). Every commercial email must identify us.`);

  // Approval.
  if (msg.approvalMethod === 'human') {
    if (!msg.approvedAt || !msg.approvedBy) return refuse('not_approved', 'A person must approve this message first.');
  } else if (msg.approvalMethod === 'autonomous') {
    if (msg.kind === 'reply') return refuse('not_approved', 'Replies are always approved by a person.');
    if (s.mode !== 'autonomous' || !s.autonomousAuthorizedAt) return refuse('mode_not_autonomous', 'Autonomous sending is not authorised; a person must approve this message.');
    const allowed = msg.kind === 'initial' ? cfg.approvals.autonomousMayApproveInitial : cfg.approvals.autonomousMayApproveFollowups;
    if (!allowed) return refuse('not_approved', `Settings require a person to approve ${msg.kind} messages.`);
    const readiness = await getAutonomousReadiness(db, s, now);
    if (!readiness.ready) return refuse('autonomous_prerequisites', `Autonomous prerequisites are no longer met: ${readiness.items.filter((i) => !i.ok).map((i) => i.label).join('; ')}.`);
  } else {
    return refuse('not_approved', 'A person must approve this message first.');
  }

  // Compliance: a send-time evaluation of THIS message, fresh, and sendable.
  if (msg.kind !== 'reply') {
    const [ev] = await db.select().from(schema.growthEligibilityEvaluations)
      .where(and(eq(schema.growthEligibilityEvaluations.messageId, msg.id), eq(schema.growthEligibilityEvaluations.purpose, 'send')))
      .orderBy(desc(schema.growthEligibilityEvaluations.evaluatedAt)).limit(1);
    if (!ev || ev.contactId !== msg.contactId) return refuse('compliance_missing', 'The compliance check must run for this message immediately before sending.');
    if (now.getTime() - ev.evaluatedAt.getTime() > COMPLIANCE_MAX_AGE_MS) return refuse('compliance_stale', 'The compliance check is older than 10 minutes; run it again before sending.');
    if (ev.decision === 'block') return refuse('compliance_blocked', `Compliance blocks this contact (${ev.ruleId}).`);
    if (ev.decision === 'review_only') return refuse('compliance_review_only', `Compliance needs a human to resolve this contact first (${ev.ruleId}); it cannot be sent by the system.`);
    if (msg.approvalMethod === 'autonomous') {
      if (ev.decision !== 'allow_auto') return refuse('not_approved', 'Compliance allows this contact only with a person\'s approval.');
      const [lr] = await db.select().from(schema.growthLegalReviews).where(eq(schema.growthLegalReviews.jurisdiction, ev.jurisdiction)).limit(1);
      if (!lr || lr.status !== 'approved' || lr.rulesVersion !== ev.rulesVersion) return refuse('legal_review_pending', `No lawyer approval is recorded for ${ev.jurisdiction} and rules version ${ev.rulesVersion}.`);
    }
  }

  // Suppression (address, domain, scan opt-out) and recorded objections.
  const to = msg.toEmail;
  if (!to) return refuse('invalid_context', 'The message has no recipient.');
  const toDomain = registrableDomain(to.slice(to.lastIndexOf('@') + 1));
  try {
    const sup = await isSuppressed({ email: to, hostname: biz.hostname }, db);
    if (sup.matched.includes('scan_optout')) return refuse('scan_optout', 'The owner of this website asked not to be scanned or contacted.');
    if (sup.suppressed) return refuse('suppressed', 'The recipient or its domain is on the suppression list.');
  } catch (e) {
    if (e instanceof SuppressionKeyMissingError) return refuse('suppression_key_missing', e.message);
    throw e;
  }
  const objections = (await db.execute(sql`
    SELECT 1 AS x FROM growth_message_events WHERE business_id = ${biz.id} AND type IN ('unsubscribed', 'complained')
    UNION ALL
    SELECT 1 FROM growth_inbox_messages WHERE business_id = ${biz.id} AND classification::text = ANY(${sql.param([...OBJECTION_CLASSES])}::text[])
    LIMIT 1`)) as unknown as unknown[];
  if (objections.length) return refuse('objection_recorded', 'This business objected or complained. It is never contacted again.');

  // Touch limits (durable: counted from the pseudonymous send log, which survives erasure) and follow-up policy.
  if (msg.kind !== 'reply' && toDomain) {
    const key = suppressionKeys()[0];
    const dh = domainHash(toDomain, key);
    if (!dh) return refuse('invalid_context', 'The recipient domain could not be determined.');
    const [touch] = (await db.execute(sql`
      SELECT count(*) FILTER (WHERE kind IN ('initial', 'followup') AND sent_at > ${now.toISOString()}::timestamptz - make_interval(days => ${cfg.retention.recontactCooldownDays}))::int AS touches,
             max(sent_at) AS last_sent
      FROM growth_send_log WHERE domain_hash = ${dh}`)) as unknown as Array<{ touches: number; last_sent: string | Date | null }>;
    if (touch.touches >= cfg.limits.maxTouchesPerDomain) return refuse('touch_limit', `This domain already received ${touch.touches} message(s); the limit is ${cfg.limits.maxTouchesPerDomain} (then ${Math.round(cfg.retention.recontactCooldownDays / 365)} years without contact).`);
    if (msg.kind === 'initial' && touch.last_sent) {
      const last = new Date(touch.last_sent);
      const until = new Date(last.getTime() + cfg.limits.initialCooldownDaysPerDomain * DAY_MS);
      if (until > now) return refuse('domain_cooldown', `This domain received a message on ${last.toISOString().slice(0, 10)}; no new first message before ${until.toISOString().slice(0, 10)}.`, until);
    }
    if (msg.kind === 'followup') {
      if (cfg.followUps.max < 1) return refuse('followup_policy', 'Follow-ups are switched off in the settings.');
      if (!msg.parentMessageId) return refuse('followup_policy', 'A follow-up must belong to a sent first message.');
      const [parent] = await db.select({ status: schema.growthMessages.status, sentAt: schema.growthMessages.sentAt }).from(schema.growthMessages).where(eq(schema.growthMessages.id, msg.parentMessageId)).limit(1);
      if (!parent || parent.status !== 'sent' || !parent.sentAt) return refuse('followup_policy', 'The first message was not sent.');
      const [{ n }] = (await db.execute(sql`SELECT count(*)::int AS n FROM growth_messages WHERE parent_message_id = ${msg.parentMessageId} AND kind = 'followup' AND status = 'sent' AND id <> ${msg.id}`)) as unknown as Array<{ n: number }>;
      if (n >= cfg.followUps.max) return refuse('followup_policy', 'The follow-up for this message was already sent.');
      const replied = (await db.execute(sql`SELECT 1 AS x FROM growth_inbox_messages WHERE business_id = ${biz.id} AND received_at > ${parent.sentAt.toISOString()}::timestamptz LIMIT 1`)) as unknown as unknown[];
      if (replied.length) return refuse('followup_policy', 'They replied; answer the reply instead of sending a follow-up.');
      const rtz = msg.recipientTimezone ?? recipientTimezone(biz.country);
      const bd = businessDaysBetween(parent.sentAt, now, rtz);
      if (bd < cfg.followUps.minBusinessDays) return refuse('followup_policy', `A follow-up may go out at the earliest ${cfg.followUps.minBusinessDays} business days after the first message (now ${bd}).`, new Date(now.getTime() + DAY_MS));
      if (bd > cfg.followUps.maxBusinessDays) return refuse('followup_policy', `The follow-up window (${cfg.followUps.minBusinessDays}-${cfg.followUps.maxBusinessDays} business days) has passed.`);
    }
  }

  // Recipient-local business hours (replies to someone who wrote to us are not held back).
  if (msg.kind !== 'reply') {
    const rtz = msg.recipientTimezone ?? recipientTimezone(biz.country);
    if (!isWithinSendWindow(now, rtz, cfg.sendWindow)) {
      return refuse('outside_send_window', 'Outside the recipient\'s business hours.', nextSendWindowStart(now, rtz, cfg.sendWindow) ?? undefined);
    }
  }

  // Quotas last.
  const cap = effectiveEmailCap(cfg, now);
  if (cap <= 0) return refuse('daily_cap', cfg.transport.kind === 'sandbox' ? 'The daily outbox limit is 0.' : 'Emails per day is 0 until a real transport is verified.');
  const hourCap = cfg.limits.emailsPerHour;
  if (!consume) {
    if ((await quotaUsed('email', { db, now, tz })) >= cap) return refuse('daily_cap', `The daily email limit (${cap}) is reached.`, await nextLocalBoundary(db, now, tz, 'day'));
    if ((await quotaUsed(hourKey(now, tz), { db, now, tz })) >= hourCap) return refuse('hourly_cap', `The hourly email limit (${hourCap}) is reached.`, await nextLocalBoundary(db, now, tz, 'hour'));
    return { ok: true };
  }
  const d = await consumeQuota('email', cap, 1, { db, now, tz });
  if (!d.ok) return refuse('daily_cap', `The daily email limit (${cap}) is reached.`, await nextLocalBoundary(db, now, tz, 'day'));
  const hk = hourKey(now, tz);
  const h = await consumeQuota(hk, hourCap, 1, { db, now, tz });
  if (!h.ok) { await releaseQuota('email', 1, d.day, db); return refuse('hourly_cap', `The hourly email limit (${hourCap}) is reached.`, await nextLocalBoundary(db, now, tz, 'hour')); }
  return { ok: true, reservation: { quota: [{ key: 'email', n: 1, day: d.day }, { key: 'email_hour', n: 1, day: h.day }] } };
}

/** Give back everything a { consume: true } gate reserved, when the action did not happen (e.g. send failed before transmission). */
export async function releaseReservation(res: GateResult, opts: { error?: string; db?: Db; now?: Date; tz?: string } = {}): Promise<void> {
  if (!res.ok || !res.reservation) return;
  const db = opts.db ?? ownerDb();
  for (const q of res.reservation.quota ?? []) {
    const key = q.key === 'email_hour' ? hourKey(opts.now ?? new Date(), opts.tz ?? DEFAULT_TIMEZONE) : q.key;
    await releaseQuota(key, q.n, q.day, db);
  }
  if (res.reservation.aiUsageId) await releaseAiReservation(res.reservation.aiUsageId, { error: opts.error ?? 'not performed' }, db);
}

/* =================================================================== admin mutations */

export class SettingsError extends Error {
  constructor(public code: 'invalid' | 'conflict' | 'refused', message: string, public issues: string[] = []) { super(message); this.name = 'SettingsError'; }
}

type DeepPartial<T> = { [K in keyof T]?: T[K] extends Array<unknown> ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };
export type GrowthConfigPatch = DeepPartial<GrowthConfig>;

function isPlain(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isPlain(base) || !isPlain(patch)) return patch === undefined ? base : patch;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) out[k] = deepMerge(base[k], v);
  return out;
}
function flatten(v: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (isPlain(v)) { for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out); }
  else out[prefix] = v;
  return out;
}

/** For numeric settings: the direction that is SAFE (less outreach, less spend, stricter checks). */
const SAFE_NUMERIC_DIRECTION: Array<[RegExp, 'down' | 'up']> = [
  [/^limits\.(discoveryPerDay|scansPerDay|emailsPerDay|emailsPerHour|sandboxEmailsPerDay|aiCallsPerDay|maxDraftsPerLead|maxTouchesPerDomain)$/, 'down'],
  [/^limits\.initialCooldownDaysPerDomain$/, 'up'],
  [/^concurrency\./, 'down'],
  [/^budgets\./, 'down'],
  [/^targeting\.minScore$/, 'up'],
  [/^followUps\.(max|maxBusinessDays)$/, 'down'],
  [/^followUps\.minBusinessDays$/, 'up'],
  [/^approvals\.bulkApproveMax$/, 'down'],
  [/^autonomous\.(minSupervisedSends|minFindingAccuracy|minHumanVerifications)$/, 'up'],
  [/^autonomous\.(maxHardBounceRate|domainAuthMaxAgeDays)$/, 'down'],
  [/^retention\.(prospectNoReplyDays|unnotifiedDays)$/, 'down'],
  [/^retention\.recontactCooldownDays$/, 'up'],
];
/** Paths of a change that loosens a limit, widens targeting, or touches identity/transport/time: step-up needed. */
export function riskyChanges(before: GrowthConfig, after: GrowthConfig): string[] {
  const a = flatten(before), b = flatten(after);
  const risky: string[] = [];
  for (const path of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[path], y = b[path];
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    if (path.startsWith('notifications.')) continue;
    const dir = SAFE_NUMERIC_DIRECTION.find(([re]) => re.test(path))?.[1];
    if (dir && (typeof x === 'number' || x === undefined) && typeof y === 'number') {
      const from = typeof x === 'number' ? x : path.startsWith('concurrency.') ? DEFAULT_CONCURRENCY[path.slice(12) as GrowthJobType] ?? 0 : 0;
      if ((dir === 'down' && y <= from) || (dir === 'up' && y >= from)) continue;
      risky.push(path); continue;
    }
    if (/^approvals\.autonomousMayApprove/.test(path) && x === true && y === false) continue;
    if (path === 'targeting.minSeverity' && SEVERITY_ORDER.indexOf(y as never) >= SEVERITY_ORDER.indexOf(x as never)) continue;
    if (/^targeting\.(countries|languages)$/.test(path) && Array.isArray(x) && Array.isArray(y) && y.length > 0 && y.every((v) => x.includes(v))) continue;
    if (path === 'targeting.industries' && Array.isArray(x) && Array.isArray(y) && y.length > 0 && (x.length === 0 || y.every((v) => x.includes(v)))) continue;
    risky.push(path);
  }
  return risky.sort();
}
function stepUpActionFor(paths: string[]): StepUpAction {
  if (paths.some((p) => p.startsWith('sender.'))) return 'change_sender_identity';
  if (paths.some((p) => p.startsWith('transport.') || p.startsWith('inbox.'))) return 'change_transport';
  return 'raise_limits';
}

/**
 * Change settings. Admin only (elevated session); loosening anything needs a step-up. Optimistic concurrency:
 * pass expectedVersion from the form to refuse overwriting someone else's change.
 */
export async function updateGrowthConfig(patch: GrowthConfigPatch, actor: AdminActor, opts: { expectedVersion?: number; db?: Db } = {}): Promise<GrowthSettings> {
  const db = opts.db ?? ownerDb();
  await assertElevated(actor, db);
  const current = await loadGrowthSettings(db);
  if (opts.expectedVersion !== undefined && opts.expectedVersion !== current.version) throw new SettingsError('conflict', 'The settings were changed by someone else. Reload and try again.');
  if (isPlain(patch) && ('transport' in patch && isPlain(patch.transport) && ('verifiedAt' in patch.transport || 'verifiedBy' in patch.transport || 'domainAuth' in patch.transport))) {
    throw new SettingsError('refused', 'Transport verification is recorded with recordTransportVerification(), not edited directly.');
  }
  const parsed = growthConfigSchema.safeParse(deepMerge(current.config, patch));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new SettingsError('invalid', `Invalid settings: ${issues.slice(0, 3).join('; ')}`, issues);
  }
  const next = parsed.data;
  if (next.limits.emailsPerDay > 0 && !transportVerified(next)) {
    throw new SettingsError('refused', 'Emails per day must stay 0 until a real mail transport is verified (SPF, DKIM and DMARC passing).');
  }
  const risky = riskyChanges(current.config, next);
  if (risky.length) await assertRecentStepUp(actor, stepUpActionFor(risky), db);
  const changed = Object.entries(flatten(next)).filter(([k, v]) => JSON.stringify(flatten(current.config)[k]) !== JSON.stringify(v)).map(([k]) => k);
  if (!changed.length) return current;
  const rows = await db.update(schema.growthSettings).set({ config: next as unknown as Record<string, unknown>, version: sql`${schema.growthSettings.version} + 1`, updatedBy: actor.userId, updatedAt: sql`now()` })
    .where(and(eq(schema.growthSettings.id, 1), eq(schema.growthSettings.version, current.version))).returning({ v: schema.growthSettings.version });
  if (!rows.length) throw new SettingsError('conflict', 'The settings were changed by someone else. Reload and try again.');
  const before = flatten(current.config), after = flatten(next);
  await growthAudit({
    action: 'growth.settings.update', userId: actor.userId, ipHash: actor.ipHash, targetType: 'growth_settings', targetId: '1',
    meta: { changed, risky, values: Object.fromEntries(changed.filter((k) => !k.startsWith('sender.')).map((k) => [k, { from: before[k] ?? null, to: after[k] ?? null }])), version: rows[0].v },
  });
  return loadGrowthSettings(db);
}

/** Stop everything now. Any elevated admin, or the system (e.g. on a complaint). No step-up: stopping must be easy. */
export async function engageKillSwitch(reason: string, actor: AdminActor | 'system', db: Db = ownerDb()): Promise<void> {
  if (actor !== 'system') await assertElevated(actor, db);
  const userId = actor === 'system' ? null : actor.userId;
  const r = reason.trim().slice(0, 300) || 'no reason given';
  await db.update(schema.growthSettings).set({ killSwitch: true, killSwitchReason: r, killSwitchChangedAt: sql`now()`, killSwitchChangedBy: userId, version: sql`${schema.growthSettings.version} + 1`, updatedAt: sql`now()` }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.kill_switch.engage', userId, ipHash: actor === 'system' ? null : actor.ipHash, meta: { reason: r, by: actor === 'system' ? 'system' : 'staff' } });
  await notify({ kind: 'kill_switch', severity: 'critical', title: 'Growth kill switch engaged', body: `All growth jobs and external actions are stopped. Reason: ${r}`, meta: { by: actor === 'system' ? 'system' : 'staff' } }, db);
}

/** Resume. Requires a step-up. */
export async function releaseKillSwitch(actor: AdminActor, db: Db = ownerDb()): Promise<void> {
  await assertRecentStepUp(actor, 'release_kill_switch', db);
  await db.update(schema.growthSettings).set({ killSwitch: false, killSwitchReason: null, killSwitchChangedAt: sql`now()`, killSwitchChangedBy: actor.userId, version: sql`${schema.growthSettings.version} + 1`, updatedAt: sql`now()` }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.kill_switch.release', userId: actor.userId, ipHash: actor.ipHash });
  await notify({ kind: 'kill_switch', severity: 'warning', title: 'Growth kill switch released', body: 'Growth jobs resume within seconds.' }, db);
}

/** manual <-> supervised. Leaving autonomous is always allowed (and revokes the authorisation). Entering it: authorizeAutonomous(). */
export async function setGrowthMode(mode: Exclude<GrowthMode, 'autonomous'>, actor: AdminActor, db: Db = ownerDb()): Promise<void> {
  const current = await loadGrowthSettings(db);
  if (current.mode === mode) { await assertElevated(actor, db); return; }
  const loosening = current.mode === 'manual' && mode === 'supervised';
  if (loosening) await assertRecentStepUp(actor, 'change_mode', db); else await assertElevated(actor, db);
  await db.update(schema.growthSettings).set({ mode, autonomousAuthorizedBy: null, autonomousAuthorizedAt: null, autonomousAuthorization: null, version: sql`${schema.growthSettings.version} + 1`, updatedBy: actor.userId, updatedAt: sql`now()` }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.mode.change', userId: actor.userId, ipHash: actor.ipHash, meta: { from: current.mode, to: mode } });
  await notify({ kind: 'mode', severity: current.mode === 'autonomous' ? 'warning' : 'info', title: `Growth mode: ${mode}`, body: `Mode changed from ${current.mode} to ${mode}.` }, db);
}

export type AuthorizeResult = { ok: true } | { ok: false; message: string; readiness?: Readiness };
/**
 * The founder's explicit, recorded authorisation of autonomous sending: typed confirmation + fresh second factor
 * + every prerequisite met. Recorded in growth_settings (who, when, what they typed, readiness snapshot).
 */
export async function authorizeAutonomous(actor: AdminActor, typedConfirmation: string, db: Db = ownerDb()): Promise<AuthorizeResult> {
  await assertRecentStepUp(actor, 'enable_autonomous', db);
  if (typedConfirmation.trim() !== AUTONOMOUS_CONFIRMATION_TEXT) return { ok: false, message: `Type exactly: ${AUTONOMOUS_CONFIRMATION_TEXT}` };
  const s = await loadGrowthSettings(db);
  if (s.killSwitch) return { ok: false, message: 'Release the kill switch first.' };
  const readiness = await getAutonomousReadiness(db, s);
  if (!readiness.ready) {
    await growthAudit({ action: 'growth.autonomous.refused', userId: actor.userId, ipHash: actor.ipHash, meta: { failing: readiness.items.filter((i) => !i.ok).map((i) => i.key) } });
    return { ok: false, message: 'Not all prerequisites are met.', readiness };
  }
  const el = await assertElevated(actor, db);
  await db.update(schema.growthSettings).set({
    mode: 'autonomous', autonomousAuthorizedBy: actor.userId, autonomousAuthorizedAt: sql`now()`,
    autonomousAuthorization: { typedConfirmation: typedConfirmation.trim(), stepUpAt: el.stepUpAt?.toISOString() ?? '', readiness: readiness.items.map((i) => ({ key: i.key, ok: i.ok, value: i.value })) },
    version: sql`${schema.growthSettings.version} + 1`, updatedBy: actor.userId, updatedAt: sql`now()`,
  }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.autonomous.authorize', userId: actor.userId, ipHash: actor.ipHash, meta: { readiness: readiness.items.map((i) => `${i.key}=${i.value}`) } });
  await notify({ kind: 'mode', severity: 'critical', title: 'Autonomous sending authorised', body: 'Messages that compliance marks allow_auto, in lawyer-approved jurisdictions, may now be sent without per-message approval (if the approval settings allow it).' }, db);
  return { ok: true };
}

/** Back to supervised. Any elevated admin, or the system (e.g. when a prerequisite fails). */
export async function revokeAutonomous(reason: string, actor: AdminActor | 'system', db: Db = ownerDb()): Promise<void> {
  if (actor !== 'system') await assertElevated(actor, db);
  const userId = actor === 'system' ? null : actor.userId;
  await db.update(schema.growthSettings).set({ mode: 'supervised', autonomousAuthorizedBy: null, autonomousAuthorizedAt: null, autonomousAuthorization: null, version: sql`${schema.growthSettings.version} + 1`, updatedBy: userId, updatedAt: sql`now()` }).where(and(eq(schema.growthSettings.id, 1), eq(schema.growthSettings.mode, 'autonomous')));
  await growthAudit({ action: 'growth.autonomous.revoke', userId, meta: { reason: reason.slice(0, 300), by: actor === 'system' ? 'system' : 'staff' } });
  await notify({ kind: 'mode', severity: 'warning', title: 'Autonomous sending revoked', body: `Back to supervised mode. Reason: ${reason.slice(0, 300)}` }, db);
}

/**
 * Record that a real transport works: requires a step-up, a non-sandbox kind and a domain-auth check that passed
 * within the last 24 hours (MailTransport.checkDomainAuth()). Development never reaches this (no real sends).
 */
export async function recordTransportVerification(actor: AdminActor, input: { kind: string; domainAuth: { spf: 'pass' | 'fail' | 'unknown'; dkim: 'pass' | 'fail' | 'unknown'; dmarc: 'pass' | 'fail' | 'unknown'; checkedAt: Date; detail: string } }, db: Db = ownerDb()): Promise<void> {
  await assertRecentStepUp(actor, 'change_transport', db);
  const a = input.domainAuth;
  if (input.kind === 'sandbox') throw new SettingsError('refused', 'The sandbox outbox is not a real transport.');
  if (a.spf !== 'pass' || a.dkim !== 'pass' || a.dmarc !== 'pass') throw new SettingsError('refused', `SPF, DKIM and DMARC must all pass (now: SPF ${a.spf}, DKIM ${a.dkim}, DMARC ${a.dmarc}).`);
  if (Date.now() - a.checkedAt.getTime() > DAY_MS) throw new SettingsError('refused', 'Run the domain check again; it must be less than 24 hours old.');
  const s = await loadGrowthSettings(db);
  const next = growthConfigSchema.parse({ ...s.config, transport: { kind: input.kind, verifiedAt: new Date().toISOString(), verifiedBy: actor.userId, domainAuth: { ...a, checkedAt: a.checkedAt.toISOString(), detail: a.detail.slice(0, 500) } } });
  await db.update(schema.growthSettings).set({ config: next as unknown as Record<string, unknown>, version: sql`${schema.growthSettings.version} + 1`, updatedBy: actor.userId, updatedAt: sql`now()` }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.transport.verify', userId: actor.userId, ipHash: actor.ipHash, meta: { kind: input.kind, spf: a.spf, dkim: a.dkim, dmarc: a.dmarc } });
}

/** Store a fresh domain-auth check (system or admin). Only facts: a failing check makes the transport unverified. */
export async function recordDomainAuthCheck(result: { spf: 'pass' | 'fail' | 'unknown'; dkim: 'pass' | 'fail' | 'unknown'; dmarc: 'pass' | 'fail' | 'unknown'; checkedAt: Date; detail: string }, db: Db = ownerDb()): Promise<void> {
  const s = await loadGrowthSettings(db);
  const next = growthConfigSchema.parse({ ...s.config, transport: { ...s.config.transport, domainAuth: { ...result, checkedAt: result.checkedAt.toISOString(), detail: result.detail.slice(0, 500) } } });
  await db.update(schema.growthSettings).set({ config: next as unknown as Record<string, unknown>, version: sql`${schema.growthSettings.version} + 1`, updatedAt: sql`now()` }).where(eq(schema.growthSettings.id, 1));
  await growthAudit({ action: 'growth.transport.domain_check', userId: null, meta: { spf: result.spf, dkim: result.dkim, dmarc: result.dmarc } });
  const pass = result.spf === 'pass' && result.dkim === 'pass' && result.dmarc === 'pass';
  if (!pass && s.config.transport.kind !== 'sandbox') {
    await notify({ kind: 'security', severity: 'critical', title: 'Mail authentication failing', body: `SPF ${result.spf}, DKIM ${result.dkim}, DMARC ${result.dmarc}. Real sending stops until it passes again.` }, db);
    if (s.mode === 'autonomous') await revokeAutonomous('mail authentication check failed', 'system', db);
  }
}

/** A lawyer's decision for one jurisdiction and rules version. Requires a step-up. */
export async function recordLegalReview(actor: AdminActor, input: { jurisdiction: string; status: 'pending' | 'approved' | 'rejected'; rulesVersion: string; reviewer: string | null; reviewedAt: string | null; notes: string | null }, db: Db = ownerDb()): Promise<void> {
  await assertRecentStepUp(actor, 'record_legal_review', db);
  const v = z.object({
    jurisdiction: z.string().regex(/^[A-Z]{2}$/), status: z.enum(['pending', 'approved', 'rejected']), rulesVersion: z.string().min(1).max(60),
    reviewer: z.string().min(2).max(200).nullable(), reviewedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), notes: z.string().max(4000).nullable(),
  }).refine((x) => x.status !== 'approved' || (x.reviewer && x.reviewedAt), 'An approval needs the reviewer and the review date.').parse(input);
  await db.insert(schema.growthLegalReviews).values({ ...v, recordedBy: actor.userId })
    .onConflictDoUpdate({ target: schema.growthLegalReviews.jurisdiction, set: { status: v.status, rulesVersion: v.rulesVersion, reviewer: v.reviewer, reviewedAt: v.reviewedAt, notes: v.notes, recordedBy: actor.userId, recordedAt: sql`now()` } });
  await growthAudit({ action: 'growth.legal_review.record', userId: actor.userId, ipHash: actor.ipHash, targetType: 'jurisdiction', targetId: v.jurisdiction, meta: { status: v.status, rulesVersion: v.rulesVersion } });
}
