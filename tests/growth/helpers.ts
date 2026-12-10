/** Shared helpers for tests/growth. Uses the TEST database (faultline_test) through ownerDb. */
import { sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { randomToken, sha256 } from '@/server/crypto';
import type { AdminActor } from '@/server/growth/admin-session';
import { DEFAULT_CONFIG, type GrowthConfig } from '@/server/growth/settings';
import { recipientHash, domainHash, registrableDomain } from '@/server/growth/suppression';
import type { Decision, GrowthMode, MessageKind, MessageStatus } from '@/server/growth/types';

process.env.GROWTH_SUPPRESSION_KEY = 'test-only-growth-suppression-key-0123456789abcdef';
delete process.env.GROWTH_SUPPRESSION_KEY_VERSION;
delete process.env.GROWTH_SUPPRESSION_PREVIOUS_KEY;
process.env.SESSION_SECRET ||= 'test-session-secret-0123456789abcdef';
process.env.IP_HASH_SALT ||= 'test-salt';
// Rule 1 of the growth brief: real sending is never enabled here, not even in tests.
delete process.env.GROWTH_ALLOW_REAL_SEND;

export const db = () => ownerDb();
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const quietLog = () => {};

const GROWTH_TABLES = [
  'growth_payments', 'growth_customers', 'growth_attributions', 'growth_admin_sessions', 'growth_admin_recovery_codes', 'growth_admin_totp',
  'growth_legal_reviews', 'growth_expenses', 'growth_ai_usage', 'growth_notifications', 'growth_runner_heartbeats', 'growth_daily_counters',
  'growth_jobs', 'growth_send_log', 'growth_suppressions', 'growth_reply_drafts', 'growth_inbox_messages', 'growth_message_events',
  'growth_messages', 'growth_report_links', 'growth_campaigns', 'growth_qualifications', 'growth_finding_verifications', 'growth_lead_scans',
  'lead_scan_facts', 'growth_eligibility_evaluations', 'growth_contacts', 'growth_business_sources', 'growth_businesses',
];

export async function resetGrowth(): Promise<void> {
  const url = process.env.TEST_DATABASE_OWNER_URL ?? '';
  if (!/faultline_test/.test(url)) throw new Error('refusing to truncate: TEST_DATABASE_OWNER_URL does not point at faultline_test');
  await db().execute(sql.raw(`TRUNCATE ${GROWTH_TABLES.join(', ')}, users, sessions, scans, audit_logs, rate_limits, scan_optouts RESTART IDENTITY CASCADE`));
  await db().execute(sql`DELETE FROM growth_settings`);
  await db().execute(sql`INSERT INTO growth_settings (id) VALUES (1)`);
}

let seq = 0;
export async function makeUser(opts: { isStaff?: boolean } = {}): Promise<string> {
  seq++;
  const [u] = await db().insert(schema.users).values({ email: `growth${seq}-${randomToken(4).toLowerCase()}@example.test`, name: `Staff ${seq}`, passwordHash: 'x', isStaff: opts.isStaff ?? true }).returning({ id: schema.users.id });
  return u.id;
}
export async function makeSession(userId: string): Promise<string> {
  const [s] = await db().insert(schema.sessions).values({ tokenHash: sha256(randomToken(16)), userId, expiresAt: new Date(Date.now() + 864e5) }).returning({ id: schema.sessions.id });
  return s.id;
}
/** A staff member with an elevated admin session; stepUp=true means re-verified just now. */
export async function adminActor(opts: { stepUp?: boolean; stepUpAgoMs?: number } = {}): Promise<AdminActor> {
  const userId = await makeUser({ isStaff: true });
  const sessionId = await makeSession(userId);
  const stepUpAt = opts.stepUp ? new Date(Date.now() - (opts.stepUpAgoMs ?? 0)) : null;
  await db().insert(schema.growthAdminSessions).values({ sessionId, userId, elevatedAt: new Date(), expiresAt: new Date(Date.now() + 12 * 3600_000), stepUpAt, method: 'totp' });
  return { userId, sessionId, ipHash: null };
}

/** Write settings directly (test set-up only; real changes go through updateGrowthConfig with an admin actor). */
export async function setConfig(patch: (c: GrowthConfig) => GrowthConfig): Promise<void> {
  const [row] = await db().select({ config: schema.growthSettings.config }).from(schema.growthSettings).limit(1);
  const current = { ...DEFAULT_CONFIG, ...(row?.config ?? {}) } as GrowthConfig;
  await db().update(schema.growthSettings).set({ config: patch(structuredClone(current)) as unknown as Record<string, unknown> });
}
export async function setSettingsRow(fields: { mode?: GrowthMode; killSwitch?: boolean; autonomousAuthorizedBy?: string | null; autonomousAuthorizedAt?: Date | null }): Promise<void> {
  await db().update(schema.growthSettings).set(fields);
}
export const COMPLETE_SENDER: GrowthConfig['sender'] = {
  legalName: 'Example Testing SRL', tradingName: 'Nullora', postalAddress: 'Rue de la Loi 1, 1000 Brussels, Belgium',
  enterpriseNumber: '0123.456.789', vatNumber: 'BE0123456789', fromName: 'Jan Tester', fromEmail: 'jan@hello.example.test',
  replyTo: 'jan@hello.example.test', privacyNoticeUrl: 'https://example.test/privacy', websiteUrl: 'https://example.test', phone: '',
};

export async function makeBusiness(opts: { host?: string; country?: string; status?: 'new' | 'qualified' | 'in_outreach' | 'do_not_contact' } = {}): Promise<{ id: string; hostname: string }> {
  seq++;
  // Each test business gets its OWN registrable domain (suppression and touch limits are domain-wide).
  const hostname = opts.host ?? `www.gt${seq}${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, 'x')}.be`;
  const [b] = await db().insert(schema.growthBusinesses).values({
    name: `Business ${seq}`, website: `https://${hostname}/`, hostname, registrableDomain: registrableDomain(hostname), country: opts.country ?? 'BE',
    discoveryChannel: 'manual', status: opts.status ?? 'qualified', entityType: 'legal_person',
  }).returning({ id: schema.growthBusinesses.id });
  return { id: b.id, hostname };
}
export async function makeContact(businessId: string, email: string): Promise<string> {
  const [c] = await db().insert(schema.growthContacts).values({
    businessId, email, emailDomain: email.slice(email.indexOf('@') + 1), emailType: 'role', source: 'own_website',
    sourceUrl: `https://${email.slice(email.indexOf('@') + 1)}/contact`, sourceMethod: 'test', capturedAt: new Date(), refusalChecked: true,
  }).returning({ id: schema.growthContacts.id });
  return c.id;
}
export async function makeMessage(opts: {
  businessId: string; contactId: string | null; toEmail: string; kind?: MessageKind; status?: MessageStatus;
  approval?: 'human' | 'autonomous' | null; approvedBy?: string | null; parentMessageId?: string | null; sentAt?: Date | null; recipientTimezone?: string;
}): Promise<string> {
  const approval = opts.approval === undefined ? 'human' : opts.approval;
  const status = opts.status ?? 'approved';
  const [m] = await db().insert(schema.growthMessages).values({
    businessId: opts.businessId, contactId: opts.contactId, kind: opts.kind ?? 'initial', status, subject: 'Observation on your site', bodyText: 'Body',
    toEmail: opts.toEmail, toDomain: registrableDomain(opts.toEmail.slice(opts.toEmail.indexOf('@') + 1)), idempotencyKey: `msg:${randomToken(8)}`,
    approvalMethod: approval, approvedBy: approval === 'human' ? opts.approvedBy ?? null : null, approvedAt: approval ? new Date() : null,
    parentMessageId: opts.parentMessageId ?? null, sentAt: opts.sentAt ?? (status === 'sent' ? new Date() : null), recipientTimezone: opts.recipientTimezone ?? 'Europe/Brussels',
  }).returning({ id: schema.growthMessages.id });
  return m.id;
}
export async function makeEvaluation(opts: { messageId: string; contactId: string; businessId: string; decision: Decision; evaluatedAt?: Date; jurisdiction?: string; rulesVersion?: string }): Promise<string> {
  const [e] = await db().insert(schema.growthEligibilityEvaluations).values({
    contactId: opts.contactId, businessId: opts.businessId, purpose: 'send', messageId: opts.messageId, jurisdiction: opts.jurisdiction ?? 'BE',
    recipientType: 'legal_person_generic', contactSource: 'own_website', decision: opts.decision, ruleId: 'BE.legal_person_generic',
    rulesVersion: opts.rulesVersion ?? '2026-12-10.draft.1', basis: 'test', evaluatedAt: opts.evaluatedAt ?? new Date(),
  }).returning({ id: schema.growthEligibilityEvaluations.id });
  return e.id;
}
/** A send-log row (what the mail area writes after a real or sandbox send). */
export async function logSend(opts: { toEmail: string; sentAt: Date; kind?: MessageKind; transport?: string; approval?: 'human' | 'autonomous'; messageId?: string | null }): Promise<void> {
  const r = recipientHash(opts.toEmail);
  await db().insert(schema.growthSendLog).values({
    messageId: opts.messageId ?? null, sentAt: opts.sentAt, recipientHash: r.hash, keyVersion: r.keyVersion,
    domainHash: domainHash(opts.toEmail.slice(opts.toEmail.indexOf('@') + 1))!, kind: opts.kind ?? 'initial', transport: opts.transport ?? 'sandbox',
    approvalMethod: opts.approval ?? 'human',
  });
}

/** A Monday 10:00 in Brussels (inside the default send window). */
export const MONDAY_10_BRUSSELS = new Date('2026-12-14T09:00:00Z');
/** A Saturday 11:00 in Brussels (outside). */
export const SATURDAY_11_BRUSSELS = new Date('2026-12-12T10:00:00Z');
