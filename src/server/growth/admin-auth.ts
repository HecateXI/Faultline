/**
 * Growth admin access for pages, Server Actions and route handlers.
 *
 *   requireAdmin2FA()   pages: staff (else redirect /app) + enrolled + elevated session (else redirect to the 2FA
 *                       page). Returns the AdminActor to pass to every growth mutation.
 *   assertAdmin2FA()    Server Actions / route handlers: same check, throws AdminAuthError instead of redirecting.
 *   requireStepUp(a)    dangerous actions: assertAdmin2FA + a fresh code within 5 minutes (checked in the DB).
 *   startEnrollment / finishEnrollment / verifyAdminCode / stepUpAdmin / leaveAdminMode   for the 2FA page.
 *
 * The growth admin area lives under /admin (server-only, staff-only). Every mutation there must start with
 * assertAdmin2FA() or requireStepUp(), and write growthAudit(). The database logic is in ./admin-session.ts.
 */
import 'server-only';
import { redirect } from 'next/navigation';
import { clientIp, getSession, requireStaff, type SessionContext } from '@/server/auth';
import { hashIp } from '@/server/crypto';
import { growthAudit } from './audit';
import {
  AdminAuthError, assertRecentStepUp, beginTotpEnrollment, confirmTotpEnrollment, endElevation, getElevation, getTotpState,
  verifySecondFactor, type AdminActor, type Elevation, type StepUpAction, type TotpState,
} from './admin-session';

export { AdminAuthError, STEP_UP_ACTIONS, type AdminActor, type StepUpAction } from './admin-session';

/** Where the admin UI shows enrolment / verification. */
export const ADMIN_2FA_PATH = '/admin/security';

export interface AdminContext { session: SessionContext; actor: AdminActor; elevation: Elevation }

/** Only same-site /admin paths may be used as a post-verification destination. */
export function safeAdminNext(next: string | null | undefined): string {
  const n = String(next ?? '');
  return /^\/admin(\/[A-Za-z0-9/_\-.?=&%]*)?$/.test(n) && !n.includes('//') ? n : '/admin';
}

async function actorFor(s: SessionContext): Promise<AdminActor> {
  return { userId: s.user.id, sessionId: s.sessionId, ipHash: hashIp(await clientIp()) };
}

/** For pages under /admin. Redirects instead of throwing. */
export async function requireAdmin2FA(opts: { next?: string } = {}): Promise<AdminContext> {
  const session = await requireStaff();
  const actor = await actorFor(session);
  const elevation = await getElevation(session.sessionId, session.user.id);
  if (!elevation.elevated) redirect(`${ADMIN_2FA_PATH}?next=${encodeURIComponent(safeAdminNext(opts.next))}`);
  return { session, actor, elevation };
}

/** For Server Actions and route handlers. Throws AdminAuthError (never redirects). */
export async function assertAdmin2FA(): Promise<AdminContext> {
  const session = await getSession();
  if (!session?.user.isStaff) throw new AdminAuthError('not_staff', 'Only staff can use the growth admin area.');
  const actor = await actorFor(session);
  const elevation = await getElevation(session.sessionId, session.user.id);
  if (!elevation.elevated) throw new AdminAuthError('not_elevated', 'Verify your second factor to continue.');
  return { session, actor, elevation };
}

/** For dangerous actions (see STEP_UP_ACTIONS). */
export async function requireStepUp(action: StepUpAction): Promise<AdminContext> {
  const ctx = await assertAdmin2FA();
  await assertRecentStepUp(ctx.actor, action);
  return ctx;
}

/* ------------------------------------------------------------------ the 2FA page */

async function staffActor(): Promise<AdminActor> {
  const session = await getSession();
  if (!session?.user.isStaff) throw new AdminAuthError('not_staff', 'Only staff can use the growth admin area.');
  return actorFor(session);
}

export async function adminTotpState(): Promise<TotpState & { elevated: boolean; expiresAt: Date | null }> {
  const a = await staffActor();
  const [state, el] = await Promise.all([getTotpState(a.userId), getElevation(a.sessionId, a.userId)]);
  return { ...state, elevated: el.elevated, expiresAt: el.expiresAt };
}
/** Returns the secret and otpauth:// URI ONCE. Show them, never log or store them client-side. */
export async function startEnrollment(): Promise<{ secretBase32: string; otpauthUri: string }> {
  const a = await staffActor();
  return beginTotpEnrollment({ userId: a.userId, ipHash: a.ipHash });
}
/** Returns the 10 recovery codes ONCE. */
export async function finishEnrollment(code: string): Promise<{ recoveryCodes: string[]; expiresAt: Date }> {
  const a = await staffActor();
  return confirmTotpEnrollment({ userId: a.userId, sessionId: a.sessionId, code, ipHash: a.ipHash });
}
export async function verifyAdminCode(code: string): Promise<{ method: 'totp' | 'recovery_code'; expiresAt: Date }> {
  const a = await staffActor();
  return verifySecondFactor({ userId: a.userId, sessionId: a.sessionId, code, purpose: 'elevate', ipHash: a.ipHash });
}
export async function stepUpAdmin(code: string): Promise<{ method: 'totp' | 'recovery_code'; expiresAt: Date }> {
  const a = await staffActor();
  return verifySecondFactor({ userId: a.userId, sessionId: a.sessionId, code, purpose: 'step_up', ipHash: a.ipHash });
}
export async function leaveAdminMode(): Promise<void> {
  const a = await staffActor();
  await endElevation(a.sessionId);
  await growthAudit({ action: 'growth.2fa.leave', userId: a.userId, ipHash: a.ipHash });
}
