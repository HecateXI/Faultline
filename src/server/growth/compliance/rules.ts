/**
 * Typed, versioned compliance rules (docs/growth/compliance-rules.draft.json, embedded in ./rules-data.ts).
 *
 * The data is validated with zod when this module loads: if it is invalid the module throws, so neither the web app
 * nor the growth runner can start with broken rules (COMPLIANCE_MATRIX 13: "refuse to start if invalid").
 * tests/growth/pipeline/compliance-rules.test.ts proves the embedded data equals the JSON document.
 *
 * DRAFT: not legal advice and not legally certified. No jurisdiction is approved: `legalReview.status` in this file is
 * informational; the source of truth for approvals is the growth_legal_reviews table (recorded by an admin after a
 * lawyer's review, bound to RULES_VERSION).
 */
import { z } from 'zod';
import { CONTACT_SOURCES, DECISIONS, RECIPIENT_TYPES, strictest, type ContactSource, type Decision, type RecipientType } from '../types';
import { RULES_DATA } from './rules-data';

/** Evidence items a rule can require (rules `requiredEvidence`). */
export const EVIDENCE_KEYS = [
  'registeredSeatCountry', 'legalFormWithEvidence', 'roleAddressOnOwnDomain', 'sourceUrlAndCapture',
  'refusalStatementChecked', 'verifiedFindingIds', 'relevanceJustification', 'publishedByAddressHolder',
] as const;
export type EvidenceKey = (typeof EVIDENCE_KEYS)[number];

/** Hard-block ids of the rules file (`global.hardBlocks`). */
export const HARD_BLOCK_IDS = ['SUPPRESSED', 'SCAN_OPTOUT', 'FORBIDDEN_SOURCE', 'FREE_MAIL', 'REFUSAL_STATEMENT', 'NO_VERIFIED_FINDING', 'TOUCH_LIMIT', 'CONSUMER'] as const;
export type HardBlockId = (typeof HARD_BLOCK_IDS)[number];

const decision = z.enum(DECISIONS);
const code2 = z.string().regex(/^[A-Z]{2}$/);
const strs = z.array(z.string().min(1));

const recipientRuleSchema = z.object({
  decision,
  basis: z.string().min(1),
  sources: strs,
  targetAfterLegalReview: z.literal('allow_auto').optional(),
  ifSenderOverlayDisapplied: decision.optional(),
  requiredEvidence: z.array(z.enum(EVIDENCE_KEYS)).optional(),
  conditions: strs.optional(),
  lawyer: strs.optional(),
}).strict();
export type RecipientRule = z.infer<typeof recipientRuleSchema>;

const jurisdictionSchema = z.object({
  code: code2,
  name: z.string().min(1),
  match: z.union([
    z.object({ countryCodes: z.array(code2).min(1) }).strict(),
    z.object({ euMemberNotListed: z.literal(true) }).strict(),
    z.object({ fallback: z.literal(true) }).strict(),
  ]),
  legalReview: z.object({ status: z.enum(['pending', 'approved', 'rejected']), reviewer: z.string().nullable(), date: z.string().nullable() }).strict(),
  applicableLaw: z.array(z.object({ instrument: z.string(), why: z.string(), sources: strs }).strict()),
  consentModel: z.string(),
  legalPersonForms: z.object({ allow: strs, reviewOnly: strs.optional(), naturalPerson: strs.optional() }).strict().optional(),
  rules: z.object({
    legal_person_generic: recipientRuleSchema, named_employee: recipientRuleSchema, sole_trader: recipientRuleSchema,
    consumer: recipientRuleSchema, unknown_entity: recipientRuleSchema,
  }).strict(),
  sourceOverrides: z.partialRecord(z.enum(CONTACT_SOURCES), decision).optional(),
  disclosures: strs,
  prohibited: strs.optional(),
  unsubscribe: z.object({
    statutoryDeadline: z.string(), ourSlaBusinessDays: z.number().int().min(0),
    businessDays: z.number().int().min(0).optional(), mechanismMinValidityDays: z.number().int().min(0).optional(),
  }).strict(),
  recordKeeping: strs.optional(),
  penalties: z.object({ summary: z.string(), sources: strs }).strict(),
  lawyerQuestions: strs,
  note: z.string().optional(),
}).strict();
export type JurisdictionRule = z.infer<typeof jurisdictionSchema>;

const sourceModifierSchema = z.union([
  z.object({ effect: z.literal('none') }).strict(),
  z.object({ effect: z.literal('cap'), cap: decision, exceptions: z.partialRecord(code2, decision).optional(), action: z.string().optional(), sources: strs.optional() }).strict(),
  z.object({ effect: z.literal('override'), decision, requires: strs.optional(), note: z.string().optional(), sources: strs.optional() }).strict(),
]);
export type SourceModifier = z.infer<typeof sourceModifierSchema>;

export const complianceRulesSchema = z.object({
  $comment: z.string(),
  meta: z.object({
    schemaVersion: z.literal(1), rulesVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}\.[a-z0-9.]+$/), status: z.string(),
    researchedOn: z.string(), senderEstablishment: code2, matrixDoc: z.string(), sourceStatusLegend: z.record(z.string(), z.string()),
  }).strict(),
  vocabulary: z.object({
    decisions: z.record(z.enum(DECISIONS), z.string()),
    strictnessOrder: z.tuple([z.literal('block'), z.literal('review_only'), z.literal('allow_with_review'), z.literal('allow_auto')]),
    recipientTypes: z.record(z.enum(RECIPIENT_TYPES), z.string()),
    contactSources: z.record(z.enum(CONTACT_SOURCES), z.string()),
  }).strict(),
  global: z.object({
    operatingModeDefault: z.literal('supervised'),
    precedence: z.string(),
    countryDetermination: z.string(),
    classifierConfidenceThreshold: z.number().min(0.5).max(1),
    belowThresholdTreatAs: z.literal('unknown_entity'),
    senderOverlay: z.object({
      id: z.string(), rule: z.string(), decisionFor: z.record(z.enum(RECIPIENT_TYPES), decision), appliesTo: z.string(),
      /** Optional in later versions: jurisdictions where a lawyer confirmed the overlay does not apply. */
      disappliedFor: z.array(code2).optional(), sources: strs,
    }).strict(),
    roleAddressAllowlist: z.array(z.string().regex(/^[a-z0-9._-]+$/)).min(1),
    roleAddressExcluded: z.array(z.string().regex(/^[a-z0-9._-]+$/)),
    freeMailDomainsExamples: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)),
    hardBlocks: z.array(z.object({ id: z.enum(HARD_BLOCK_IDS), when: z.string() }).strict()),
    sourceModifiers: z.object({
      own_website: sourceModifierSchema, osm_tag: sourceModifierSchema, registry_field: sourceModifierSchema,
      inbound_consent: sourceModifierSchema, forbidden: sourceModifierSchema,
    }).strict(),
    autoSendRequires: strs,
    requiredMessageElements: z.array(z.object({ id: z.string(), text: z.string(), appendedBy: z.literal('code'), sources: strs.optional() }).strict()),
    prohibitedPractices: strs,
    prohibitedPracticesSources: strs,
    touchLimits: z.object({
      maxMessagesPerDomain: z.number().int().min(1).max(2), followUpAfterDays: z.tuple([z.number().int(), z.number().int()]),
      followUpRequiresFindingReverifiedSameDay: z.literal(true), cooldownDaysAfterCap: z.number().int().min(365), noMessageAfterObjection: z.literal(true),
    }).strict(),
    unsubscribe: z.record(z.string(), z.unknown()),
    art14: z.object({ deliverAt: z.string(), uncontactedPersonalDataMaxDays: z.number().int().min(1).max(31), objectionRightPresentation: z.string(), contentItems: strs, sources: strs }).strict(),
    dataSubjectRights: z.record(z.string(), z.string()),
    retention: z.object({
      uncontactedPersonalDataDays: z.number().int().min(1).max(31), prospectNoReplyDays: z.number().int().min(1), leadScanArtifactsDays: z.number().int().min(1),
      onObjection: z.string(), sendLogDays: z.number().int().min(1), sendLogNote: z.string(), suppression: z.string(), recontactCooldownDays: z.number().int().min(1),
    }).strict(),
    suppression: z.record(z.string(), z.unknown()),
    recordKeeping: z.object({ perMessageFields: strs, retentionDays: z.number().int().min(1) }).strict(),
    osm: z.record(z.string(), z.unknown()),
  }).strict(),
  jurisdictions: z.array(jurisdictionSchema).min(2),
  openLegalQuestions: z.record(z.string().regex(/^Q\d+$/), z.string()),
  sources: z.record(z.string(), z.object({ url: z.string().url(), status: z.enum(['P', 'PX', 'S', 'R', 'U']), note: z.string().optional() }).strict()),
}).strict().superRefine((r, ctx) => {
  const seen = new Set<string>();
  let fallback = 0, eu = 0;
  for (const j of r.jurisdictions) {
    if (seen.has(j.code)) ctx.addIssue({ code: 'custom', path: ['jurisdictions', j.code], message: `duplicate jurisdiction ${j.code}` });
    seen.add(j.code);
    if ('fallback' in j.match) fallback++;
    if ('euMemberNotListed' in j.match) eu++;
    for (const t of RECIPIENT_TYPES) {
      const rule = j.rules[t];
      for (const s of rule.sources) if (!r.sources[s]) ctx.addIssue({ code: 'custom', path: ['jurisdictions', j.code, t], message: `unknown source ${s}` });
      if (rule.targetAfterLegalReview && rule.decision !== 'allow_with_review') ctx.addIssue({ code: 'custom', path: ['jurisdictions', j.code, t], message: 'targetAfterLegalReview only on allow_with_review rows' });
      if (rule.decision === 'allow_auto') ctx.addIssue({ code: 'custom', path: ['jurisdictions', j.code, t], message: 'no row may be allow_auto before legal review' });
    }
    if (j.rules.consumer.decision !== 'block') ctx.addIssue({ code: 'custom', path: ['jurisdictions', j.code, 'consumer'], message: 'consumers are always blocked' });
  }
  if (fallback !== 1) ctx.addIssue({ code: 'custom', path: ['jurisdictions'], message: 'exactly one fallback jurisdiction (XX) is required' });
  if (eu !== 1) ctx.addIssue({ code: 'custom', path: ['jurisdictions'], message: 'exactly one EU default jurisdiction is required' });
  const codes = r.jurisdictions.flatMap((j) => ('countryCodes' in j.match ? j.match.countryCodes : []));
  if (new Set(codes).size !== codes.length) ctx.addIssue({ code: 'custom', path: ['jurisdictions'], message: 'a country code matches two jurisdictions' });
});
export type ComplianceRules = z.infer<typeof complianceRulesSchema>;

export function parseComplianceRules(data: unknown): ComplianceRules {
  const res = complianceRulesSchema.safeParse(data);
  if (!res.success) {
    throw new Error(`Compliance rules are invalid; refusing to start: ${res.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  return res.data;
}

/** The rules in force (validated at module load). */
export const COMPLIANCE_RULES: ComplianceRules = parseComplianceRules(RULES_DATA);
export const RULES_VERSION: string = COMPLIANCE_RULES.meta.rulesVersion;

/** EU Member States (ISO 3166-1 alpha-2; Greece is GR). */
export const EU_MEMBER_STATES: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
]);

/**
 * The jurisdiction row that applies to a registered-seat country: an explicit row, else the EU default for other
 * Member States, else the fallback (XX). Unknown or missing country => XX (review_only at best).
 */
export function jurisdictionFor(country: string | null | undefined, rules: ComplianceRules = COMPLIANCE_RULES): JurisdictionRule {
  const c = (country ?? '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(c)) {
    const direct = rules.jurisdictions.find((j) => 'countryCodes' in j.match && j.match.countryCodes.includes(c));
    if (direct) return direct;
    if (EU_MEMBER_STATES.has(c)) return rules.jurisdictions.find((j) => 'euMemberNotListed' in j.match)!;
  }
  return rules.jurisdictions.find((j) => 'fallback' in j.match)!;
}

/** Does the Belgian sender overlay apply to messages into this jurisdiction (rules: everywhere until lawyer Q1)? */
export function senderOverlayApplies(jurisdictionCode: string, rules: ComplianceRules = COMPLIANCE_RULES): boolean {
  return !(rules.global.senderOverlay.disappliedFor ?? []).includes(jurisdictionCode);
}

/**
 * Decision of one cell (jurisdiction x recipient type) combined with the Belgian sender overlay:
 * strictest(row decision, overlay decision). When a later rules version disapplies the overlay for a jurisdiction,
 * the row's `ifSenderOverlayDisapplied` value is used instead (if present).
 */
export function cellDecision(j: JurisdictionRule, type: RecipientType, rules: ComplianceRules = COMPLIANCE_RULES): { decision: Decision; rule: RecipientRule; overlay: boolean } {
  const rule = j.rules[type];
  const overlay = senderOverlayApplies(j.code, rules);
  if (!overlay) return { decision: rule.ifSenderOverlayDisapplied ?? rule.decision, rule, overlay };
  return { decision: strictest(rule.decision, rules.global.senderOverlay.decisionFor[type]), rule, overlay };
}

/**
 * Effect of the contact source on a decision (rules `sourceModifiers` + per-row `sourceOverrides`):
 *   own_website: none; osm_tag / registry_field: cap at review_only (block where the row or modifier says so);
 *   inbound_consent: override to allow_with_review (only with a consent record); forbidden: block.
 */
export function applySourceModifier(d: Decision, source: ContactSource, j: JurisdictionRule, opts: { hasConsentRecord?: boolean } = {}, rules: ComplianceRules = COMPLIANCE_RULES): { decision: Decision; note: string } {
  const m = rules.global.sourceModifiers[source];
  const rowOverride = j.sourceOverrides?.[source];
  if (m.effect === 'none') return { decision: d, note: 'source: own website (baseline)' };
  if (m.effect === 'override') {
    if (source === 'inbound_consent' && !opts.hasConsentRecord) return { decision: strictest(d, 'review_only'), note: 'inbound consent claimed but no consent record (who, when, what, how) is stored' };
    return { decision: m.decision, note: `source ${source}: override to ${m.decision}` };
  }
  const cap = rowOverride ?? m.exceptions?.[j.code] ?? m.cap;
  return { decision: strictest(d, cap), note: `source ${source}: capped at ${cap}${rowOverride ? ` (${j.code} row override)` : m.exceptions?.[j.code] ? ` (${j.code} exception)` : ''}` };
}

export const ROLE_ADDRESS_ALLOWLIST: ReadonlySet<string> = new Set(COMPLIANCE_RULES.global.roleAddressAllowlist);
export const ROLE_ADDRESS_EXCLUDED: ReadonlySet<string> = new Set(COMPLIANCE_RULES.global.roleAddressExcluded);
export const CLASSIFIER_CONFIDENCE_THRESHOLD = COMPLIANCE_RULES.global.classifierConfidenceThreshold;
