import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { appDb, schema } from '@/db/client';
import type { Scan } from '@/db/schema';
import { persistScanResult } from '@/server/scans/persist';
import { addOptOut } from '@/server/scans/service';
import { AdminAuthError } from '@/server/growth/admin-session';
import { growthAudit, scrubAuditMeta } from '@/server/growth/audit';
import {
  AUTONOMOUS_CONFIRMATION_TEXT, DEFAULT_CONFIG, authorizeAutonomous, businessDaysBetween, canPerform, consumeQuota, effectiveEmailCap,
  engageKillSwitch, getAutonomousReadiness, growthConfigSchema, isWithinSendWindow, loadGrowthSettings, localDay, nextSendWindowStart,
  releaseKillSwitch, releaseReservation, riskyChanges, setGrowthMode, settleAiUsage, transportVerified, updateGrowthConfig, SettingsError,
} from '@/server/growth/settings';
import { addSuppression, emailHashes, isSuppressed, normalizeEmail, registrableDomain, stripPlusTag } from '@/server/growth/suppression';
import { GROWTH_ACTIONS, SYSTEM_ACTOR, strictest, type GateContext, type GrowthAction } from '@/server/growth/types';
import { fakeAnalysis, fakeSnapshot } from '../server/fake-engine';
import {
  COMPLETE_SENDER, MONDAY_10_BRUSSELS, SATURDAY_11_BRUSSELS, adminActor, db, logSend, makeBusiness, makeContact, makeEvaluation, makeMessage,
  makeUser, resetGrowth, setConfig, setSettingsRow,
} from './helpers';

const STAFF = (userId: string): GateContext['actor'] => ({ initiatedBy: 'staff', userId });
const savedEnv = { key: process.env.ANTHROPIC_API_KEY, budget: process.env.AI_MONTHLY_BUDGET_EUR, sup: process.env.GROWTH_SUPPRESSION_KEY };
beforeEach(async () => { await resetGrowth(); });
afterEach(() => {
  process.env.ANTHROPIC_API_KEY = savedEnv.key ?? '';
  process.env.AI_MONTHLY_BUDGET_EUR = savedEnv.budget ?? '';
  process.env.GROWTH_SUPPRESSION_KEY = savedEnv.sup;
  delete process.env.GROWTH_SUPPRESSION_KEY_VERSION;
  delete process.env.GROWTH_SUPPRESSION_PREVIOUS_KEY;
  expect(process.env.GROWTH_ALLOW_REAL_SEND).toBeUndefined(); // never set, not even by a test
});

/** A message that passes every send check in the sandbox on Monday 10:00 Brussels. */
async function sendable(opts: { email?: string; kind?: 'initial' | 'followup'; approval?: 'human' | 'autonomous'; parentMessageId?: string; now?: Date } = {}) {
  await setConfig((c) => ({ ...c, sender: COMPLETE_SENDER }));
  const staff = await makeUser();
  const biz = await makeBusiness();
  const email = opts.email ?? `info@${biz.hostname}`;
  const contactId = await makeContact(biz.id, email);
  const messageId = await makeMessage({ businessId: biz.id, contactId, toEmail: email, kind: opts.kind, approval: opts.approval ?? 'human', approvedBy: staff, parentMessageId: opts.parentMessageId });
  const evaluationId = await makeEvaluation({ messageId, contactId, businessId: biz.id, decision: 'allow_with_review', evaluatedAt: opts.now ?? MONDAY_10_BRUSSELS });
  return { staff, biz, email, contactId, messageId, evaluationId };
}
const sendCtx = (messageId: string, now = MONDAY_10_BRUSSELS, transport = { kind: 'sandbox', isReal: false }): GateContext => ({ actor: SYSTEM_ACTOR, messageId, transport, now });

describe('defaults', () => {
  it('are supervised, kill switch off, conservative limits', async () => {
    const s = await loadGrowthSettings(db());
    expect(s).toMatchObject({ mode: 'supervised', killSwitch: false, configError: null, autonomousAuthorizedAt: null });
    expect(s.config.limits).toMatchObject({ discoveryPerDay: 200, scansPerDay: 40, emailsPerDay: 0, emailsPerHour: 10, maxTouchesPerDomain: 2 });
    expect(s.config.followUps).toMatchObject({ max: 1, minBusinessDays: 5, requireReverifiedFinding: true });
    expect(s.config.targeting).toMatchObject({ minScore: 60, minSeverity: 'high', countries: ['BE'] });
    expect(s.config.budgets.aiMonthlyEur).toBe(20);
    expect(s.config.transport.kind).toBe('sandbox');
    expect(s.config.approvals).toMatchObject({ autonomousMayApproveInitial: false, autonomousMayApproveFollowups: false });
    expect(effectiveEmailCap(s.config)).toBe(100); // sandbox outbox only
  });

  it('recreates a missing settings row, and falls back to safe defaults for an invalid stored config', async () => {
    await db().execute(sql`DELETE FROM growth_settings`);
    expect((await loadGrowthSettings(db())).mode).toBe('supervised');
    await db().update(schema.growthSettings).set({ config: { limits: { emailsPerDay: 500 } } });
    const s = await loadGrowthSettings(db());
    expect(s.configError).toMatch(/emailsPerDay/);
    expect(s.config.limits.emailsPerDay).toBe(0);
  });

  it('enforces hard ceilings and floors in the schema', () => {
    const bad = (patch: Record<string, unknown>) => !growthConfigSchema.safeParse(patch).success;
    expect(bad({ limits: { emailsPerDay: 51 } })).toBe(true);
    expect(bad({ limits: { emailsPerHour: 11 } })).toBe(true);
    expect(bad({ limits: { maxTouchesPerDomain: 3 } })).toBe(true);
    expect(bad({ followUps: { max: 2 } })).toBe(true);
    expect(bad({ followUps: { minBusinessDays: 4 } })).toBe(true);
    expect(bad({ autonomous: { maxComplaintRate: 0.001 } })).toBe(true);
    expect(bad({ autonomous: { minFindingAccuracy: 0.8 } })).toBe(true);
    expect(bad({ retention: { prospectNoReplyDays: 120 } })).toBe(true);
    expect(bad({ budgets: { aiTaskShares: { qualify: 0.9, draft_message: 0.9 } } })).toBe(true);
    expect(bad({ sendWindow: { startHour: 17, endHour: 9 } })).toBe(true);
    expect(bad({ timezone: 'Mars/Olympus' })).toBe(true);
    expect(bad({ limits: { emailsPerDay: 50 } })).toBe(false);
  });
});

describe('updateGrowthConfig (admin, audited, step-up for anything risky)', () => {
  it('needs an elevated admin session', async () => {
    const userId = await makeUser();
    await expect(updateGrowthConfig({ limits: { scansPerDay: 10 } }, { userId, sessionId: crypto.randomUUID(), ipHash: null })).rejects.toMatchObject({ code: 'not_elevated' });
  });

  it('allows making things stricter without a step-up, and audits the change', async () => {
    const a = await adminActor();
    const s = await updateGrowthConfig({ limits: { scansPerDay: 10 }, targeting: { minScore: 75 } }, a);
    expect(s.config.limits.scansPerDay).toBe(10);
    expect(s.version).toBe(2);
    const [row] = await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'growth.settings.update'));
    expect(row.orgId).toBeNull();
    expect(row.meta).toMatchObject({ changed: ['limits.scansPerDay', 'targeting.minScore'], risky: [] });
  });

  it('requires a fresh step-up to loosen anything, and refuses real emails before a verified transport', async () => {
    const a = await adminActor();
    await expect(updateGrowthConfig({ limits: { scansPerDay: 60 } }, a)).rejects.toMatchObject({ code: 'step_up_required' });
    const stale = await adminActor({ stepUp: true, stepUpAgoMs: 6 * 60_000 });
    await expect(updateGrowthConfig({ limits: { scansPerDay: 60 } }, stale)).rejects.toMatchObject({ code: 'step_up_required' });
    const fresh = await adminActor({ stepUp: true });
    expect((await updateGrowthConfig({ limits: { scansPerDay: 60 } }, fresh)).config.limits.scansPerDay).toBe(60);
    await expect(updateGrowthConfig({ limits: { emailsPerDay: 5 } }, fresh)).rejects.toThrow(/until a real mail transport is verified/);
    await expect(updateGrowthConfig({ limits: { emailsPerDay: 500 } }, fresh)).rejects.toBeInstanceOf(SettingsError);
    await expect(updateGrowthConfig({ transport: { verifiedAt: new Date().toISOString() } } as never, fresh)).rejects.toThrow(/recordTransportVerification/);
    await expect(updateGrowthConfig({ sender: { legalName: 'X SRL' } }, a)).rejects.toMatchObject({ code: 'step_up_required' });
  });

  it('refuses to overwrite a newer version', async () => {
    const a = await adminActor();
    await updateGrowthConfig({ limits: { scansPerDay: 30 } }, a);
    await expect(updateGrowthConfig({ limits: { scansPerDay: 20 } }, a, { expectedVersion: 1 })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('classifies risky changes by direction', () => {
    const c = DEFAULT_CONFIG;
    const w = (f: (x: typeof c) => void) => { const n = structuredClone(c); f(n); return riskyChanges(c, n); };
    expect(w((n) => { n.limits.discoveryPerDay = 100; })).toEqual([]);
    expect(w((n) => { n.limits.discoveryPerDay = 300; })).toEqual(['limits.discoveryPerDay']);
    expect(w((n) => { n.followUps.minBusinessDays = 7; })).toEqual([]);
    expect(w((n) => { n.targeting.minSeverity = 'critical'; })).toEqual([]);
    expect(w((n) => { n.targeting.minSeverity = 'low'; })).toEqual(['targeting.minSeverity']);
    expect(w((n) => { n.targeting.countries = ['BE', 'FR']; })).toEqual(['targeting.countries']);
    expect(w((n) => { n.targeting.industries = ['dentist']; })).toEqual([]);
    expect(w((n) => { n.approvals.autonomousMayApproveInitial = true; })).toEqual(['approvals.autonomousMayApproveInitial']);
    expect(w((n) => { n.concurrency = { send_message: 3 }; })).toEqual(['concurrency.send_message']);
    expect(w((n) => { n.concurrency = { send_message: 0 }; })).toEqual([]);
    expect(w((n) => { n.notifications.kinds.dailyDigest = false; })).toEqual([]);
    expect(w((n) => { n.timezone = 'Europe/Paris'; })).toEqual(['timezone']);
  });
});

describe('kill switch blocks everything', () => {
  it('refuses every action except applying a suppression, until released with a step-up', async () => {
    const { messageId, biz } = await sendable();
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    process.env.AI_MONTHLY_BUDGET_EUR = '25';
    const ctxFor = (a: GrowthAction): GateContext => ({
      actor: SYSTEM_ACTOR, now: MONDAY_10_BRUSSELS, quantity: 1, businessId: biz.id, messageId, transport: { kind: 'sandbox', isReal: false },
      ai: { purpose: 'qualify', model: 'claude-haiku-5-5', estimatedCostEur: 0.001 },
      ...(a === 'request_scan' || a === 'draft_message' ? {} : {}),
    });
    for (const a of GROWTH_ACTIONS) expect((await canPerform(a, ctxFor(a))).ok, a).toBe(true);

    await engageKillSwitch('complaint received', 'system', db());
    for (const a of GROWTH_ACTIONS) {
      const r = await canPerform(a, ctxFor(a), { consume: true });
      if (a === 'apply_suppression') expect(r.ok).toBe(true);
      else expect(r, a).toMatchObject({ ok: false, reason: 'kill_switch' });
    }
    expect((await db().select().from(schema.growthNotifications)).map((n) => n.kind)).toContain('kill_switch');
    expect((await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'growth.kill_switch.engage')))).toHaveLength(1);

    await expect(releaseKillSwitch(await adminActor())).rejects.toBeInstanceOf(AdminAuthError);
    await releaseKillSwitch(await adminActor({ stepUp: true }));
    expect((await canPerform('send_message', ctxFor('send_message'))).ok).toBe(true);
  });

  it('any elevated admin can engage it without a step-up', async () => {
    await engageKillSwitch('pausing for review', await adminActor(), db());
    expect((await loadGrowthSettings(db())).killSwitch).toBe(true);
  });
});

describe('mode', () => {
  it('manual mode stops system automation but lets staff act by hand', async () => {
    await setSettingsRow({ mode: 'manual' });
    const userId = await makeUser();
    expect(await canPerform('discover', { actor: SYSTEM_ACTOR, quantity: 5 })).toMatchObject({ ok: false, reason: 'mode_manual' });
    expect((await canPerform('discover', { actor: STAFF(userId), quantity: 5 })).ok).toBe(true);
    expect((await canPerform('poll_inbox', { actor: SYSTEM_ACTOR })).ok).toBe(true); // reading replies (objections) continues
  });

  it('manual -> supervised needs a step-up; leaving autonomous is always possible', async () => {
    await setSettingsRow({ mode: 'manual' });
    await expect(setGrowthMode('supervised', await adminActor())).rejects.toMatchObject({ code: 'step_up_required' });
    await setGrowthMode('supervised', await adminActor({ stepUp: true }));
    expect((await loadGrowthSettings(db())).mode).toBe('supervised');
    await setGrowthMode('manual', await adminActor());
    expect((await loadGrowthSettings(db())).mode).toBe('manual');
  });
});

describe('quotas', () => {
  it('never exceed the cap under concurrency', async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => consumeQuota('scan', 7, 1, { db: db() })));
    expect(results.filter((r) => r.ok)).toHaveLength(7);
    const [{ count }] = (await db().execute(sql`SELECT count FROM growth_daily_counters WHERE key = 'scan'`)) as unknown as Array<{ count: number }>;
    expect(count).toBe(7);
  });

  it('discovery reserves records against the daily limit and says when to retry', async () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect((await canPerform('discover', { actor: SYSTEM_ACTOR, quantity: 150, now }, { consume: true })).ok).toBe(true);
    const r = await canPerform('discover', { actor: SYSTEM_ACTOR, quantity: 60, now }, { consume: true });
    expect(r).toMatchObject({ ok: false, reason: 'daily_cap' });
    expect(!r.ok && r.retryAt?.toISOString()).toBe('2026-12-10T23:00:00.000Z'); // next midnight in Brussels
    const ok = await canPerform('discover', { actor: SYSTEM_ACTOR, quantity: 50, now }, { consume: true });
    expect(ok.ok).toBe(true);
    await releaseReservation(ok, { now });
    expect((await canPerform('discover', { actor: SYSTEM_ACTOR, quantity: 50, now }, { consume: true })).ok).toBe(true);
  });
});

describe('request_scan and draft_message gates', () => {
  it('refuse suppressed domains and scan opt-outs, and cap lead scans per day', async () => {
    const a = await makeBusiness(), b = await makeBusiness(), c = await makeBusiness();
    await addSuppression({ email: `someone@${a.hostname}`, reason: 'reply_objection', source: 'inbox' });
    await addOptOut(b.hostname, 'owner asked');
    expect(await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: a.id })).toMatchObject({ ok: false, reason: 'suppressed' });
    expect(await canPerform('draft_message', { actor: SYSTEM_ACTOR, businessId: a.id })).toMatchObject({ ok: false, reason: 'suppressed' });
    expect(await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: b.id })).toMatchObject({ ok: false, reason: 'scan_optout' });
    await setConfig((x) => ({ ...x, limits: { ...x.limits, scansPerDay: 2 } }));
    expect((await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: c.id }, { consume: true })).ok).toBe(true);
    expect((await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: c.id }, { consume: true })).ok).toBe(true);
    expect(await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: c.id }, { consume: true })).toMatchObject({ ok: false, reason: 'daily_cap' });
  });

  it('fail closed without the suppression key', async () => {
    const b = await makeBusiness();
    process.env.GROWTH_SUPPRESSION_KEY = '';
    expect(await canPerform('request_scan', { actor: SYSTEM_ACTOR, businessId: b.id })).toMatchObject({ ok: false, reason: 'suppression_key_missing' });
  });
});

describe('ai_call gate and budget ledger', () => {
  const ai = (over: Partial<NonNullable<GateContext['ai']>> = {}): GateContext => ({ actor: SYSTEM_ACTOR, ai: { purpose: 'qualify', model: 'claude-haiku-5-5', estimatedCostEur: 1, ...over } });

  it('is off without an API key, and off while AI_MONTHLY_BUDGET_EUR is unset (CONVENTIONS rule 8)', async () => {
    process.env.ANTHROPIC_API_KEY = '';
    expect(await canPerform('ai_call', ai())).toMatchObject({ ok: false, reason: 'ai_not_configured' });
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    process.env.AI_MONTHLY_BUDGET_EUR = '';
    expect(await canPerform('ai_call', ai())).toMatchObject({ ok: false, reason: 'ai_budget_exceeded' });
  });

  it('reserves atomically: 30 concurrent reservations never exceed the task share', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    process.env.AI_MONTHLY_BUDGET_EUR = '25'; // effective budget = min(20 setting, 25 env) = 20; qualify share 20% = EUR 4
    const results = await Promise.all(Array.from({ length: 30 }, () => canPerform('ai_call', ai(), { consume: true })));
    const ok = results.filter((r) => r.ok);
    expect(ok).toHaveLength(4);
    expect(results.find((r) => !r.ok)).toMatchObject({ reason: 'ai_task_budget_exceeded' });
    const first = ok[0];
    if (!first.ok) throw new Error('unreachable');
    // Settle one reservation at its real (lower) cost: the freed budget can be reserved again.
    expect(await settleAiUsage(first.reservation!.aiUsageId!, { inputTokens: 4000, outputTokens: 600, costEur: 0.002 })).toBe(true);
    expect((await canPerform('ai_call', ai({ estimatedCostEur: 0.99 }), { consume: true })).ok).toBe(true);
    expect(await db().select().from(schema.growthNotifications)).toEqual([]); // ~EUR 4 of 20: below 50%
    // Drafting has its own 60% share (EUR 12): a EUR 7 reservation takes the month past 50% -> one alert, once.
    expect((await canPerform('ai_call', ai({ purpose: 'draft_message', estimatedCostEur: 7 }), { consume: true })).ok).toBe(true);
    expect((await canPerform('ai_call', ai({ purpose: 'draft_message', estimatedCostEur: 0.5 }), { consume: true })).ok).toBe(true);
    expect((await db().select().from(schema.growthNotifications)).map((n) => n.dedupeKey)).toEqual([`ai_budget:${localDay(new Date(), 'Europe/Brussels').slice(0, 7)}:50`]);
    expect(await canPerform('ai_call', ai({ purpose: 'draft_message', estimatedCostEur: 5 }), { consume: true })).toMatchObject({ ok: false, reason: 'ai_task_budget_exceeded' });
  });

  it('caps AI drafts per lead', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
    process.env.AI_MONTHLY_BUDGET_EUR = '25';
    const b = await makeBusiness();
    const draft = () => canPerform('ai_call', ai({ purpose: 'draft_message', estimatedCostEur: 0.03, businessId: b.id }), { consume: true });
    for (let i = 0; i < 3; i++) expect((await draft()).ok).toBe(true);
    expect(await draft()).toMatchObject({ ok: false, reason: 'draft_cap' });
  });
});

describe('send_message gate', () => {
  it('allows a human-approved, freshly evaluated message in the sandbox during business hours, and consumes quota', async () => {
    const { messageId } = await sendable();
    const r = await canPerform('send_message', sendCtx(messageId), { consume: true });
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.reservation?.quota?.map((q) => q.key)).toEqual(['email', 'email_hour']);
  });

  it('refuses each missing condition with a specific reason', async () => {
    const base = await sendable();
    const check = async (messageId: string, reason: string, ctx?: Partial<GateContext>) =>
      expect(await canPerform('send_message', { ...sendCtx(messageId), ...ctx })).toMatchObject({ ok: false, reason });

    // transports
    await check(base.messageId, 'transport_mismatch', { transport: { kind: 'gmail', isReal: true } });
    await setConfig((c) => ({ ...c, transport: { ...c.transport, kind: 'gmail' } }));
    await check(base.messageId, 'real_send_disabled', { transport: { kind: 'gmail', isReal: true } });
    await setConfig((c) => ({ ...c, transport: { ...c.transport, kind: 'sandbox' } }));

    // identity
    await setConfig((c) => ({ ...c, sender: { ...c.sender, enterpriseNumber: '' } }));
    await check(base.messageId, 'sender_identity_incomplete');
    await setConfig((c) => ({ ...c, sender: COMPLETE_SENDER }));

    // approval and message state
    const draft = await makeMessage({ businessId: base.biz.id, contactId: base.contactId, toEmail: base.email, status: 'needs_review', approval: null });
    await check(draft, 'message_state');
    const unapproved = await makeMessage({ businessId: base.biz.id, contactId: base.contactId, toEmail: base.email, approval: 'human', approvedBy: null });
    await check(unapproved, 'not_approved');
    const auto = await makeMessage({ businessId: base.biz.id, contactId: base.contactId, toEmail: base.email, approval: 'autonomous' });
    await check(auto, 'mode_not_autonomous');

    // compliance evaluation: missing, stale, review_only, block
    const m2 = await makeMessage({ businessId: base.biz.id, contactId: base.contactId, toEmail: base.email, approvedBy: base.staff });
    await check(m2, 'compliance_missing');
    await makeEvaluation({ messageId: m2, contactId: base.contactId, businessId: base.biz.id, decision: 'allow_with_review', evaluatedAt: new Date(MONDAY_10_BRUSSELS.getTime() - 11 * 60_000) });
    await check(m2, 'compliance_stale');
    await makeEvaluation({ messageId: m2, contactId: base.contactId, businessId: base.biz.id, decision: 'review_only', evaluatedAt: MONDAY_10_BRUSSELS });
    await check(m2, 'compliance_review_only');
    const m3 = await makeMessage({ businessId: base.biz.id, contactId: base.contactId, toEmail: base.email, approvedBy: base.staff });
    await makeEvaluation({ messageId: m3, contactId: base.contactId, businessId: base.biz.id, decision: 'block', evaluatedAt: MONDAY_10_BRUSSELS });
    await check(m3, 'compliance_blocked');

    // send window (Saturday) and daily/hourly caps
    await makeEvaluation({ messageId: base.messageId, contactId: base.contactId, businessId: base.biz.id, decision: 'allow_with_review', evaluatedAt: SATURDAY_11_BRUSSELS });
    const sat = await canPerform('send_message', sendCtx(base.messageId, SATURDAY_11_BRUSSELS));
    expect(sat).toMatchObject({ ok: false, reason: 'outside_send_window' });
    expect(!sat.ok && sat.retryAt?.toISOString()).toBe('2026-12-14T08:00:00.000Z'); // Monday 09:00 Brussels
    await setConfig((c) => ({ ...c, limits: { ...c.limits, sandboxEmailsPerDay: 1 } }));
    expect((await canPerform('send_message', sendCtx(base.messageId), { consume: true })).ok).toBe(true);
    await check(base.messageId, 'daily_cap');
    await setConfig((c) => ({ ...c, limits: { ...c.limits, sandboxEmailsPerDay: 100, emailsPerHour: 1 } }));
    await check(base.messageId, 'hourly_cap');
  });

  it('honours suppression of the address, of its domain, opt-outs and recorded objections', async () => {
    const a = await sendable();
    await addSuppression({ email: a.email.replace('info@', 'INFO+newsletter@').toUpperCase(), reason: 'unsubscribe_link', source: 'unsubscribe_link' });
    expect(await canPerform('send_message', sendCtx(a.messageId))).toMatchObject({ ok: false, reason: 'suppressed' });

    const b = await sendable();
    await addSuppression({ email: `other.person@${b.biz.hostname}`, reason: 'reply_objection', source: 'inbox' });
    expect(await canPerform('send_message', sendCtx(b.messageId))).toMatchObject({ ok: false, reason: 'suppressed' });

    const c = await sendable();
    await addOptOut(c.biz.hostname, null);
    expect(await canPerform('send_message', sendCtx(c.messageId))).toMatchObject({ ok: false, reason: 'scan_optout' });

    const d = await sendable();
    await db().insert(schema.growthMessageEvents).values({ businessId: d.biz.id, type: 'complained', source: 'provider' });
    expect(await canPerform('send_message', sendCtx(d.messageId))).toMatchObject({ ok: false, reason: 'objection_recorded' });

    const e = await sendable();
    await addSuppression({ email: `x@${e.biz.hostname}`, reason: 'hard_bounce', source: 'provider' }); // address only
    expect((await canPerform('send_message', sendCtx(e.messageId))).ok).toBe(true);
  });

  it('enforces the two-touch limit and the per-domain cooldown from the durable send log', async () => {
    const a = await sendable();
    await logSend({ toEmail: `sales@${a.biz.hostname}`, sentAt: new Date(MONDAY_10_BRUSSELS.getTime() - 40 * 864e5) });
    await logSend({ toEmail: `hello@${a.biz.hostname}`, sentAt: new Date(MONDAY_10_BRUSSELS.getTime() - 35 * 864e5), kind: 'followup' });
    expect(await canPerform('send_message', sendCtx(a.messageId))).toMatchObject({ ok: false, reason: 'touch_limit' });

    const b = await sendable();
    await logSend({ toEmail: `sales@${b.biz.hostname}`, sentAt: new Date(MONDAY_10_BRUSSELS.getTime() - 3 * 864e5) });
    const r = await canPerform('send_message', sendCtx(b.messageId));
    expect(r).toMatchObject({ ok: false, reason: 'domain_cooldown' });
  });

  it('allows one follow-up only after >= 5 business days and before the window closes', async () => {
    const first = await sendable();
    await db().update(schema.growthMessages).set({ status: 'sent', sentAt: new Date('2026-12-07T09:30:00Z') }).where(eq(schema.growthMessages.id, first.messageId)); // Monday 7 Dec
    await logSend({ toEmail: first.email, sentAt: new Date('2026-12-07T09:30:00Z'), messageId: first.messageId });
    const fu = await makeMessage({ businessId: first.biz.id, contactId: first.contactId, toEmail: first.email, kind: 'followup', approvedBy: first.staff, parentMessageId: first.messageId });
    const evalAt = async (now: Date) => makeEvaluation({ messageId: fu, contactId: first.contactId, businessId: first.biz.id, decision: 'allow_with_review', evaluatedAt: now });
    const thursday = new Date('2026-12-10T10:00:00Z');
    await evalAt(thursday);
    expect(await canPerform('send_message', sendCtx(fu, thursday))).toMatchObject({ ok: false, reason: 'followup_policy' }); // 3 business days
    await evalAt(MONDAY_10_BRUSSELS);
    expect((await canPerform('send_message', sendCtx(fu, MONDAY_10_BRUSSELS))).ok).toBe(true); // 5 business days
    const late = new Date('2026-12-22T10:00:00Z');
    await evalAt(late);
    expect(await canPerform('send_message', sendCtx(fu, late))).toMatchObject({ ok: false, reason: 'followup_policy' }); // 11 > 8
    await db().insert(schema.growthInboxMessages).values({ provider: 'sandbox', providerMessageId: 'r1', fromEmail: first.email, receivedAt: new Date('2026-12-08T10:00:00Z'), businessId: first.biz.id });
    expect(await canPerform('send_message', sendCtx(fu, MONDAY_10_BRUSSELS))).toMatchObject({ ok: false, reason: 'followup_policy' }); // they replied
  });
});

describe('autonomous mode', () => {
  it('cannot be authorised here: needs a step-up, the exact typed confirmation, and every prerequisite (real sending stays disabled)', async () => {
    await expect(authorizeAutonomous(await adminActor(), AUTONOMOUS_CONFIRMATION_TEXT)).rejects.toMatchObject({ code: 'step_up_required' });
    const a = await adminActor({ stepUp: true });
    expect(await authorizeAutonomous(a, 'yes')).toMatchObject({ ok: false });
    const r = await authorizeAutonomous(a, AUTONOMOUS_CONFIRMATION_TEXT);
    expect(r.ok).toBe(false);
    expect((await loadGrowthSettings(db())).mode).toBe('supervised');
    expect((await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'growth.autonomous.refused')))).toHaveLength(1);
  });

  it('readiness is computed from real data; with everything else met, the missing server flag still blocks it', async () => {
    await setConfig((c) => ({
      ...c, sender: COMPLETE_SENDER,
      transport: { kind: 'gmail', verifiedAt: new Date().toISOString(), verifiedBy: null, domainAuth: { spf: 'pass', dkim: 'pass', dmarc: 'pass', checkedAt: new Date().toISOString(), detail: '' } },
      autonomous: { ...c.autonomous, minSupervisedSends: 20, minHumanVerifications: 20 },
    }));
    const biz = await makeBusiness();
    for (let i = 0; i < 20; i++) await logSend({ toEmail: `info@d${i}.example.org`, sentAt: new Date(), transport: 'gmail' });
    const [scan] = await db().insert(schema.scans).values({ targetUrl: `https://${biz.hostname}/`, hostname: biz.hostname, origin: 'lead', limits: {} as never }).returning({ id: schema.scans.id });
    const [f] = await db().insert(schema.findings).values({ scanId: scan.id, fingerprint: 'fp', checkKey: 'links.internal_broken', category: 'links', severity: 'high', confidence: 'confirmed', title: 't', explanation: 'e', impact: 'i', recommendation: 'r', difficulty: 'easy' }).returning({ id: schema.findings.id });
    const staff = await makeUser();
    for (let i = 0; i < 20; i++) await db().insert(schema.growthFindingVerifications).values({ businessId: biz.id, findingId: f.id, scanId: scan.id, method: 'human', result: 'reproduced', verifiedBy: staff });
    await db().insert(schema.growthLegalReviews).values({ jurisdiction: 'BE', status: 'approved', rulesVersion: '2026-12-10.draft.1', reviewer: 'Test Counsel', reviewedAt: '2026-12-01' });

    const r = await getAutonomousReadiness(db());
    const failing = r.items.filter((i) => !i.ok).map((i) => i.key);
    expect(failing).toEqual(['real_send_enabled']);
    expect(r.ready).toBe(false);
    expect(r.items.find((i) => i.key === 'supervised_sends')?.value).toBe('20');
    expect(r.items.find((i) => i.key === 'finding_accuracy')?.value).toBe('100.0% of 20');
    expect(transportVerified((await loadGrowthSettings(db())).config)).toBe(true);
  });

  it('an autonomous-approved message is refused while the mode is not authorised', async () => {
    const x = await sendable({ approval: 'autonomous' });
    expect(await canPerform('send_message', sendCtx(x.messageId))).toMatchObject({ ok: false, reason: 'mode_not_autonomous' });
  });
});

describe('suppression hashing', () => {
  it('normalises addresses (case, IDN, +tag) and domains (eTLD+1)', () => {
    expect(normalizeEmail('  Info@Bücher.DE ')).toBe('info@xn--bcher-kva.de');
    expect(normalizeEmail('not-an-address')).toBeNull();
    expect(stripPlusTag('info+promo@example.com')).toBe('info@example.com');
    expect(registrableDomain('www.shop.example.co.uk')).toBe('example.co.uk');
    expect(registrableDomain('https://Sub.Example.be:8443/path')).toBe('example.be');
    expect(emailHashes('INFO+x@Example.com')).toHaveLength(2);
    expect(emailHashes('info@example.com')).toHaveLength(1);
    expect(emailHashes('info@example.com')[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('stores only hashes, and survives a key rotation through the previous key', async () => {
    await addSuppression({ email: 'info@rotate.example', reason: 'manual', source: 'admin' });
    const rows = await db().select().from(schema.growthSuppressions);
    expect(rows.every((r) => /^[0-9a-f]{64}$/.test(r.hash) && r.keyVersion === 1)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('rotate');
    const old = process.env.GROWTH_SUPPRESSION_KEY!;
    process.env.GROWTH_SUPPRESSION_KEY = 'a-brand-new-rotated-key-0123456789abcdefghij';
    process.env.GROWTH_SUPPRESSION_KEY_VERSION = '2';
    expect((await isSuppressed({ email: 'info@rotate.example' })).suppressed).toBe(false); // old entries unreadable without the old key
    process.env.GROWTH_SUPPRESSION_PREVIOUS_KEY = old;
    expect(await isSuppressed({ email: 'info@rotate.example' })).toMatchObject({ suppressed: true });
  });
});

describe('audit and data isolation', () => {
  it('scrubs addresses and secrets from audit meta and refuses non-growth action names', async () => {
    expect(scrubAuditMeta({ note: 'from jan@example.com', token: 'abc', nested: { apiKey: 'x', body: 'hi', count: 3 } })).toEqual({ note: 'from [email]', token: '[redacted]', nested: { apiKey: '[redacted]', body: '[redacted]', count: 3 } });
    await expect(growthAudit({ action: 'user.login' as never, userId: null })).rejects.toThrow();
  });

  it('the tenant role cannot read any growth table', async () => {
    const tables = (await db().execute(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND (tablename LIKE 'growth\\_%' OR tablename = 'lead_scan_facts')`)) as unknown as Array<{ tablename: string }>;
    expect(tables.length).toBe(30);
    for (const t of tables) {
      const err = await appDb().execute(sql.raw(`SELECT 1 FROM ${t.tablename} LIMIT 1`)).then(() => null, (e: Error & { cause?: Error }) => e);
      expect(`${err?.message} ${err?.cause?.message}`, t.tablename).toMatch(/permission denied/);
    }
  });
});

describe('lead_scan_facts (additive change in persistScanResult)', () => {
  it('stores extracted emails and page text for lead scans only', async () => {
    const mk = async (origin: 'lead' | 'free') => (await db().insert(schema.scans).values({ targetUrl: 'https://shop.example.com/', hostname: 'shop.example.com', origin, status: 'running', limits: {} as never, lockedBy: 'w' }).returning())[0] as Scan;
    const target = { url: 'https://shop.example.com/', kind: 'public' as const };
    const spec = { pages: ['/', '/contact'] };
    const snap = fakeSnapshot(target, spec);
    snap.pages[0].facts.emails = [{ raw: 'Info@Shop.example.com', normalized: 'info@shop.example.com', context: 'Contact: Info@Shop.example.com', source: 'text' }];
    snap.pages[0].text = 'Contact us. No unsolicited commercial email please.';
    const lead = await mk('lead');
    await persistScanResult(db(), lead, snap, fakeAnalysis(target, spec, snap), { lockedBy: 'w' });
    const facts = await db().select().from(schema.leadScanFacts).where(eq(schema.leadScanFacts.scanId, lead.id));
    expect(facts.length).toBe(snap.pages.length);
    expect(facts[0].emails[0].normalized).toBe('info@shop.example.com');
    expect(facts[0].text).toContain('No unsolicited');
    const free = await mk('free');
    const freeSnap = fakeSnapshot(target, spec);
    await persistScanResult(db(), free, freeSnap, fakeAnalysis(target, spec, freeSnap), { lockedBy: 'w' });
    expect(await db().select().from(schema.leadScanFacts).where(eq(schema.leadScanFacts.scanId, free.id))).toHaveLength(0);
  });
});

describe('time helpers', () => {
  const w = DEFAULT_CONFIG.sendWindow;
  it('send window and business days are recipient-local', () => {
    expect(isWithinSendWindow(MONDAY_10_BRUSSELS, 'Europe/Brussels', w)).toBe(true);
    expect(isWithinSendWindow(SATURDAY_11_BRUSSELS, 'Europe/Brussels', w)).toBe(false);
    expect(isWithinSendWindow(MONDAY_10_BRUSSELS, 'America/New_York', w)).toBe(false); // 04:00 in New York
    expect(nextSendWindowStart(new Date('2026-12-11T17:30:00Z'), 'Europe/Brussels', w)?.toISOString()).toBe('2026-12-14T08:00:00.000Z');
    expect(businessDaysBetween(new Date('2026-12-07T10:00:00Z'), new Date('2026-12-14T10:00:00Z'), 'Europe/Brussels')).toBe(5);
    expect(businessDaysBetween(new Date('2026-12-11T10:00:00Z'), new Date('2026-12-14T10:00:00Z'), 'Europe/Brussels')).toBe(1);
    expect(strictest('allow_with_review', 'review_only', 'allow_auto')).toBe('review_only');
    expect(strictest('allow_auto', 'block')).toBe('block');
  });
});
