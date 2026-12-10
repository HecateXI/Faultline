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

/* --- migrations 0030-0033 (Growth Engine). STAFF-ONLY tables: no access for faultline_app; use ownerDb() behind
   requireStaff()/requireAdmin2FA() or from the growth runner. Design: docs/growth/ARCHITECTURE.md. --- */
import { smallint, date, char, bigint } from 'drizzle-orm/pg-core';
import type { ContactEvidence, EligibilityRequirement, FollowUpPolicy, QualificationComponent, TemplateVariant } from '@/server/growth/types';
import type { FactMention } from '@/engine/types';

export const growthBusinessStatus = pgEnum('growth_business_status', ['new', 'scan_requested', 'scanned', 'unscannable', 'qualified', 'disqualified', 'in_outreach', 'replied', 'won', 'lost', 'do_not_contact', 'archived']);
export const growthEntityType = pgEnum('growth_entity_type', ['legal_person', 'sole_trader', 'partnership_no_lp', 'public_body', 'unknown']);
export const growthDiscoveryChannel = pgEnum('growth_discovery_channel', ['osm', 'csv_import', 'registry', 'manual', 'inbound', 'partner', 'referral', 'other']);
export const growthEmailType = pgEnum('growth_email_type', ['role', 'personal', 'unknown']);
export const growthContactSource = pgEnum('growth_contact_source', ['own_website', 'osm_tag', 'registry_field', 'inbound_consent', 'forbidden']);
export const growthContactStatus = pgEnum('growth_contact_status', ['new', 'evaluated', 'contacted', 'replied', 'bounced', 'suppressed']);
export const growthDecision = pgEnum('growth_decision', ['allow_auto', 'allow_with_review', 'review_only', 'block']);
export const growthRecipientType = pgEnum('growth_recipient_type', ['legal_person_generic', 'named_employee', 'sole_trader', 'consumer', 'unknown_entity']);
export const growthTier = pgEnum('growth_tier', ['low', 'medium', 'high', 'exceptional']);
export const growthVerificationResult = pgEnum('growth_verification_result', ['reproduced', 'not_reproduced', 'disputed']);
export const growthCampaignStatus = pgEnum('growth_campaign_status', ['draft', 'active', 'paused', 'archived']);
export const growthMessageKind = pgEnum('growth_message_kind', ['initial', 'followup', 'reply']);
export const growthMessageStatus = pgEnum('growth_message_status', ['draft', 'needs_review', 'approved', 'scheduled', 'sending', 'sent', 'failed', 'cancelled']);
export const growthMessageEventType = pgEnum('growth_message_event_type', ['delivered', 'deferred', 'bounced_hard', 'bounced_soft', 'complained', 'unsubscribed', 'replied', 'send_failed']);
export const growthReplyClass = pgEnum('growth_reply_class', ['interested', 'question', 'not_interested', 'objection', 'unsubscribe', 'out_of_office', 'auto_reply', 'bounce', 'complaint', 'wrong_person', 'other', 'unknown']);
export const growthClassificationMethod = pgEnum('growth_classification_method', ['rules', 'ai', 'human']);
export const growthSuppressionKind = pgEnum('growth_suppression_kind', ['email', 'domain']);
export const growthSuppressionReason = pgEnum('growth_suppression_reason', ['unsubscribe_link', 'reply_objection', 'complaint', 'manual', 'hard_bounce', 'scan_optout']);
export const growthMode = pgEnum('growth_mode', ['manual', 'supervised', 'autonomous']);
export const growthJobStatus = pgEnum('growth_job_status', ['queued', 'running', 'succeeded', 'dead', 'cancelled']);
export const growthNotificationSeverity = pgEnum('growth_notification_severity', ['info', 'warning', 'critical']);
export const growthAiPurpose = pgEnum('growth_ai_purpose', ['qualify', 'draft_message', 'classify_reply', 'draft_reply', 'other']);
export const growthExpenseCategory = pgEnum('growth_expense_category', ['ai', 'email', 'hosting', 'data', 'domain', 'legal', 'tools', 'other']);
export const growthLegalReviewStatus = pgEnum('growth_legal_review_status', ['pending', 'approved', 'rejected']);
export const growthChannel = pgEnum('growth_channel', ['inbound', 'partner_application', 'referral', 'affiliate', 'newsletter_optin', 'free_scan_conversion', 'organic', 'outbound_email', 'other']);
export const growthCustomerStatus = pgEnum('growth_customer_status', ['trial', 'active', 'paused', 'cancelled']);
export const growthPaymentStatus = pgEnum('growth_payment_status', ['pending', 'paid', 'refunded', 'failed', 'cancelled']);
export const growthPaymentMethod = pgEnum('growth_payment_method', ['bank_transfer', 'card', 'direct_debit', 'cash', 'other']);

export interface EvidenceSource { source?: string; url?: string | null; capturedAt?: string; excerpt?: string | null; registry?: string | null }

export const growthBusinesses = pgTable('growth_businesses', {
  id: id(), name: text('name').notNull(), website: text('website'), hostname: text('hostname'), registrableDomain: text('registrable_domain'),
  country: char('country', { length: 2 }), countryEvidence: jsonb('country_evidence').$type<EvidenceSource>().notNull().default({}),
  region: text('region'), city: text('city'), postalCode: text('postal_code'), industry: text('industry'),
  sizeHint: text('size_hint').$type<'micro' | 'small' | 'medium' | 'large' | 'unknown'>(), description: text('description'), language: text('language'),
  entityType: growthEntityType('entity_type').notNull().default('unknown'), entityConfidence: numeric('entity_confidence'),
  legalForm: text('legal_form'), registryId: text('registry_id'), legalFormEvidence: jsonb('legal_form_evidence').$type<EvidenceSource>().notNull().default({}),
  discoveryChannel: growthDiscoveryChannel('discovery_channel').notNull(), firstDiscoveredAt: ts('first_discovered_at').notNull().defaultNow(),
  dedupeKey: text('dedupe_key'), status: growthBusinessStatus('status').notNull().default('new'), statusReason: text('status_reason'),
  lastScanId: uuid('last_scan_id'), lastScannedAt: ts('last_scanned_at'), latestQualificationId: uuid('latest_qualification_id'),
  score: integer('score'), tier: growthTier('tier'), notifiedAt: ts('notified_at'), deleteAfter: ts('delete_after'),
  createdBy: uuid('created_by'), createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthBusinessSources = pgTable('growth_business_sources', {
  id: id(), businessId: uuid('business_id').notNull(), source: text('source').notNull(), sourceRef: text('source_ref').notNull(),
  sourceVersion: text('source_version'), url: text('url'), license: text('license').notNull(), attribution: text('attribution'),
  retrievedAt: ts('retrieved_at').notNull(), fields: text('fields').array().notNull().default([]),
  data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthContacts = pgTable('growth_contacts', {
  id: id(), businessId: uuid('business_id').notNull(), email: text('email').notNull(), emailDomain: text('email_domain').notNull(),
  emailType: growthEmailType('email_type').notNull().default('unknown'), isFreeMail: boolean('is_free_mail').notNull().default(false),
  name: text('name'), roleTitle: text('role_title'), source: growthContactSource('source').notNull(), sourceUrl: text('source_url'),
  sourceMethod: text('source_method').notNull(), capturedAt: ts('captured_at').notNull(),
  evidence: jsonb('evidence').$type<ContactEvidence>().notNull().default({}),
  refusalChecked: boolean('refusal_checked').notNull().default(false), refusalFound: boolean('refusal_found').notNull().default(false),
  refusalExcerpt: text('refusal_excerpt'), consent: jsonb('consent').$type<{ who: string; when: string; what: string; how: string }>(),
  status: growthContactStatus('status').notNull().default('new'), eligibility: growthDecision('eligibility'), eligibilityReason: text('eligibility_reason'),
  lastEvaluatedAt: ts('last_evaluated_at'), lastEvaluationId: uuid('last_evaluation_id'),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthEligibilityEvaluations = pgTable('growth_eligibility_evaluations', {
  id: id(), contactId: uuid('contact_id').notNull(), businessId: uuid('business_id').notNull(),
  purpose: text('purpose').$type<'draft' | 'send' | 'periodic' | 'manual'>().notNull(), messageId: uuid('message_id'),
  jurisdiction: text('jurisdiction').notNull(), recipientType: growthRecipientType('recipient_type').notNull(),
  contactSource: growthContactSource('contact_source').notNull(), decision: growthDecision('decision').notNull(),
  ruleId: text('rule_id').notNull(), rulesVersion: text('rules_version').notNull(), basis: text('basis').notNull(),
  requirements: jsonb('requirements').$type<EligibilityRequirement[]>().notNull().default([]),
  missingEvidence: text('missing_evidence').array().notNull().default([]), hardBlocks: text('hard_blocks').array().notNull().default([]),
  classifierConfidence: numeric('classifier_confidence'), evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull().default({}),
  evaluatedAt: ts('evaluated_at').notNull().defaultNow(),
});

export const leadScanFacts = pgTable('lead_scan_facts', {
  id: id(), scanId: uuid('scan_id').notNull(), pageUrl: text('page_url').notNull(), finalUrl: text('final_url'), pageType: text('page_type'),
  lang: text('lang'), title: text('title'), emails: jsonb('emails').$type<FactMention[]>().notNull().default([]),
  jsonLd: jsonb('json_ld').$type<unknown[]>().notNull().default([]), text: text('text').notNull().default(''),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthLeadScans = pgTable('growth_lead_scans', {
  id: id(), businessId: uuid('business_id').notNull(), scanId: uuid('scan_id').notNull(),
  purpose: text('purpose').$type<'qualification' | 'reverify' | 'followup_recheck' | 'manual'>().notNull(),
  requestedBy: uuid('requested_by'), jobId: uuid('job_id'), requestedAt: ts('requested_at').notNull().defaultNow(), completedAt: ts('completed_at'),
});

export const growthFindingVerifications = pgTable('growth_finding_verifications', {
  id: id(), businessId: uuid('business_id').notNull(), findingId: uuid('finding_id').notNull(), scanId: uuid('scan_id').notNull(),
  method: text('method').$type<'human' | 'rescan'>().notNull(), result: growthVerificationResult('result').notNull(),
  verifiedBy: uuid('verified_by'), note: text('note'), verifiedAt: ts('verified_at').notNull().defaultNow(),
});

export const growthQualifications = pgTable('growth_qualifications', {
  id: id(), businessId: uuid('business_id').notNull(), scanId: uuid('scan_id'), score: integer('score').notNull(), tier: growthTier('tier').notNull(),
  components: jsonb('components').$type<QualificationComponent[]>().notNull().default([]), excludedReason: text('excluded_reason'),
  version: text('version').notNull(), summary: text('summary'), aiUsageId: bigint('ai_usage_id', { mode: 'number' }),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthCampaigns = pgTable('growth_campaigns', {
  id: id(), name: text('name').notNull(), channel: text('channel').$type<'email'>().notNull().default('email'),
  targetCountries: text('target_countries').array().notNull().default([]), targetIndustries: text('target_industries').array().notNull().default([]),
  languages: text('languages').array().notNull().default([]), templateVariants: jsonb('template_variants').$type<TemplateVariant[]>().notNull().default([]),
  minScore: integer('min_score').notNull().default(60), minSeverity: severityEnum('min_severity').notNull().default('high'),
  followUpPolicy: jsonb('follow_up_policy').$type<Partial<FollowUpPolicy>>().notNull().default({}),
  status: growthCampaignStatus('status').notNull().default('draft'), approvedBy: uuid('approved_by'), approvedAt: ts('approved_at'),
  createdBy: uuid('created_by'), createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthReportLinks = pgTable('growth_report_links', {
  id: id(), businessId: uuid('business_id').notNull(), scanId: uuid('scan_id').notNull(), tokenHash: text('token_hash').notNull(),
  expiresAt: ts('expires_at').notNull(), revokedAt: ts('revoked_at'), revokedReason: text('revoked_reason'),
  viewCount: integer('view_count').notNull().default(0), firstViewedAt: ts('first_viewed_at'), lastViewedAt: ts('last_viewed_at'),
  createdBy: uuid('created_by'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthMessages = pgTable('growth_messages', {
  id: id(), campaignId: uuid('campaign_id'), businessId: uuid('business_id').notNull(), contactId: uuid('contact_id'),
  parentMessageId: uuid('parent_message_id'), inboxMessageId: uuid('inbox_message_id'), kind: growthMessageKind('kind').notNull(),
  status: growthMessageStatus('status').notNull().default('draft'), language: text('language').$type<'en' | 'nl' | 'fr' | 'de'>().notNull().default('en'),
  variant: text('variant'), templateId: text('template_id'), subject: text('subject').notNull().default(''), bodyText: text('body_text').notNull().default(''),
  bodyHtml: text('body_html'), findingIds: jsonb('finding_ids').$type<string[]>().notNull().default([]), reportLinkId: uuid('report_link_id'),
  eligibilityEvaluationId: uuid('eligibility_evaluation_id'), generatedBy: text('generated_by').$type<'template' | 'ai' | 'human'>().notNull().default('template'),
  aiUsageId: bigint('ai_usage_id', { mode: 'number' }), contentSha256: text('content_sha256'), toEmail: text('to_email'), toDomain: text('to_domain'),
  fromEmail: text('from_email'), recipientTimezone: text('recipient_timezone'), scheduledFor: ts('scheduled_for'),
  approvalMethod: text('approval_method').$type<'human' | 'autonomous'>(), approvedBy: uuid('approved_by'), approvedAt: ts('approved_at'),
  provider: text('provider'), providerMessageId: text('provider_message_id'), providerThreadId: text('provider_thread_id'),
  idempotencyKey: text('idempotency_key').notNull(), unsubscribeTokenHash: text('unsubscribe_token_hash'), attempts: integer('attempts').notNull().default(0),
  error: text('error'), cancelledReason: text('cancelled_reason'), sentAt: ts('sent_at'), createdBy: uuid('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthMessageEvents = pgTable('growth_message_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), messageId: uuid('message_id'), businessId: uuid('business_id'),
  type: growthMessageEventType('type').notNull(), source: text('source').$type<'provider' | 'dsn' | 'inbox' | 'unsubscribe_link' | 'manual' | 'system'>().notNull(),
  externalId: text('external_id'), detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  occurredAt: ts('occurred_at').notNull().defaultNow(), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthInboxMessages = pgTable('growth_inbox_messages', {
  id: id(), provider: text('provider').notNull(), providerMessageId: text('provider_message_id').notNull(), threadId: text('thread_id'),
  inReplyTo: text('in_reply_to'), references: text('references').array().notNull().default([]), fromEmail: text('from_email').notNull(),
  fromName: text('from_name'), toEmails: text('to_emails').array().notNull().default([]), subject: text('subject').notNull().default(''),
  textBody: text('text_body').notNull().default(''), receivedAt: ts('received_at').notNull(),
  headers: jsonb('headers').$type<Record<string, string>>().notNull().default({}), isAutoReply: boolean('is_auto_reply').notNull().default(false),
  isDsn: boolean('is_dsn').notNull().default(false), dsn: jsonb('dsn').$type<{ action: string; status: string; finalRecipient: string }>(),
  classification: growthReplyClass('classification'), classificationConfidence: numeric('classification_confidence'),
  classificationMethod: growthClassificationMethod('classification_method'), classificationReasons: text('classification_reasons').array().notNull().default([]),
  classifiedAt: ts('classified_at'), linkedMessageId: uuid('linked_message_id'), businessId: uuid('business_id'), contactId: uuid('contact_id'),
  handled: boolean('handled').notNull().default(false), handledBy: uuid('handled_by'), handledAt: ts('handled_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthReplyDrafts = pgTable('growth_reply_drafts', {
  id: id(), inboxMessageId: uuid('inbox_message_id').notNull(), businessId: uuid('business_id'), subject: text('subject').notNull().default(''),
  bodyText: text('body_text').notNull().default(''), language: text('language').$type<'en' | 'nl' | 'fr' | 'de'>().notNull().default('en'),
  generatedBy: text('generated_by').$type<'template' | 'ai' | 'human'>().notNull(), aiUsageId: bigint('ai_usage_id', { mode: 'number' }),
  status: text('status').$type<'draft' | 'approved' | 'discarded' | 'sent'>().notNull().default('draft'), messageId: uuid('message_id'),
  createdBy: uuid('created_by'), approvedBy: uuid('approved_by'), approvedAt: ts('approved_at'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthSuppressions = pgTable('growth_suppressions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), kind: growthSuppressionKind('kind').notNull(), hash: text('hash').notNull(),
  keyVersion: smallint('key_version').notNull(), reason: growthSuppressionReason('reason').notNull(),
  source: text('source').$type<'unsubscribe_link' | 'inbox' | 'admin' | 'provider' | 'system' | 'scan_optout'>().notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthSendLog = pgTable('growth_send_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), messageId: uuid('message_id'), sentAt: ts('sent_at').notNull(),
  recipientHash: text('recipient_hash').notNull(), domainHash: text('domain_hash').notNull(), keyVersion: smallint('key_version').notNull(),
  kind: growthMessageKind('kind').notNull(), jurisdiction: text('jurisdiction'), recipientType: growthRecipientType('recipient_type'),
  contactSource: growthContactSource('contact_source'), decision: growthDecision('decision'), ruleId: text('rule_id'), rulesVersion: text('rules_version'),
  evaluationId: uuid('evaluation_id'), evaluationSnapshot: jsonb('evaluation_snapshot').$type<Record<string, unknown>>().notNull().default({}),
  approvalMethod: text('approval_method').$type<'human' | 'autonomous'>(), approvedBy: uuid('approved_by'), approvedAt: ts('approved_at'),
  templateId: text('template_id'), contentSha256: text('content_sha256'), findingIds: jsonb('finding_ids').$type<string[]>().notNull().default([]),
  transport: text('transport').notNull(), providerMessageId: text('provider_message_id'), createdAt: ts('created_at').notNull().defaultNow(),
});

export interface GrowthAutonomousAuthorization { typedConfirmation: string; stepUpAt: string; readiness: Array<{ key: string; ok: boolean; value: string }> }
export const growthSettings = pgTable('growth_settings', {
  id: smallint('id').primaryKey().default(1), mode: growthMode('mode').notNull().default('supervised'),
  killSwitch: boolean('kill_switch').notNull().default(false), killSwitchReason: text('kill_switch_reason'),
  killSwitchChangedAt: ts('kill_switch_changed_at'), killSwitchChangedBy: uuid('kill_switch_changed_by'),
  config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
  autonomousAuthorizedBy: uuid('autonomous_authorized_by'), autonomousAuthorizedAt: ts('autonomous_authorized_at'),
  autonomousAuthorization: jsonb('autonomous_authorization').$type<GrowthAutonomousAuthorization>(),
  version: integer('version').notNull().default(1), updatedBy: uuid('updated_by'), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthJobs = pgTable('growth_jobs', {
  id: id(), type: text('type').notNull(), status: growthJobStatus('status').notNull().default('queued'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}), result: jsonb('result').$type<Record<string, unknown>>(),
  idempotencyKey: text('idempotency_key'), priority: smallint('priority').notNull().default(0), attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(5), reschedules: integer('reschedules').notNull().default(0),
  runAfter: ts('run_after').notNull().defaultNow(), lockedBy: text('locked_by'), lockedAt: ts('locked_at'), heartbeatAt: ts('heartbeat_at'),
  lastError: text('last_error'), businessId: uuid('business_id'), initiatedBy: text('initiated_by').$type<'system' | 'staff'>().notNull().default('system'),
  createdBy: uuid('created_by'), createdAt: ts('created_at').notNull().defaultNow(), startedAt: ts('started_at'), finishedAt: ts('finished_at'),
});

export const growthDailyCounters = pgTable('growth_daily_counters', {
  day: date('day').notNull(), key: text('key').notNull(), count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.key] })]);

export const growthRunnerHeartbeats = pgTable('growth_runner_heartbeats', {
  runnerId: text('runner_id').primaryKey(), startedAt: ts('started_at').notNull().defaultNow(), lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  activeJobs: integer('active_jobs').notNull().default(0), handlerTypes: text('handler_types').array().notNull().default([]),
});

export const growthNotifications = pgTable('growth_notifications', {
  id: id(), kind: text('kind').notNull(), severity: growthNotificationSeverity('severity').notNull().default('info'),
  title: text('title').notNull(), body: text('body').notNull(), meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  dedupeKey: text('dedupe_key'), createdAt: ts('created_at').notNull().defaultNow(), readAt: ts('read_at'), readBy: uuid('read_by'),
});

export const growthAiUsage = pgTable('growth_ai_usage', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), purpose: growthAiPurpose('purpose').notNull(), model: text('model').notNull(),
  status: text('status').$type<'reserved' | 'completed' | 'failed' | 'released'>().notNull().default('reserved'),
  reservedEur: numeric('reserved_eur').notNull(), costEur: numeric('cost_eur'), inputTokens: integer('input_tokens'), outputTokens: integer('output_tokens'),
  cacheReadTokens: integer('cache_read_tokens'), cacheWriteTokens: integer('cache_write_tokens'), priceVersion: text('price_version'),
  cacheKey: text('cache_key'), requestId: text('request_id'), businessId: uuid('business_id'), messageId: uuid('message_id'),
  inboxMessageId: uuid('inbox_message_id'), jobId: uuid('job_id'), error: text('error'), createdAt: ts('created_at').notNull().defaultNow(),
  completedAt: ts('completed_at'),
});

export const growthExpenses = pgTable('growth_expenses', {
  id: id(), kind: text('kind').$type<'manual' | 'metered'>().notNull(), category: growthExpenseCategory('category').notNull(),
  description: text('description').notNull(), amountCents: integer('amount_cents').notNull(), currency: char('currency', { length: 3 }).notNull().default('EUR'),
  incurredOn: date('incurred_on').notNull(), periodMonth: date('period_month'), source: text('source'), recordedBy: uuid('recorded_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthLegalReviews = pgTable('growth_legal_reviews', {
  jurisdiction: text('jurisdiction').primaryKey(), status: growthLegalReviewStatus('status').notNull().default('pending'),
  rulesVersion: text('rules_version').notNull(), reviewer: text('reviewer'), reviewedAt: date('reviewed_at'), notes: text('notes'),
  recordedBy: uuid('recorded_by'), recordedAt: ts('recorded_at').notNull().defaultNow(),
});

export const growthAdminTotp = pgTable('growth_admin_totp', {
  userId: uuid('user_id').primaryKey(), secretEnc: text('secret_enc').notNull(), confirmedAt: ts('confirmed_at'),
  lastUsedStep: bigint('last_used_step', { mode: 'number' }), failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: ts('locked_until'), createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthAdminRecoveryCodes = pgTable('growth_admin_recovery_codes', {
  id: id(), userId: uuid('user_id').notNull(), codeHash: text('code_hash').notNull(), usedAt: ts('used_at'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthAdminSessions = pgTable('growth_admin_sessions', {
  sessionId: uuid('session_id').primaryKey(), userId: uuid('user_id').notNull(), elevatedAt: ts('elevated_at').notNull(),
  expiresAt: ts('expires_at').notNull(), stepUpAt: ts('step_up_at'), method: text('method').$type<'totp' | 'recovery_code'>().notNull(),
  ipHash: text('ip_hash'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthAttributions = pgTable('growth_attributions', {
  id: id(), channel: growthChannel('channel').notNull(), businessId: uuid('business_id'), orgId: uuid('org_id'), campaignId: uuid('campaign_id'),
  messageId: uuid('message_id'), partnerName: text('partner_name'), sourceDetail: text('source_detail'),
  occurredAt: ts('occurred_at').notNull().defaultNow(), recordedBy: uuid('recorded_by'), note: text('note'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthCustomers = pgTable('growth_customers', {
  id: id(), orgId: uuid('org_id'), businessId: uuid('business_id'), name: text('name').notNull(),
  plan: text('plan').$type<'starter' | 'professional' | 'studio' | 'agency' | 'one_off_report' | 'repair' | 'other'>().notNull(),
  status: growthCustomerStatus('status').notNull().default('active'), attributionId: uuid('attribution_id'), startedAt: ts('started_at').notNull(),
  cancelledAt: ts('cancelled_at'), note: text('note'), recordedBy: uuid('recorded_by'),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthPayments = pgTable('growth_payments', {
  id: id(), customerId: uuid('customer_id').notNull(), amountCents: integer('amount_cents').notNull(),
  currency: char('currency', { length: 3 }).notNull().default('EUR'), periodStart: date('period_start'), periodEnd: date('period_end'),
  method: growthPaymentMethod('method').notNull(), status: growthPaymentStatus('status').notNull().default('pending'), paidAt: ts('paid_at'),
  reference: text('reference'), recordedBy: uuid('recorded_by'), note: text('note'), createdAt: ts('created_at').notNull().defaultNow(),
});

export type GrowthBusiness = typeof growthBusinesses.$inferSelect;
export type GrowthContact = typeof growthContacts.$inferSelect;
export type GrowthMessage = typeof growthMessages.$inferSelect;
export type GrowthJob = typeof growthJobs.$inferSelect;
export type GrowthCampaign = typeof growthCampaigns.$inferSelect;
export type GrowthInboxMessage = typeof growthInboxMessages.$inferSelect;
export type GrowthSettingsRow = typeof growthSettings.$inferSelect;

/* --- migration 0036 (Growth Engine: communications). STAFF-ONLY. Owner: comms (src/server/growth/{ai,outreach,email,inbox}). --- */

export interface DraftValidationRecord { ok: boolean; issues: Array<{ code: string; message: string }>; wordCount: number; checkedAt: string }
export const growthMessageDrafts = pgTable('growth_message_drafts', {
  messageId: uuid('message_id').primaryKey(), bodyCore: text('body_core').notNull(),
  facts: jsonb('facts').$type<Record<string, unknown>>().notNull().default({}),
  validation: jsonb('validation').$type<DraftValidationRecord | Record<string, never>>().notNull().default({}),
  generator: text('generator').$type<'template' | 'ai' | 'human'>().notNull(),
  generatorDetail: jsonb('generator_detail').$type<Record<string, unknown>>().notNull().default({}),
  editedBy: uuid('edited_by'), editedAt: ts('edited_at'),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthOutbox = pgTable('growth_outbox', {
  id: id(), messageId: uuid('message_id').notNull(), idempotencyKey: text('idempotency_key').notNull().unique(),
  rfcMessageId: text('rfc_message_id').notNull().unique(), envelopeFrom: text('envelope_from').notNull(), envelopeTo: text('envelope_to').notNull(),
  subject: text('subject').notNull(), raw: text('raw').notNull(), rawSha256: text('raw_sha256').notNull(), bytes: integer('bytes').notNull(),
  fileKey: text('file_key'), createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthTransmissions = pgTable('growth_transmissions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), messageId: uuid('message_id').notNull(), jobId: uuid('job_id'),
  transport: text('transport').notNull(), isReal: boolean('is_real').notNull(), rfcMessageId: text('rfc_message_id').notNull(),
  status: text('status').$type<'pending' | 'accepted' | 'failed' | 'ambiguous'>().notNull().default('pending'),
  providerMessageId: text('provider_message_id'), providerThreadId: text('provider_thread_id'), errorCode: text('error_code'),
  error: text('error'), permanent: boolean('permanent'), startedAt: ts('started_at').notNull().defaultNow(), finishedAt: ts('finished_at'),
});

export const growthUnsubscribeTokens = pgTable('growth_unsubscribe_tokens', {
  tokenHash: text('token_hash').primaryKey(), messageId: uuid('message_id'), businessId: uuid('business_id'),
  recipientHash: text('recipient_hash').notNull(), domainHash: text('domain_hash').notNull(), keyVersion: smallint('key_version').notNull(),
  language: text('language').$type<'en' | 'nl' | 'fr' | 'de'>().notNull().default('en'), createdAt: ts('created_at').notNull().defaultNow(),
  firstUsedAt: ts('first_used_at'), lastUsedAt: ts('last_used_at'), useCount: integer('use_count').notNull().default(0),
});

export const growthAiCache = pgTable('growth_ai_cache', {
  cacheKey: text('cache_key').primaryKey(), purpose: growthAiPurpose('purpose').notNull(), model: text('model').notNull(),
  output: jsonb('output').$type<unknown>().notNull(), usageId: bigint('usage_id', { mode: 'number' }), businessId: uuid('business_id'),
  hits: integer('hits').notNull().default(0), createdAt: ts('created_at').notNull().defaultNow(), expiresAt: ts('expires_at').notNull(),
});

export const growthInboxState = pgTable('growth_inbox_state', {
  source: text('source').primaryKey(), cursor: text('cursor'), lastPolledAt: ts('last_polled_at'), lastSuccessAt: ts('last_success_at'),
  lastError: text('last_error'), polls: integer('polls').notNull().default(0), imported: integer('imported').notNull().default(0),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export type InboxIntent = 'interested' | 'more_info' | 'demo_request' | 'pricing' | 'technical_help' | 'not_interested' | 'unsubscribe' | 'out_of_office' | 'complaint' | 'auto_reply' | 'bounce' | 'unknown';
export const growthInboxTriage = pgTable('growth_inbox_triage', {
  inboxMessageId: uuid('inbox_message_id').primaryKey(), intent: text('intent').$type<InboxIntent>().notNull(),
  method: growthClassificationMethod('method').notNull(), confidence: numeric('confidence').notNull(),
  reasons: text('reasons').array().notNull().default([]), aiUsageId: bigint('ai_usage_id', { mode: 'number' }),
  suppressed: boolean('suppressed').notNull().default(false), notified: boolean('notified').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthDomainAuthChecks = pgTable('growth_domain_auth_checks', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), domain: text('domain').notNull(), dkimSelector: text('dkim_selector'), transport: text('transport').notNull(),
  spf: text('spf').$type<'pass' | 'fail' | 'unknown'>().notNull(), dkim: text('dkim').$type<'pass' | 'fail' | 'unknown'>().notNull(),
  dmarc: text('dmarc').$type<'pass' | 'fail' | 'unknown'>().notNull(), detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
  checkedBy: uuid('checked_by'), checkedAt: ts('checked_at').notNull().defaultNow(),
});

/* --- migrations 0034-0035 (Growth Engine: pipeline = discovery, scanning, contacts, qualification, compliance,
   suppression, channels). STAFF-ONLY. Owner: pipeline (src/server/growth/{discovery,scanning,contacts,qualify,
   compliance,suppression,channels}). --- */

export const growthDiscoverySettings = pgTable('growth_discovery_settings', {
  id: smallint('id').primaryKey().default(1), overpassUrl: text('overpass_url'), overpassPolicyNote: text('overpass_policy_note'),
  overpassQueriesPerDay: integer('overpass_queries_per_day').notNull().default(10),
  overpassMinIntervalSeconds: integer('overpass_min_interval_seconds').notNull().default(10),
  overpassTimeoutSeconds: integer('overpass_timeout_seconds').notNull().default(60),
  overpassMaxBytes: integer('overpass_max_bytes').notNull().default(16777216), operatorContact: text('operator_contact'),
  nightlyEnabled: boolean('nightly_enabled').notNull().default(false), nightlyQuery: jsonb('nightly_query').$type<Record<string, unknown>>().notNull().default({}),
  version: integer('version').notNull().default(1), updatedBy: uuid('updated_by'), updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthProviderState = pgTable('growth_provider_state', {
  provider: text('provider').primaryKey(), lastRequestAt: ts('last_request_at'), backoffUntil: ts('backoff_until'),
  consecutiveFailures: integer('consecutive_failures').notNull().default(0), lastStatus: integer('last_status'), lastError: text('last_error'),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

export const growthProviderRequests = pgTable('growth_provider_requests', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), provider: text('provider').notNull(), jobId: uuid('job_id'),
  querySha256: text('query_sha256').notNull(), startedAt: ts('started_at').notNull().defaultNow(), durationMs: integer('duration_ms'),
  httpStatus: integer('http_status'),
  outcome: text('outcome').$type<'ok' | 'http_error' | 'rate_limited' | 'timeout' | 'network' | 'too_large' | 'invalid_response'>().notNull(),
  elements: integer('elements'), bytes: integer('bytes'), error: text('error'),
});

export const growthDiscoveryRuns = pgTable('growth_discovery_runs', {
  id: id(), source: text('source').notNull(), jobId: uuid('job_id'), initiatedBy: text('initiated_by').$type<'system' | 'staff'>().notNull(),
  createdBy: uuid('created_by'), query: jsonb('query').$type<Record<string, unknown>>().notNull(), cursorIn: text('cursor_in'),
  nextCursor: text('next_cursor'), exhausted: boolean('exhausted'), reserved: integer('reserved').notNull().default(0),
  returned: integer('returned').notNull().default(0), ingestJobs: integer('ingest_jobs').notNull().default(0),
  status: text('status').$type<'running' | 'succeeded' | 'failed' | 'backoff' | 'refused'>().notNull(), error: text('error'),
  startedAt: ts('started_at').notNull().defaultNow(), finishedAt: ts('finished_at'),
});

export interface CsvRowError { row: number; column: string | null; message: string }
export const growthCsvImports = pgTable('growth_csv_imports', {
  id: id(), filename: text('filename').notNull(), contentSha256: text('content_sha256').notNull().unique(), uploadedBy: uuid('uploaded_by'),
  rightsBasis: text('rights_basis').notNull(), rightsConfirmation: text('rights_confirmation').notNull(),
  rightsConfirmedAt: ts('rights_confirmed_at').notNull(), rowsTotal: integer('rows_total').notNull(), rowsValid: integer('rows_valid').notNull(),
  rowsRejected: integer('rows_rejected').notNull(), rowErrors: jsonb('row_errors').$type<CsvRowError[]>().notNull().default([]),
  status: text('status').$type<'ingesting' | 'ingested' | 'rejected'>().notNull(), ingestJobs: integer('ingest_jobs').notNull().default(0),
  createdAt: ts('created_at').notNull().defaultNow(),
});

export const growthContactObservations = pgTable('growth_contact_observations', {
  id: bigserial('id', { mode: 'number' }).primaryKey(), businessId: uuid('business_id').notNull(), scanId: uuid('scan_id'),
  kind: text('kind').$type<'personal_withheld' | 'excluded_role' | 'free_mail_withheld' | 'third_party_withheld'>().notNull(),
  pageUrl: text('page_url'), domainRelation: text('domain_relation').$type<'own' | 'third_party' | 'free_mail'>().notNull(),
  count: integer('count').notNull().default(1), observedAt: ts('observed_at').notNull().defaultNow(),
});

export const growthQualificationInputs = pgTable('growth_qualification_inputs', {
  qualificationId: uuid('qualification_id').primaryKey(), findingIds: uuid('finding_ids').array().notNull().default([]),
  exclusions: text('exclusions').array().notNull().default([]), signals: jsonb('signals').$type<Record<string, unknown>>().notNull().default({}),
  minSeverity: text('min_severity').notNull(), minScore: integer('min_score').notNull(),
});

export const growthOptoutImports = pgTable('growth_optout_imports', {
  requestId: uuid('request_id').primaryKey(), hostname: text('hostname').notNull(), suppressionsAdded: integer('suppressions_added').notNull().default(0),
  businessesStopped: integer('businesses_stopped').notNull().default(0), importedAt: ts('imported_at').notNull().defaultNow(),
});

export const growthBusinessOrgLinks = pgTable('growth_business_org_links', {
  orgId: uuid('org_id').primaryKey(), businessId: uuid('business_id'), method: text('method').$type<'manual' | 'website_host' | 'free_scan'>().notNull(),
  linkedBy: uuid('linked_by'), linkedAt: ts('linked_at').notNull().defaultNow(),
});
