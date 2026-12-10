/**
 * Admin second factor and elevated admin sessions: the database side, with no Next.js imports so tests, settings
 * and the runner can use it. The request-bound wrappers (requireAdmin2FA, requireStepUp ...) are in ./admin-auth.ts.
 *
 * Model:
 *   - Every staff user enrols a TOTP authenticator (RFC 6238) and receives 10 single-use recovery codes.
 *   - Verifying a code elevates THE CURRENT LOGIN SESSION (sessions.id) for 12 hours. The elevated state lives in
 *     growth_admin_sessions, server-side; signing out deletes it (FK cascade). No extra cookie.
 *   - Dangerous actions additionally need a step-up: a fresh code within the last 5 minutes.
 *   - Verification is rate-limited per user and per IP, locks the factor for 15 minutes after 10 consecutive
 *     failures, rejects replayed TOTP codes, and is audit-logged (growth.2fa.*).
 */
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import { BRAND } from '@/lib/brand';
import { rateLimit } from '@/server/rate-limit';
import { growthAudit } from './audit';
import { notify } from './notify';
import { decryptSecret, encryptSecret, hashRecoveryCode, newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, otpauthUri, verifyTotp } from './totp';

export const ADMIN_ELEVATION_MS = 12 * 3600_000;
export const STEP_UP_WINDOW_MS = 5 * 60_000;
export const MAX_FAILED_ATTEMPTS = 10;
export const LOCKOUT_MS = 15 * 60_000;
export const RECOVERY_CODE_COUNT = 10;

/** Actions that need a step-up (fresh second factor within STEP_UP_WINDOW_MS). */
export const STEP_UP_ACTIONS = [
  'enable_autonomous', 'release_kill_switch', 'raise_limits', 'change_mode', 'bulk_approve', 'delete_data',
  'change_sender_identity', 'change_transport', 'record_legal_review', 'reset_2fa', 'regenerate_recovery_codes',
  'retry_dead_jobs',
] as const;
export type StepUpAction = (typeof STEP_UP_ACTIONS)[number];

export type AdminAuthCode = 'not_staff' | 'not_enrolled' | 'already_enrolled' | 'no_pending_enrollment' | 'invalid_code' | 'locked' | 'rate_limited' | 'not_elevated' | 'step_up_required';
export class AdminAuthError extends Error {
  constructor(public code: AdminAuthCode, message: string, public retryAfterSec?: number) { super(message); this.name = 'AdminAuthError'; }
}

/** An authenticated, elevated staff member acting in the admin area. Produced by admin-auth.ts (or tests). */
export interface AdminActor { userId: string; sessionId: string; ipHash: string | null }

async function assertStaff(db: Db, userId: string): Promise<{ email: string }> {
  const [u] = await db.select({ isStaff: schema.users.isStaff, email: schema.users.email }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u?.isStaff) throw new AdminAuthError('not_staff', 'Only staff can use the growth admin area.');
  return { email: u.email };
}

export interface TotpState { enrolled: boolean; pending: boolean; lockedUntil: Date | null; recoveryCodesLeft: number }
export async function getTotpState(userId: string, db: Db = ownerDb()): Promise<TotpState> {
  const [t] = await db.select().from(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, userId)).limit(1);
  const [{ n }] = (await db.execute(sql`SELECT count(*)::int AS n FROM growth_admin_recovery_codes WHERE user_id = ${userId} AND used_at IS NULL`)) as unknown as Array<{ n: number }>;
  return {
    enrolled: !!t?.confirmedAt, pending: !!t && !t.confirmedAt,
    lockedUntil: t?.lockedUntil && t.lockedUntil > new Date() ? t.lockedUntil : null, recoveryCodesLeft: n,
  };
}

/** Start (or restart) enrolment. Returns the secret ONCE; it is stored only encrypted. */
export async function beginTotpEnrollment(input: { userId: string; ipHash?: string | null }, db: Db = ownerDb()): Promise<{ secretBase32: string; otpauthUri: string }> {
  const { email } = await assertStaff(db, input.userId);
  const [existing] = await db.select({ confirmedAt: schema.growthAdminTotp.confirmedAt }).from(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, input.userId)).limit(1);
  if (existing?.confirmedAt) throw new AdminAuthError('already_enrolled', 'An authenticator is already set up. Reset it first (requires a fresh code).');
  const { secret, base32 } = newTotpSecret();
  await db.insert(schema.growthAdminTotp).values({ userId: input.userId, secretEnc: encryptSecret(secret) })
    .onConflictDoUpdate({ target: schema.growthAdminTotp.userId, set: { secretEnc: encryptSecret(secret), failedAttempts: 0, lockedUntil: null, lastUsedStep: null, updatedAt: sql`now()` } });
  await growthAudit({ action: 'growth.2fa.enroll_begin', userId: input.userId, ipHash: input.ipHash });
  return { secretBase32: base32, otpauthUri: otpauthUri(base32, email, `${BRAND.name} Growth`) };
}

async function limitAttempts(userId: string, ipHash: string | null): Promise<void> {
  const [u, ip] = await Promise.all([rateLimit(`growth2fa:user:${userId}`, 6, 300), rateLimit(`growth2fa:ip:${ipHash ?? 'unknown'}`, 30, 900)]);
  if (!u.ok || !ip.ok) throw new AdminAuthError('rate_limited', 'Too many attempts. Wait a few minutes and try again.', Math.max(u.retryAfterSec, ip.retryAfterSec));
}

async function recordFailure(db: Db, userId: string, ipHash: string | null, purpose: string): Promise<never> {
  const [row] = await db.update(schema.growthAdminTotp).set({
    failedAttempts: sql`${schema.growthAdminTotp.failedAttempts} + 1`,
    lockedUntil: sql`CASE WHEN ${schema.growthAdminTotp.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS} THEN now() + make_interval(secs => ${LOCKOUT_MS / 1000}) ELSE ${schema.growthAdminTotp.lockedUntil} END`,
    updatedAt: sql`now()`,
  }).where(eq(schema.growthAdminTotp.userId, userId)).returning({ failed: schema.growthAdminTotp.failedAttempts });
  await growthAudit({ action: 'growth.2fa.failed', userId, ipHash, meta: { purpose, failedAttempts: row?.failed ?? null } });
  if (row && row.failed >= MAX_FAILED_ATTEMPTS) {
    await growthAudit({ action: 'growth.2fa.locked', userId, ipHash, meta: { minutes: LOCKOUT_MS / 60_000 } });
    await notify({ kind: 'security', severity: 'critical', title: 'Admin second factor locked', body: `A staff account's second factor was locked for ${LOCKOUT_MS / 60_000} minutes after ${MAX_FAILED_ATTEMPTS} wrong codes.`, meta: { userId } });
  }
  throw new AdminAuthError('invalid_code', 'That code is not valid. Check the time on your phone and try again.');
}

async function elevate(db: Db, input: { userId: string; sessionId: string; ipHash: string | null; method: 'totp' | 'recovery_code' }): Promise<Date> {
  const expiresAt = new Date(Date.now() + ADMIN_ELEVATION_MS);
  const [session] = await db.select({ id: schema.sessions.id }).from(schema.sessions)
    .where(and(eq(schema.sessions.id, input.sessionId), eq(schema.sessions.userId, input.userId), gt(schema.sessions.expiresAt, new Date()))).limit(1);
  if (!session) throw new AdminAuthError('not_elevated', 'Your login session has expired. Sign in again.');
  await db.insert(schema.growthAdminSessions).values({ sessionId: input.sessionId, userId: input.userId, elevatedAt: new Date(), expiresAt, stepUpAt: new Date(), method: input.method, ipHash: input.ipHash })
    .onConflictDoUpdate({ target: schema.growthAdminSessions.sessionId, set: { userId: input.userId, elevatedAt: sql`now()`, expiresAt, stepUpAt: sql`now()`, method: input.method, ipHash: input.ipHash } });
  return expiresAt;
}

/** Finish enrolment with the first code. Elevates the session and returns the recovery codes ONCE. */
export async function confirmTotpEnrollment(input: { userId: string; sessionId: string; code: string; ipHash?: string | null; nowMs?: number }, db: Db = ownerDb()): Promise<{ recoveryCodes: string[]; expiresAt: Date }> {
  await assertStaff(db, input.userId);
  const ipHash = input.ipHash ?? null;
  await limitAttempts(input.userId, ipHash);
  const [t] = await db.select().from(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, input.userId)).limit(1);
  if (!t || t.confirmedAt) throw new AdminAuthError('no_pending_enrollment', 'Start the authenticator set-up first.');
  if (t.lockedUntil && t.lockedUntil > new Date()) throw new AdminAuthError('locked', 'Too many wrong codes. Try again later.');
  const step = verifyTotp(decryptSecret(t.secretEnc), input.code, input.nowMs ?? Date.now(), t.lastUsedStep ?? null);
  if (step === null) return recordFailure(db, input.userId, ipHash, 'enroll');
  const codes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  await db.transaction(async (tx) => {
    await tx.update(schema.growthAdminTotp).set({ confirmedAt: sql`now()`, lastUsedStep: step, failedAttempts: 0, lockedUntil: null, updatedAt: sql`now()` }).where(eq(schema.growthAdminTotp.userId, input.userId));
    await tx.delete(schema.growthAdminRecoveryCodes).where(eq(schema.growthAdminRecoveryCodes.userId, input.userId));
    await tx.insert(schema.growthAdminRecoveryCodes).values(codes.map((c) => ({ userId: input.userId, codeHash: hashRecoveryCode(c) })));
  });
  const expiresAt = await elevate(db, { userId: input.userId, sessionId: input.sessionId, ipHash, method: 'totp' });
  await growthAudit({ action: 'growth.2fa.enrolled', userId: input.userId, ipHash });
  await notify({ kind: 'security', severity: 'info', title: 'Authenticator set up', body: 'A staff account set up its growth admin second factor.', meta: { userId: input.userId } });
  return { recoveryCodes: codes, expiresAt };
}

/**
 * Verify a TOTP code (6 digits) or a recovery code, and elevate the session (purpose 'elevate') or refresh its
 * step-up time (purpose 'step_up', which requires the session to be elevated already). Both set step_up_at.
 */
export async function verifySecondFactor(input: { userId: string; sessionId: string; code: string; purpose: 'elevate' | 'step_up'; ipHash?: string | null; nowMs?: number }, db: Db = ownerDb()): Promise<{ method: 'totp' | 'recovery_code'; expiresAt: Date }> {
  await assertStaff(db, input.userId);
  const ipHash = input.ipHash ?? null;
  await limitAttempts(input.userId, ipHash);
  const [t] = await db.select().from(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, input.userId)).limit(1);
  if (!t?.confirmedAt) throw new AdminAuthError('not_enrolled', 'Set up an authenticator app first.');
  if (t.lockedUntil && t.lockedUntil > new Date()) throw new AdminAuthError('locked', 'Too many wrong codes. Try again later.', Math.ceil((t.lockedUntil.getTime() - Date.now()) / 1000));
  if (input.purpose === 'step_up') {
    const el = await getElevation(input.sessionId, input.userId, db);
    if (!el.elevated) throw new AdminAuthError('not_elevated', 'Verify your second factor first.');
  }

  let method: 'totp' | 'recovery_code';
  const code = String(input.code ?? '').trim();
  if (/^\d{6}$/.test(code.replace(/\s+/g, ''))) {
    const step = verifyTotp(decryptSecret(t.secretEnc), code, input.nowMs ?? Date.now(), t.lastUsedStep ?? null);
    if (step === null) return recordFailure(db, input.userId, ipHash, input.purpose);
    // Compare-and-set on last_used_step: two concurrent requests with the same code cannot both succeed.
    const won = await db.update(schema.growthAdminTotp).set({ lastUsedStep: step, failedAttempts: 0, updatedAt: sql`now()` })
      .where(and(eq(schema.growthAdminTotp.userId, input.userId), sql`coalesce(${schema.growthAdminTotp.lastUsedStep}, -1) < ${step}`)).returning({ u: schema.growthAdminTotp.userId });
    if (!won.length) return recordFailure(db, input.userId, ipHash, input.purpose);
    method = 'totp';
  } else if (normalizeRecoveryCode(code).length === 10) {
    const used = await db.update(schema.growthAdminRecoveryCodes).set({ usedAt: sql`now()` })
      .where(and(eq(schema.growthAdminRecoveryCodes.userId, input.userId), eq(schema.growthAdminRecoveryCodes.codeHash, hashRecoveryCode(code)), isNull(schema.growthAdminRecoveryCodes.usedAt)))
      .returning({ id: schema.growthAdminRecoveryCodes.id });
    if (!used.length) return recordFailure(db, input.userId, ipHash, input.purpose);
    await db.update(schema.growthAdminTotp).set({ failedAttempts: 0, updatedAt: sql`now()` }).where(eq(schema.growthAdminTotp.userId, input.userId));
    method = 'recovery_code';
    await notify({ kind: 'security', severity: 'warning', title: 'Recovery code used', body: 'A staff account used a single-use recovery code for the growth admin area. If this was not expected, reset that account\'s second factor.', meta: { userId: input.userId } });
  } else {
    return recordFailure(db, input.userId, ipHash, input.purpose);
  }
  const expiresAt = await elevate(db, { userId: input.userId, sessionId: input.sessionId, ipHash, method });
  await growthAudit({ action: input.purpose === 'step_up' ? 'growth.2fa.step_up' : 'growth.2fa.elevated', userId: input.userId, ipHash, meta: { method } });
  return { method, expiresAt };
}

export interface Elevation { elevated: boolean; expiresAt: Date | null; stepUpAt: Date | null; method: 'totp' | 'recovery_code' | null }
export async function getElevation(sessionId: string, userId: string, db: Db = ownerDb()): Promise<Elevation> {
  const [row] = await db.select().from(schema.growthAdminSessions)
    .where(and(eq(schema.growthAdminSessions.sessionId, sessionId), eq(schema.growthAdminSessions.userId, userId), gt(schema.growthAdminSessions.expiresAt, new Date()))).limit(1);
  return row ? { elevated: true, expiresAt: row.expiresAt, stepUpAt: row.stepUpAt, method: row.method } : { elevated: false, expiresAt: null, stepUpAt: null, method: null };
}

/** Throws unless the actor's session is elevated now (and the user is still staff). */
export async function assertElevated(actor: AdminActor, db: Db = ownerDb()): Promise<Elevation> {
  await assertStaff(db, actor.userId);
  const el = await getElevation(actor.sessionId, actor.userId, db);
  if (!el.elevated) throw new AdminAuthError('not_elevated', 'Verify your second factor to continue.');
  return el;
}
/** Throws unless the actor re-verified within the step-up window. Used by every dangerous mutation. */
export async function assertRecentStepUp(actor: AdminActor, action: StepUpAction, db: Db = ownerDb(), windowMs = STEP_UP_WINDOW_MS): Promise<void> {
  const el = await assertElevated(actor, db);
  if (!el.stepUpAt || Date.now() - el.stepUpAt.getTime() > windowMs) {
    throw new AdminAuthError('step_up_required', `Enter a fresh code from your authenticator to ${action.replace(/_/g, ' ')}.`);
  }
}

export async function endElevation(sessionId: string, db: Db = ownerDb()): Promise<void> {
  await db.delete(schema.growthAdminSessions).where(eq(schema.growthAdminSessions.sessionId, sessionId));
}

/** New recovery codes (old ones stop working). Requires a step-up. */
export async function regenerateRecoveryCodes(actor: AdminActor, db: Db = ownerDb()): Promise<string[]> {
  await assertRecentStepUp(actor, 'regenerate_recovery_codes', db);
  const codes = newRecoveryCodes(RECOVERY_CODE_COUNT);
  await db.transaction(async (tx) => {
    await tx.delete(schema.growthAdminRecoveryCodes).where(eq(schema.growthAdminRecoveryCodes.userId, actor.userId));
    await tx.insert(schema.growthAdminRecoveryCodes).values(codes.map((c) => ({ userId: actor.userId, codeHash: hashRecoveryCode(c) })));
  });
  await growthAudit({ action: 'growth.2fa.recovery_regenerated', userId: actor.userId, ipHash: actor.ipHash });
  return codes;
}

/** Remove a staff user's second factor (theirs or another's) and end their elevated sessions. Requires a step-up. */
export async function resetTotp(actor: AdminActor, targetUserId: string, db: Db = ownerDb()): Promise<void> {
  await assertRecentStepUp(actor, 'reset_2fa', db);
  await db.transaction(async (tx) => {
    await tx.delete(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, targetUserId));
    await tx.delete(schema.growthAdminRecoveryCodes).where(eq(schema.growthAdminRecoveryCodes.userId, targetUserId));
    await tx.delete(schema.growthAdminSessions).where(eq(schema.growthAdminSessions.userId, targetUserId));
  });
  await growthAudit({ action: 'growth.2fa.reset', userId: actor.userId, ipHash: actor.ipHash, targetType: 'user', targetId: targetUserId });
  await notify({ kind: 'security', severity: 'warning', title: 'Second factor reset', body: 'A staff account\'s growth admin second factor was reset. It must be set up again before the admin area can be used.', meta: { targetUserId } });
}

/** Housekeeping: remove expired elevations. */
export async function pruneAdminSessions(db: Db = ownerDb()): Promise<number> {
  const rows = (await db.execute(sql`DELETE FROM growth_admin_sessions WHERE expires_at < now() RETURNING session_id`)) as unknown as unknown[];
  return rows.length;
}
