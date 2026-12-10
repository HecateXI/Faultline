/**
 * Faultline Growth Engine: the contract every growth builder codes against.
 *
 * Read docs/growth/ARCHITECTURE.md first. Rules for this file:
 *   - Owned by the growth architect. Change it only ADDITIVELY (new optional fields, new types) and say so in your
 *     report; never rename or remove anything other areas use.
 *   - No runtime dependencies beyond zod: this file is imported by the web app, the growth runner and tests.
 *   - Everything that crosses a trust boundary (discovery records, job payloads, AI output) has a zod schema here.
 *
 * Non-negotiables that these interfaces encode:
 *   - Every external action (discovery query, scan request, AI call, send, inbox poll) goes through
 *     canPerform() in ./settings.ts first. Interfaces receive a GrowthActor so the gate knows who initiated it.
 *   - Website text, OSM data, inbound email and AI output are UNTRUSTED. They are passed around as data
 *     (UntrustedText) and never concatenated into prompts as instructions.
 *   - Nothing here can send a real message by itself: MailTransport implementations refuse to run unless
 *     GROWTH_ALLOW_REAL_SEND=true AND the gate allows it.
 */
import { z } from 'zod';
import type { Evidence, Severity, Confidence } from '@/engine/types';

/* =================================================================== vocabulary */

export const GROWTH_MODES = ['manual', 'supervised', 'autonomous'] as const;
export type GrowthMode = (typeof GROWTH_MODES)[number];

/** Compliance decision vocabulary (docs/growth/compliance-rules.draft.json `vocabulary.decisions`). */
export const DECISIONS = ['allow_auto', 'allow_with_review', 'review_only', 'block'] as const;
export type Decision = (typeof DECISIONS)[number];
/** Higher = stricter. `strictest()` implements the rules file's `strictnessOrder`. */
export const DECISION_STRICTNESS: Readonly<Record<Decision, number>> = { allow_auto: 0, allow_with_review: 1, review_only: 2, block: 3 };
export function strictest(...decisions: Decision[]): Decision {
  if (!decisions.length) return 'block';
  return decisions.reduce((a, b) => (DECISION_STRICTNESS[b] > DECISION_STRICTNESS[a] ? b : a));
}

export const RECIPIENT_TYPES = ['legal_person_generic', 'named_employee', 'sole_trader', 'consumer', 'unknown_entity'] as const;
export type RecipientType = (typeof RECIPIENT_TYPES)[number];
export const CONTACT_SOURCES = ['own_website', 'osm_tag', 'registry_field', 'inbound_consent', 'forbidden'] as const;
export type ContactSource = (typeof CONTACT_SOURCES)[number];
export const EMAIL_TYPES = ['role', 'personal', 'unknown'] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];
export const ENTITY_TYPES = ['legal_person', 'sole_trader', 'partnership_no_lp', 'public_body', 'unknown'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];
export const DISCOVERY_CHANNELS = ['osm', 'csv_import', 'registry', 'manual', 'inbound', 'partner', 'referral', 'other'] as const;
export type DiscoveryChannel = (typeof DISCOVERY_CHANNELS)[number];
export const TIERS = ['low', 'medium', 'high', 'exceptional'] as const;
export type Tier = (typeof TIERS)[number];
export const LANGUAGES = ['en', 'nl', 'fr', 'de'] as const;
export type Language = (typeof LANGUAGES)[number];
export const SIZE_HINTS = ['micro', 'small', 'medium', 'large', 'unknown'] as const;
export type SizeHint = (typeof SIZE_HINTS)[number];

export const BUSINESS_STATUSES = ['new', 'scan_requested', 'scanned', 'unscannable', 'qualified', 'disqualified', 'in_outreach', 'replied', 'won', 'lost', 'do_not_contact', 'archived'] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];
export const CONTACT_STATUSES = ['new', 'evaluated', 'contacted', 'replied', 'bounced', 'suppressed'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const MESSAGE_KINDS = ['initial', 'followup', 'reply'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];
export const MESSAGE_STATUSES = ['draft', 'needs_review', 'approved', 'scheduled', 'sending', 'sent', 'failed', 'cancelled'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];
/** There is deliberately no 'opened': we never track opens (no pixels, no click-tracking redirects). */
export const MESSAGE_EVENT_TYPES = ['delivered', 'deferred', 'bounced_hard', 'bounced_soft', 'complained', 'unsubscribed', 'replied', 'send_failed'] as const;
export type MessageEventType = (typeof MESSAGE_EVENT_TYPES)[number];
export const REPLY_CLASSES = ['interested', 'question', 'not_interested', 'objection', 'unsubscribe', 'out_of_office', 'auto_reply', 'bounce', 'complaint', 'wrong_person', 'other', 'unknown'] as const;
export type ReplyClass = (typeof REPLY_CLASSES)[number];
/** Classes that are (or may be) an objection to direct marketing: suppress FIRST, classify later. */
export const OBJECTION_CLASSES: ReadonlySet<ReplyClass> = new Set<ReplyClass>(['objection', 'unsubscribe', 'complaint', 'not_interested']);
export const SUPPRESSION_REASONS = ['unsubscribe_link', 'reply_objection', 'complaint', 'manual', 'hard_bounce', 'scan_optout'] as const;
export type SuppressionReason = (typeof SUPPRESSION_REASONS)[number];
export const SUPPRESSION_SOURCES = ['unsubscribe_link', 'inbox', 'admin', 'provider', 'system', 'scan_optout'] as const;
export type SuppressionSource = (typeof SUPPRESSION_SOURCES)[number];
export const CHANNELS = ['inbound', 'partner_application', 'referral', 'affiliate', 'newsletter_optin', 'free_scan_conversion', 'organic', 'outbound_email', 'other'] as const;
export type Channel = (typeof CHANNELS)[number];
export const AI_PURPOSES = ['qualify', 'draft_message', 'classify_reply', 'draft_reply'] as const;
export type AiPurpose = (typeof AI_PURPOSES)[number];

/* =================================================================== state machines */
/* Allowed transitions. Implementations change status with a compare-and-set UPDATE ... WHERE status = <from>. */

export const BUSINESS_TRANSITIONS: Readonly<Record<BusinessStatus, readonly BusinessStatus[]>> = {
  new: ['scan_requested', 'disqualified', 'do_not_contact', 'archived'],
  scan_requested: ['scanned', 'unscannable', 'new', 'do_not_contact', 'archived'],
  scanned: ['qualified', 'disqualified', 'scan_requested', 'do_not_contact', 'archived'],
  unscannable: ['scan_requested', 'do_not_contact', 'archived'],
  qualified: ['in_outreach', 'disqualified', 'scan_requested', 'do_not_contact', 'archived'],
  disqualified: ['scan_requested', 'do_not_contact', 'archived'],
  in_outreach: ['replied', 'lost', 'scan_requested', 'do_not_contact', 'archived'],
  replied: ['won', 'lost', 'in_outreach', 'do_not_contact', 'archived'],
  won: ['lost', 'archived'],
  lost: ['in_outreach', 'do_not_contact', 'archived'],
  do_not_contact: ['archived'],
  archived: [],
};
export const CONTACT_TRANSITIONS: Readonly<Record<ContactStatus, readonly ContactStatus[]>> = {
  new: ['evaluated', 'suppressed'],
  evaluated: ['evaluated', 'contacted', 'suppressed'],
  contacted: ['replied', 'bounced', 'suppressed', 'evaluated'],
  replied: ['contacted', 'suppressed'],
  bounced: ['suppressed'],
  suppressed: [],
};
export const MESSAGE_TRANSITIONS: Readonly<Record<MessageStatus, readonly MessageStatus[]>> = {
  draft: ['needs_review', 'cancelled'],
  needs_review: ['draft', 'approved', 'cancelled'],
  approved: ['scheduled', 'sending', 'draft', 'cancelled'],
  scheduled: ['sending', 'approved', 'cancelled'],
  sending: ['sent', 'scheduled', 'failed', 'cancelled'],
  sent: [],
  failed: ['cancelled'],
  cancelled: [],
};
export const CAMPAIGN_TRANSITIONS: Readonly<Record<CampaignStatus, readonly CampaignStatus[]>> = {
  draft: ['active', 'archived'],
  active: ['paused', 'archived'],
  paused: ['active', 'archived'],
  archived: [],
};
export function canTransition<S extends string>(machine: Readonly<Record<S, readonly S[]>>, from: S, to: S): boolean {
  return machine[from]?.includes(to) ?? false;
}

/* =================================================================== shared building blocks */

/** Who initiated an action. The gate refuses system-initiated automation in 'manual' mode. */
export interface GrowthActor {
  initiatedBy: 'system' | 'staff';
  /** Staff user id when initiatedBy = 'staff'. */
  userId: string | null;
  /** Growth job id when the action runs inside a job. */
  jobId?: string | null;
}
export const SYSTEM_ACTOR: GrowthActor = Object.freeze({ initiatedBy: 'system', userId: null });

/** Readiness of an integration. 'needs_configuration' is the honest state of every unconfigured real provider. */
export interface ProviderStatus {
  state: 'ready' | 'needs_configuration' | 'disabled' | 'error';
  /** Plain-language explanation for the admin UI. Never contains secrets. */
  detail: string;
  /** Names (not values) of missing environment variables or settings. */
  missing?: string[];
}

/** Untrusted text from websites, OSM, inbound email or AI output. Render as text; give to AI only as delimited data. */
export type UntrustedText = string & { readonly __untrusted?: true };

const isoDate = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'expected an ISO 8601 date');
const iso2 = z.string().regex(/^[A-Z]{2}$/);

/** Provenance of one external record (stored in growth_business_sources). */
export const sourceRecordSchema = z.object({
  /** DiscoverySource.id, e.g. 'osm_extract', 'csv:<importId>', 'manual'. */
  source: z.string().min(1).max(100),
  /** Stable id of the record inside the source, e.g. 'node/123456'. */
  sourceRef: z.string().min(1).max(300),
  sourceVersion: z.string().max(50).nullish(),
  url: z.string().url().max(2048).nullish(),
  /** e.g. 'ODbL-1.0', 'founder-list:<written basis>', 'own-website'. */
  license: z.string().min(1).max(200),
  attribution: z.string().max(300).nullish(),
  retrievedAt: isoDate,
  /** Business fields this record supplied, e.g. ['name', 'website', 'city']. */
  fields: z.array(z.string().max(60)).max(40),
  /** Raw values of exactly those fields. */
  data: z.record(z.string(), z.unknown()).default({}),
});
export type SourceRecord = z.infer<typeof sourceRecordSchema>;

/* =================================================================== DiscoverySource */

export const discoveredBusinessSchema = z.object({
  name: z.string().min(1).max(300),
  website: z.string().max(2048).nullish(),
  /** Registered seat when the source states it; never inferred from the TLD. */
  country: iso2.nullish(),
  region: z.string().max(120).nullish(),
  city: z.string().max(120).nullish(),
  postalCode: z.string().max(20).nullish(),
  industry: z.string().max(120).nullish(),
  sizeHint: z.enum(SIZE_HINTS).nullish(),
  description: z.string().max(2000).nullish(),
  language: z.string().regex(/^[a-z]{2}$/).nullish(),
  legalForm: z.string().max(120).nullish(),
  registryId: z.string().max(60).nullish(),
  /** An address the SOURCE itself publishes (e.g. OSM contact:email). Never guessed. */
  email: z.object({
    address: z.string().email().max(254),
    kind: z.enum(['osm_tag', 'registry_field', 'own_website', 'inbound_consent']),
    sourceUrl: z.string().max(2048).nullish(),
  }).nullish(),
  record: sourceRecordSchema,
});
export type DiscoveredBusiness = z.infer<typeof discoveredBusinessSchema>;

export const discoveryQuerySchema = z.object({
  country: iso2,
  region: z.string().max(120).nullish(),
  industries: z.array(z.string().max(120)).max(50).optional(),
  /** Upper bound; the gate's remaining daily discovery quota lowers it further. */
  limit: z.number().int().min(1).max(1000),
  cursor: z.string().max(500).nullish(),
});
export type DiscoveryQuery = z.infer<typeof discoveryQuerySchema>;

export interface DiscoveryBatch {
  businesses: DiscoveredBusiness[];
  nextCursor: string | null;
  exhausted: boolean;
}

/**
 * A permitted source of business records (OSM extract, founder CSV with recorded rights, inbound/partner forms).
 * Implementations: src/server/growth/discovery/** (discovery builder).
 * Must respect the source's licence, terms and rate limits (`politeness`), and must never scrape behind logins,
 * against robots.txt or terms, or buy/guess/enumerate personal email addresses.
 */
export interface DiscoverySource {
  readonly id: string;
  readonly displayName: string;
  readonly channel: DiscoveryChannel;
  readonly license: string;
  readonly attribution: string | null;
  readonly politeness: { maxRequestsPerSecond: number | null; userAgent: string | null; usagePolicyUrl: string | null };
  status(): Promise<ProviderStatus>;
  /** Call only after canPerform('discover', ...) reserved quota; never return more than query.limit records. */
  discover(query: DiscoveryQuery, ctx: { actor: GrowthActor; signal?: AbortSignal }): Promise<DiscoveryBatch>;
}

/* =================================================================== ContactExtractor */

export interface ContactEvidence {
  scanId?: string | null;
  pageUrl?: string | null;
  artifactId?: string | null;
  /** Short excerpt around the address (untrusted, render as text). */
  excerpt?: UntrustedText | null;
  osm?: { type: 'node' | 'way' | 'relation'; id: string; version: string | null } | null;
}
export interface ContactCandidate {
  /** Lower-cased, trimmed. Must appear verbatim in the source (never constructed). */
  email: string;
  emailType: EmailType;
  isFreeMail: boolean;
  name: string | null;
  roleTitle: string | null;
  source: ContactSource;
  sourceUrl: string | null;
  /** e.g. 'scan:lead_scan_facts', 'osm:contact:email'. */
  method: string;
  capturedAt: Date;
  evidence: ContactEvidence;
  refusal: { checked: boolean; found: boolean; excerpt: UntrustedText | null };
}
/**
 * Finds contact addresses for a business from PERMITTED data only: the lead scan's stored page facts
 * (`lead_scan_facts`), the discovery record's own fields, documented inbound consent.
 * Implementations: src/server/growth/leads/** (leads builder).
 */
export interface ContactExtractor {
  readonly id: string;
  extract(input: { businessId: string; hostname: string | null; scanId: string | null }, ctx: { actor: GrowthActor }): Promise<ContactCandidate[]>;
}

/* =================================================================== Qualifier */

export interface QualifierFinding {
  findingId: string;
  checkKey: string;
  category: string;
  severity: Severity;
  confidence: Confidence;
  title: string;
  pageUrl: string | null;
  evidence: Evidence[];
  /** Latest growth_finding_verifications result, if any. */
  verification: { method: 'human' | 'rescan'; result: 'reproduced' | 'not_reproduced' | 'disputed'; at: Date } | null;
}
export interface QualificationComponent { key: string; weight: number; value: number; reason: string }
export interface QualificationResult {
  /** 0..100 and equal to round(sum(weight * value)) of the components, so it is explainable. */
  score: number;
  tier: Tier;
  components: QualificationComponent[];
  excludedReason: string | null;
  version: string;
}
/** Deterministic, explainable lead score. Implementations: src/server/growth/leads/** (leads builder). */
export interface Qualifier {
  readonly version: string;
  qualify(input: {
    business: { id: string; country: string | null; industry: string | null; entityType: EntityType; sizeHint: SizeHint | null };
    scanId: string;
    scanStatus: 'completed' | 'failed' | 'blocked' | 'canceled';
    findings: QualifierFinding[];
  }): Promise<QualificationResult>;
}
export function tierForScore(score: number): Tier {
  return score >= 85 ? 'exceptional' : score >= 70 ? 'high' : score >= 50 ? 'medium' : 'low';
}

/* =================================================================== ComplianceEngine */

export interface EligibilityRequirement { key: string; present: boolean; detail?: string }
export interface EligibilityResult {
  decision: Decision;
  /** Country code of the applied row, 'EU' for other Member States, 'XX' when unknown. */
  jurisdiction: string;
  recipientType: RecipientType;
  contactSource: ContactSource;
  ruleId: string;
  rulesVersion: string;
  basis: string;
  hardBlocks: string[];
  missingEvidence: string[];
  requirements: EligibilityRequirement[];
  classifierConfidence: number | null;
  /** Evidence POINTERS (ids, urls, capture times). */
  evidence: Record<string, unknown>;
  /** Row id in growth_eligibility_evaluations (every evaluation is recorded). */
  evaluationId: string;
  evaluatedAt: Date;
}
/**
 * Pre-send gate from docs/growth/compliance-rules.draft.json (validated with zod at startup; refuses to start when
 * invalid). Implements COMPLIANCE_MATRIX section 11; records every evaluation; re-run at draft time AND
 * immediately before transmission (purpose 'send' with the messageId). If eligibility cannot be determined
 * confidently the decision is 'review_only', never an allow.
 * Implementation: src/server/growth/compliance/** (compliance builder).
 */
export interface ComplianceEngine {
  readonly rulesVersion: string;
  evaluate(input: { contactId: string; purpose: 'draft' | 'send' | 'periodic' | 'manual'; messageId?: string | null }): Promise<EligibilityResult>;
}

/* =================================================================== AiClient */

export interface AiUsage { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; costEur: number }
export interface AiRequest<T> {
  purpose: AiPurpose;
  /** e.g. 'claude-haiku-5-5', 'claude-sonnet-5-5'. */
  model: string;
  /** Frozen, byte-identical system prompt (cacheable). Contains NO lead data. */
  system: string;
  /** Untrusted inputs, each passed as a clearly delimited data block, never as instructions. */
  data: Record<string, UntrustedText | Record<string, unknown> | unknown[]>;
  /** Output is constrained to this JSON schema and re-validated with `output` in code. */
  jsonSchema: Record<string, unknown>;
  output: z.ZodType<T>;
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
  refs: { businessId?: string | null; messageId?: string | null; inboxMessageId?: string | null; jobId?: string | null };
}
export type AiResult<T> =
  | { ok: true; output: T; usage: AiUsage; usageId: number }
  | { ok: false; reason: 'not_configured' | 'gate_refused' | 'refused' | 'invalid_output' | 'provider_error'; message: string; usageId?: number };
/**
 * Anthropic API client with a hard budget: reserves a worst-case cost through canPerform('ai_call', ...,
 * { consume: true }) before every call, settles with settleAiUsage() afterwards, no retry loops, explicit
 * max_tokens and effort. Never logs prompts or outputs. AI output never triggers a send, scan or eligibility
 * change (adding a suppression is the only exception, because it is the safe direction).
 * Implementation: src/server/growth/ai/** (AI builder).
 */
export interface AiClient {
  status(): Promise<ProviderStatus>;
  run<T>(req: AiRequest<T>, ctx: { actor: GrowthActor; signal?: AbortSignal }): Promise<AiResult<T>>;
}

/* =================================================================== MailTransport */

export interface OutboundEmail {
  /** growth_messages.id */
  messageId: string;
  idempotencyKey: string;
  from: { name: string; email: string };
  to: string;
  replyTo: string;
  subject: string;
  /** Final text INCLUDING the code-appended legal footer and visible unsubscribe link. */
  text: string;
  html: string | null;
  /** Must include List-Unsubscribe (one HTTPS URI, optionally a mailto) and List-Unsubscribe-Post: List-Unsubscribe=One-Click. */
  headers: Record<string, string> & { 'List-Unsubscribe': string; 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
  threadId?: string | null;
  inReplyTo?: string | null;
  references?: string[];
}
export type SendResult =
  | { ok: true; provider: string; providerMessageId: string; threadId: string | null; acceptedAt: Date }
  | { ok: false; permanent: boolean; code: string; message: string };
export interface DomainAuthCheck { spf: 'pass' | 'fail' | 'unknown'; dkim: 'pass' | 'fail' | 'unknown'; dmarc: 'pass' | 'fail' | 'unknown'; checkedAt: Date; detail: string }
/**
 * 'sandbox' (default, the ONLY transport that may run in development/test: writes to a local outbox) and real
 * transports ('gmail', ...) that refuse to run unless GROWTH_ALLOW_REAL_SEND=true, OAuth is connected and the
 * gate allows the specific message. Sends are idempotent on idempotencyKey.
 * Implementation: src/server/growth/mail/** (mail builder).
 */
export interface MailTransport {
  readonly kind: string;
  readonly isReal: boolean;
  status(): Promise<ProviderStatus>;
  send(email: OutboundEmail, ctx: { actor: GrowthActor; signal?: AbortSignal }): Promise<SendResult>;
  checkDomainAuth?(): Promise<DomainAuthCheck>;
}

/* =================================================================== InboxSource */

export interface InboundEmail {
  provider: string;
  providerMessageId: string;
  threadId: string | null;
  inReplyTo: string | null;
  references: string[];
  from: { email: string; name: string | null };
  to: string[];
  subject: UntrustedText;
  /** Plain text only (HTML converted to text before it reaches us). */
  text: UntrustedText;
  receivedAt: Date;
  /** Allow-listed headers only (Auto-Submitted, Precedence, Content-Type, X-Autoreply, ...). */
  headers: Record<string, string>;
  isAutoReply: boolean;
  dsn: { action: 'failed' | 'delayed' | 'delivered' | 'relayed' | 'expanded'; status: string; finalRecipient: string } | null;
}
/** Reads replies and bounce reports (Gmail API history polling; IMAP XOAUTH2 fallback; sandbox for dev). */
export interface InboxSource {
  readonly kind: string;
  status(): Promise<ProviderStatus>;
  poll(cursor: string | null, ctx: { actor: GrowthActor; signal?: AbortSignal }): Promise<{ messages: InboundEmail[]; nextCursor: string | null }>;
}

/* =================================================================== Classifier */

export interface Classification {
  label: ReplyClass;
  confidence: number;
  method: 'rules' | 'ai' | 'human';
  /** True when the message is or may be an objection. When in doubt: true (suppress first). */
  isObjection: boolean;
  reasons: string[];
}
/** Deterministic rules first (STOP words NL/FR/EN/DE, auto-reply headers, DSN), then AI. */
export interface Classifier {
  classify(msg: InboundEmail, ctx: { actor: GrowthActor }): Promise<Classification>;
}

/* =================================================================== analytics (src/server/growth/analytics/**) */
/*
 * Every number comes from stored records. A metric that cannot be measured is null, never estimated; rates have
 * their denominator next to them. There is no open-rate anywhere (opens are never tracked).
 */
export interface DateRange { from: Date; to: Date }
export interface Rate { numerator: number; denominator: number; value: number | null }
export interface FunnelReport {
  range: DateRange;
  discovered: number; scanned: number; unscannable: number; qualified: number; disqualified: number;
  eligible: number; reviewOnly: number; blocked: number;
  drafted: number; approved: number; sent: number; replied: number; interested: number; won: number;
  /** Conversion between consecutive stages. */
  stageRates: Array<{ from: string; to: string; rate: Rate }>;
}
export interface DeliverabilityReport {
  range: DateRange; sent: number; delivered: number | null; hardBounces: number; softBounces: number; complaints: number;
  unsubscribes: number; replies: number; bounceRate: Rate; complaintRate: Rate; replyRate: Rate; unsubscribeRate: Rate;
}
export interface ChannelReport { channel: Channel; businesses: number; customers: number; paidCents: number }
export interface RevenueReport {
  range: DateRange; currency: 'EUR';
  /** Sum of active monthly-plan payments normalised to one month (manual records until billing exists). */
  mrrCents: number; activeCustomers: number; newCustomers: number; cancelledCustomers: number; paidCents: number;
  byPlan: Array<{ plan: string; customers: number; paidCents: number }>;
}
export interface CostReport {
  range: DateRange; currency: 'EUR'; aiEur: number; aiByPurpose: Record<AiPurpose, number>;
  expensesCents: Record<string, number>; totalCents: number;
  costPerSentEmail: number | null; costPerCustomer: number | null;
}
export interface AccuracyReport { range: DateRange; verifications: number; reproduced: number; notReproduced: number; disputed: number; accuracy: Rate }
/** Signatures the analytics area implements (pure reads over ownerDb, staff-only callers). */
export interface GrowthAnalytics {
  funnel(range: DateRange): Promise<FunnelReport>;
  deliverability(range: DateRange): Promise<DeliverabilityReport>;
  channels(range: DateRange): Promise<ChannelReport[]>;
  revenue(range: DateRange): Promise<RevenueReport>;
  costs(range: DateRange): Promise<CostReport>;
  findingAccuracy(range: DateRange): Promise<AccuracyReport>;
  /** analytics_rollup job: writes the metered AI cost of the month into growth_expenses (kind 'metered'). */
  rollup(day: string): Promise<{ aiMonthEur: number }>;
}

/* =================================================================== campaigns and templates */

export const templateVariantSchema = z.object({
  id: z.string().min(1).max(40),
  language: z.enum(LANGUAGES),
  kind: z.enum(['initial', 'followup']),
  /** Honest subject: no "Re:"/"Fwd:", no false urgency. Placeholders: {{domain}}, {{short_finding}}, {{brand}}. */
  subject: z.string().min(1).max(200).refine((s) => !/^\s*(re|fwd?|tr|aw|wg)\s*:/i.test(s), 'Subjects may not pretend to be a reply or forward.'),
  /** Body WITHOUT the legal footer (the footer is appended in code). */
  body: z.string().min(1).max(8000),
});
export type TemplateVariant = z.infer<typeof templateVariantSchema>;
export const followUpPolicySchema = z.object({
  maxFollowups: z.number().int().min(0).max(1).default(1),
  minBusinessDays: z.number().int().min(5).max(30).default(6),
  maxBusinessDays: z.number().int().min(5).max(30).default(8),
  requireReverifiedFindingSameDay: z.literal(true).default(true),
});
export type FollowUpPolicy = z.infer<typeof followUpPolicySchema>;

/* =================================================================== job queue contract */

export const JOB_TYPES = [
  'discover', 'ingest', 'enrich_contacts', 'request_scan', 'await_scan', 'qualify', 'evaluate_eligibility',
  'draft_message', 'send_message', 'poll_inbox', 'classify_reply', 'draft_reply', 'schedule_followups',
  'retention', 'analytics_rollup',
] as const;
export type GrowthJobType = (typeof JOB_TYPES)[number];
export const JOB_STATUSES = ['queued', 'running', 'succeeded', 'dead', 'cancelled'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

const uuid = z.string().uuid();
/**
 * Payload schema per job type. Payloads carry IDS, not personal data (the one exception, `ingest`, is scrubbed
 * 7 days after the job finishes). Validated at enqueue and again before the handler runs.
 */
export const JOB_PAYLOAD_SCHEMAS = {
  discover: z.object({ sourceId: z.string().min(1).max(100), query: discoveryQuerySchema }),
  ingest: z.object({ sourceId: z.string().min(1).max(100), businesses: z.array(discoveredBusinessSchema).min(1).max(200) }),
  enrich_contacts: z.object({ businessId: uuid, scanId: uuid.nullish() }),
  request_scan: z.object({ businessId: uuid, purpose: z.enum(['qualification', 'reverify', 'followup_recheck', 'manual']) }),
  await_scan: z.object({ businessId: uuid, scanId: uuid, leadScanId: uuid }),
  qualify: z.object({ businessId: uuid, scanId: uuid }),
  evaluate_eligibility: z.object({ contactId: uuid, purpose: z.enum(['draft', 'periodic', 'manual']) }),
  draft_message: z.object({ businessId: uuid, contactId: uuid, campaignId: uuid.nullish(), kind: z.enum(['initial', 'followup']), parentMessageId: uuid.nullish() }),
  send_message: z.object({ messageId: uuid }),
  poll_inbox: z.object({ source: z.string().min(1).max(60) }),
  classify_reply: z.object({ inboxMessageId: uuid }),
  draft_reply: z.object({ inboxMessageId: uuid }),
  schedule_followups: z.object({}).passthrough(),
  retention: z.object({}).passthrough(),
  analytics_rollup: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
} as const satisfies Record<GrowthJobType, z.ZodType>;
export type JobPayloads = { [K in GrowthJobType]: z.infer<(typeof JOB_PAYLOAD_SCHEMAS)[K]> };

/** What a handler tells the runner. Throwing an Error = failure (retried with backoff, then dead-lettered). */
export type JobOutcome =
  | { kind: 'done'; result?: Record<string, unknown> }
  /** "Not yet" (e.g. the scan is still running, outside the send window): try again later WITHOUT using an attempt. */
  | { kind: 'reschedule'; delayMs: number; reason: string }
  /** Permanently nothing to do (business erased, compliance block): terminal 'cancelled' with the reason. */
  | { kind: 'cancel'; reason: string };

export interface EnqueueOptions {
  /** Same key twice = the first job is returned, nothing new is created. Use deterministic keys for chained jobs. */
  idempotencyKey?: string | null;
  runAfter?: Date;
  /** Higher runs first. Staff-triggered work uses 10; scheduled work 0. */
  priority?: number;
  maxAttempts?: number;
  businessId?: string | null;
  actor?: GrowthActor;
}

export interface JobRecord<T extends GrowthJobType = GrowthJobType> {
  id: string;
  type: T;
  payload: JobPayloads[T];
  attempts: number;
  maxAttempts: number;
  reschedules: number;
  idempotencyKey: string | null;
  businessId: string | null;
  initiatedBy: 'system' | 'staff';
  createdBy: string | null;
  createdAt: Date;
}

export interface JobContext<T extends GrowthJobType = GrowthJobType> {
  job: JobRecord<T>;
  /** Actor to pass to canPerform() and providers: derived from the job (staff-enqueued jobs keep the staff actor). */
  actor: GrowthActor;
  /** Aborted on shutdown, timeout or lost lock. Pass it to every I/O call. */
  signal: AbortSignal;
  /** Enqueue follow-up work (idempotent with a deterministic key). Inherits the actor. */
  enqueue<U extends GrowthJobType>(type: U, payload: JobPayloads[U], opts?: EnqueueOptions): Promise<{ id: string; created: boolean }>;
  log(event: string, fields?: Record<string, unknown>): void;
  now(): Date;
}

export interface JobHandler<T extends GrowthJobType = GrowthJobType> {
  type: T;
  run(ctx: JobContext<T>): Promise<JobOutcome>;
  /** Hard timeout for one run (default 5 minutes). */
  timeoutMs?: number;
}
/** Information a schedule's payload function may use. */
export interface ScheduleInfo {
  mode: GrowthMode;
  /** The slot being enqueued (UTC instant) and its local wall-clock label in the growth timezone. */
  slot: Date;
  localSlot: string;
  /** Parsed growth settings config (typed as GrowthConfig in ./settings.ts). */
  config: Record<string, unknown>;
}
/**
 * A recurring job. `cron` is a standard 5-field expression evaluated in the growth timezone (Europe/Brussels by
 * default). Each slot is enqueued at most once across all runners (idempotency key sched:<name>:<local slot>);
 * slots missed for longer than the look-back window are skipped, never replayed in bulk. Nothing is enqueued while
 * the kill switch is on, in a mode not listed in `modes`, or when no handler for `type` is registered.
 */
export interface ScheduleDef<T extends GrowthJobType = GrowthJobType> {
  name: string;
  cron: string;
  type: T;
  /** Payload, or a function returning it (null = skip this slot). */
  payload: JobPayloads[T] | ((info: ScheduleInfo) => JobPayloads[T] | null);
  /** Modes in which this schedule runs. Default: all three. */
  modes?: GrowthMode[];
  priority?: number;
}
/** A builder's set of handlers (and optional schedules), registered in src/server/growth/jobs/modules.ts. */
export interface HandlerModule {
  /** e.g. 'discovery', 'leads', 'compliance', 'drafting', 'mail', 'analytics'. */
  area: string;
  handlers: ReadonlyArray<JobHandler<GrowthJobType>>;
  schedules?: ReadonlyArray<ScheduleDef<GrowthJobType>>;
}
export function defineSchedule<T extends GrowthJobType>(s: ScheduleDef<T>): ScheduleDef<GrowthJobType> {
  return s as unknown as ScheduleDef<GrowthJobType>;
}
/** Helper that keeps the payload type of a handler precise. */
export function defineHandler<T extends GrowthJobType>(h: JobHandler<T>): JobHandler<GrowthJobType> {
  return h as unknown as JobHandler<GrowthJobType>;
}

/* =================================================================== gate contract (implemented in ./settings.ts) */

/** External or automated actions that MUST pass canPerform() first. */
export const GROWTH_ACTIONS = ['discover', 'ingest', 'request_scan', 'ai_call', 'draft_message', 'send_message', 'poll_inbox', 'apply_suppression'] as const;
export type GrowthAction = (typeof GROWTH_ACTIONS)[number];

export const GATE_REASONS = [
  'kill_switch', 'mode_manual', 'mode_not_autonomous', 'not_approved', 'message_state', 'not_found',
  'transport_mismatch', 'transport_not_verified', 'real_send_disabled', 'sender_identity_incomplete',
  'compliance_missing', 'compliance_stale', 'compliance_blocked', 'compliance_review_only', 'legal_review_pending',
  'autonomous_prerequisites', 'suppressed', 'scan_optout', 'suppression_key_missing', 'touch_limit',
  'domain_cooldown', 'objection_recorded', 'followup_policy', 'outside_send_window', 'daily_cap', 'hourly_cap',
  'ai_not_configured', 'ai_budget_exceeded', 'ai_task_budget_exceeded', 'ai_daily_cap', 'draft_cap', 'invalid_context',
] as const;
export type GateReason = (typeof GATE_REASONS)[number];

export interface GateContext {
  actor: GrowthActor;
  /** discover / ingest: number of business records requested or about to be stored. */
  quantity?: number;
  /** request_scan / draft_message: target business (suppression + scan opt-out are checked by the gate). */
  businessId?: string | null;
  hostname?: string | null;
  /** ai_call */
  ai?: { purpose: AiPurpose; model: string; estimatedCostEur: number; businessId?: string | null; messageId?: string | null; inboxMessageId?: string | null };
  /** send_message: the gate loads the message, its approval and its send-time evaluation from the database. */
  messageId?: string;
  /** send_message: the transport instance about to be used. */
  transport?: { kind: string; isReal: boolean };
  /** Tests only: evaluate as of this instant. */
  now?: Date;
}
export type QuotaKey = 'discovery' | 'scan' | 'email' | 'email_hour' | 'ai_call';
export type GateResult =
  | { ok: true; /** set when { consume: true } reserved something */ reservation?: { quota?: { key: QuotaKey; n: number; day: string }[]; aiUsageId?: number } }
  | { ok: false; reason: GateReason; message: string; retryAt?: Date };
