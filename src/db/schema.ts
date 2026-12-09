/** Typed mirror of migrations/*.sql (the SQL files are the source of truth). */
import { pgTable, pgEnum, uuid, text, boolean, timestamp, integer, jsonb, bigserial, numeric, primaryKey } from 'drizzle-orm/pg-core';
import type { Evidence, ScanLimits, ScanProgress, ScanStats, ScoreBreakdown } from '@/engine/types';

export const planTier = pgEnum('plan_tier', ['free', 'starter', 'professional', 'studio', 'agency']);
export const orgKind = pgEnum('org_kind', ['business', 'agency']);
export const memberRole = pgEnum('member_role', ['owner', 'admin', 'member', 'viewer']);
export const scanKind = pgEnum('scan_kind', ['public', 'authorized']);
export const scanOrigin = pgEnum('scan_origin', ['free', 'dashboard', 'scheduled', 'retest', 'lead']);
export const scanStatus = pgEnum('scan_status', ['queued', 'running', 'completed', 'failed', 'blocked', 'canceled']);
export const checkStatus = pgEnum('check_status', ['passed', 'failed', 'suspected', 'untested', 'not_applicable']);
export const severityEnum = pgEnum('severity', ['critical', 'high', 'medium', 'low']);
export const confidenceEnum = pgEnum('confidence', ['confirmed', 'suspected']);
export const difficultyEnum = pgEnum('difficulty', ['easy', 'moderate', 'hard']);
export const issueStatus = pgEnum('issue_status', ['open', 'resolved', 'ignored']);
export const siteSchedule = pgEnum('site_schedule', ['manual', 'weekly', 'daily']);
export const leadStatus = pgEnum('lead_status', ['new', 'scanned', 'reviewed', 'approved', 'contacted', 'replied', 'won', 'lost', 'do_not_contact']);

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const id = () => uuid('id').primaryKey().defaultRandom();

export const users = pgTable('users', {
  id: id(), email: text('email').notNull().unique(), name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(), isStaff: boolean('is_staff').notNull().default(false),
  locale: text('locale').notNull().default('en'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: id(), tokenHash: text('token_hash').notNull().unique(), userId: uuid('user_id').notNull(),
  activeOrgId: uuid('active_org_id'), ipHash: text('ip_hash'), userAgent: text('user_agent'),
  createdAt: ts('created_at').notNull().defaultNow(), expiresAt: ts('expires_at').notNull(),
});

export interface OrgBranding { logoKey?: string; accentColor?: string; reportFooter?: string; displayName?: string }
export const organizations = pgTable('organizations', {
  id: id(), name: text('name').notNull(), slug: text('slug').notNull().unique(),
  kind: orgKind('kind').notNull().default('business'), plan: planTier('plan').notNull().default('free'),
  branding: jsonb('branding').$type<OrgBranding>().notNull().default({}),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  isDemo: boolean('is_demo').notNull().default(false), createdAt: ts('created_at').notNull().defaultNow(),
});

export const memberships = pgTable('memberships', {
  orgId: uuid('org_id').notNull(), userId: uuid('user_id').notNull(),
  role: memberRole('role').notNull().default('member'), createdAt: ts('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.orgId, t.userId] })]);

export const sites = pgTable('sites', {
  id: id(), orgId: uuid('org_id').notNull(), name: text('name').notNull(), url: text('url').notNull(),
  hostname: text('hostname').notNull(), clientName: text('client_name'),
  verificationToken: text('verification_token').notNull(), verifiedAt: ts('verified_at'),
  verificationMethod: text('verification_method'), schedule: siteSchedule('schedule').notNull().default('manual'),
  nextScanAt: ts('next_scan_at'), settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
  lastScanId: uuid('last_scan_id'), lastScore: integer('last_score'), archivedAt: ts('archived_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const scans = pgTable('scans', {
  id: id(), orgId: uuid('org_id'), siteId: uuid('site_id'), createdBy: uuid('created_by'),
  targetUrl: text('target_url').notNull(), hostname: text('hostname').notNull(),
  kind: scanKind('kind').notNull().default('public'), origin: scanOrigin('origin').notNull(),
  status: scanStatus('status').notNull().default('queued'),
  limits: jsonb('limits').$type<ScanLimits>().notNull(),
  progress: jsonb('progress').$type<Partial<ScanProgress>>().notNull().default({}),
  stats: jsonb('stats').$type<Partial<ScanStats>>().notNull().default({}),
  score: integer('score'), scoreBreakdown: jsonb('score_breakdown').$type<ScoreBreakdown>(),
  error: text('error'), attempts: integer('attempts').notNull().default(0), lockedBy: text('locked_by'),
  heartbeatAt: ts('heartbeat_at'), shareToken: text('share_token').unique(), shareExpiresAt: ts('share_expires_at'),
  requesterIpHash: text('requester_ip_hash'), engineVersion: text('engine_version'),
  queuedAt: ts('queued_at').notNull().defaultNow(), startedAt: ts('started_at'), finishedAt: ts('finished_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const scanPages = pgTable('scan_pages', {
  id: id(), scanId: uuid('scan_id').notNull(), orgId: uuid('org_id'), url: text('url').notNull(),
  finalUrl: text('final_url'), statusCode: integer('status_code'), title: text('title'),
  depth: integer('depth').notNull().default(0), pageType: text('page_type'),
  metrics: jsonb('metrics').$type<Record<string, unknown>>().notNull().default({}),
  screenshots: jsonb('screenshots').$type<{ desktop?: string; mobile?: string }>().notNull().default({}),
  error: text('error'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const artifacts = pgTable('artifacts', {
  id: id(), scanId: uuid('scan_id').notNull(), orgId: uuid('org_id'), kind: text('kind').notNull(),
  storageKey: text('storage_key').notNull(), contentType: text('content_type').notNull(),
  bytes: integer('bytes').notNull(), width: integer('width'), height: integer('height'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const checks = pgTable('checks', {
  id: id(), scanId: uuid('scan_id').notNull(), orgId: uuid('org_id'), checkKey: text('check_key').notNull(),
  category: text('category').notNull(), status: checkStatus('status').notNull(), title: text('title').notNull(),
  summary: text('summary').notNull(), weight: integer('weight').notNull().default(1),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
});

export const issues = pgTable('issues', {
  id: id(), orgId: uuid('org_id').notNull(), siteId: uuid('site_id').notNull(),
  fingerprint: text('fingerprint').notNull(), checkKey: text('check_key').notNull(), category: text('category').notNull(),
  severity: severityEnum('severity').notNull(), confidence: confidenceEnum('confidence').notNull(),
  title: text('title').notNull(), status: issueStatus('status').notNull().default('open'),
  recurrences: integer('recurrences').notNull().default(0), firstScanId: uuid('first_scan_id'),
  lastSeenScanId: uuid('last_seen_scan_id'), latestFindingId: uuid('latest_finding_id'),
  firstDetectedAt: ts('first_detected_at').notNull().defaultNow(), lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  resolvedAt: ts('resolved_at'), ignoredReason: text('ignored_reason'),
});

export const findings = pgTable('findings', {
  id: id(), scanId: uuid('scan_id').notNull(), orgId: uuid('org_id'), issueId: uuid('issue_id'),
  fingerprint: text('fingerprint').notNull(), checkKey: text('check_key').notNull(), category: text('category').notNull(),
  severity: severityEnum('severity').notNull(), confidence: confidenceEnum('confidence').notNull(),
  title: text('title').notNull(), explanation: text('explanation').notNull(), impact: text('impact').notNull(),
  recommendation: text('recommendation').notNull(), difficulty: difficultyEnum('difficulty').notNull(),
  pageUrl: text('page_url'), viewport: text('viewport'),
  evidence: jsonb('evidence').$type<Evidence[]>().notNull().default([]),
  reproSteps: jsonb('repro_steps').$type<string[]>().notNull().default([]),
  affectedCount: integer('affected_count').notNull().default(1), rank: integer('rank').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export interface OutreachDraft { subject: string; body: string; language: 'en' | 'nl' | 'fr'; generatedAt: string }
export const leads = pgTable('leads', {
  id: id(), businessName: text('business_name').notNull(), website: text('website').notNull(), hostname: text('hostname').notNull(),
  country: text('country'), language: text('language'), industry: text('industry'),
  contactName: text('contact_name'), contactEmail: text('contact_email'), contactPhone: text('contact_phone'),
  contactIsGenericAddress: boolean('contact_is_generic_address'), status: leadStatus('status').notNull().default('new'),
  scanId: uuid('scan_id'), verifiedFindingIds: jsonb('verified_finding_ids').$type<string[]>().notNull().default([]),
  outreachDraft: jsonb('outreach_draft').$type<OutreachDraft>(), outreachApprovedAt: ts('outreach_approved_at'),
  notes: text('notes'), nextActionAt: ts('next_action_at'), createdBy: uuid('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), orgId: uuid('org_id'), userId: uuid('user_id'),
  action: text('action').notNull(), targetType: text('target_type'), targetId: text('target_id'),
  meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}), ipHash: text('ip_hash'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const rateLimits = pgTable('rate_limits', {
  key: text('key').notNull(), windowStart: ts('window_start').notNull(), count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

export const usageEvents = pgTable('usage_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), orgId: uuid('org_id'), kind: text('kind').notNull(),
  quantity: numeric('quantity').notNull().default('1'), meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const scanOptouts = pgTable('scan_optouts', {
  hostname: text('hostname').primaryKey(), reason: text('reason'), createdAt: ts('created_at').notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type Site = typeof sites.$inferSelect;
export type Scan = typeof scans.$inferSelect;
export type ScanPage = typeof scanPages.$inferSelect;
export type Check = typeof checks.$inferSelect;
export type Issue = typeof issues.$inferSelect;
export type Finding = typeof findings.$inferSelect;
export type Artifact = typeof artifacts.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type PlanTier = (typeof planTier.enumValues)[number];
export type MemberRole = (typeof memberRole.enumValues)[number];

/* --- migrations 0010-0012 (scan service & worker). Staff/system tables: no access for faultline_app. --- */
export const scanOptoutRequests = pgTable('scan_optout_requests', {
  id: id(), hostname: text('hostname').notNull(), email: text('email').notNull(), reason: text('reason'),
  status: text('status').$type<'pending' | 'confirmed' | 'rejected'>().notNull().default('pending'), ipHash: text('ip_hash'),
  handledBy: uuid('handled_by'), handledAt: ts('handled_at'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const contactMessages = pgTable('contact_messages', {
  id: id(), kind: text('kind').$type<'contact' | 'demo'>().notNull(), name: text('name').notNull(), email: text('email').notNull(),
  company: text('company'), message: text('message').notNull(), ipHash: text('ip_hash'),
  handledAt: ts('handled_at'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const workerHeartbeats = pgTable('worker_heartbeats', {
  workerId: text('worker_id').primaryKey(), startedAt: ts('started_at').notNull().defaultNow(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(), activeJobs: integer('active_jobs').notNull().default(0),
});
