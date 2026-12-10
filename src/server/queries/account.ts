import 'server-only';
/**
 * Account self-service for /app/settings (profile name, password) and the command palette data.
 * Auth data (users, sessions) is not tenant data: it is read and written for the signed-in user only,
 * by id, the same way src/server/auth.ts does.
 */
import { hash, verify } from '@node-rs/argon2';
import { and, eq, ne, sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import type { Severity } from '@/engine/types';
import { validatePassword } from '@/server/auth';
import { audit } from '@/server/audit';
import { rateLimit } from '@/server/rate-limit';
import { withUser } from '@/db/tenant';
import { inOrg, isUuid, rows, type Ctx } from './common';

/** Same argon2id parameters as src/server/auth.ts (OWASP minimum). */
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export async function updateProfileName(userId: string, name: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!clean) return { ok: false, message: 'Enter your name.' };
  await ownerDb().update(schema.users).set({ name: clean }).where(eq(schema.users.id, userId));
  await audit({ userId, action: 'user.update_profile' });
  return { ok: true };
}

/** Verifies the current password, stores the new hash and signs out every other session of the user. */
export async function changePassword(input: { userId: string; sessionId: string; current: string; next: string }): Promise<{ ok: true } | { ok: false; field?: 'current' | 'next'; message: string }> {
  const rl = await rateLimit(`pwchange:${input.userId}`, 6, 900);
  if (!rl.ok) return { ok: false, message: 'Too many attempts. Try again in a few minutes.' };
  const weak = validatePassword(input.next);
  if (weak) return { ok: false, field: 'next', message: weak };
  const db = ownerDb();
  const [u] = await db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, input.userId)).limit(1);
  if (!u) return { ok: false, message: 'Account not found.' };
  let ok = false;
  try { ok = await verify(u.hash, input.current); } catch { ok = false; }
  if (!ok) return { ok: false, field: 'current', message: 'That is not your current password.' };
  await db.update(schema.users).set({ passwordHash: await hash(input.next, ARGON) }).where(eq(schema.users.id, input.userId));
  await db.delete(schema.sessions).where(and(eq(schema.sessions.userId, input.userId), ne(schema.sessions.id, input.sessionId)));
  await audit({ userId: input.userId, action: 'user.password_change' });
  return { ok: true };
}

/** Re-check the signed-in user's password before an irreversible step (account deletion). Rate limited. */
export async function confirmPassword(userId: string, password: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const rl = await rateLimit(`pwconfirm:${userId}`, 6, 900);
  if (!rl.ok) return { ok: false, message: 'Too many attempts. Try again in a few minutes.' };
  const [u] = await ownerDb().select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { ok: false, message: 'Account not found.' };
  let ok = false;
  try { ok = await verify(u.hash, password); } catch { ok = false; }
  return ok ? { ok: true } : { ok: false, message: 'That is not your password.' };
}

/** Number of other active sessions (shown next to the password form). */
export async function otherSessionCount(userId: string, sessionId: string): Promise<number> {
  const r = rows<{ n: number }>(await ownerDb().execute(sql`SELECT count(*)::int AS n FROM sessions WHERE user_id = ${userId} AND id <> ${sessionId} AND expires_at > now()`))[0];
  return Number(r?.n ?? 0);
}

/**
 * Make an organization the active one for this session. Unlike setActiveOrg in src/server/auth.ts this reads the
 * memberships fresh (not the per-request cached session), so it works right after the user created or joined an
 * organization in the same request.
 */
export async function activateOrg(input: { sessionId: string; userId: string; orgId: string }): Promise<boolean> {
  if (!isUuid(input.orgId)) return false;
  const r = rows<{ org_id: string }>(await withUser(input.userId, (tx) => tx.execute(sql`select org_id from user_memberships(${input.userId}) where org_id = ${input.orgId}`)));
  if (!r.length) return false;
  await ownerDb().update(schema.sessions).set({ activeOrgId: input.orgId }).where(and(eq(schema.sessions.id, input.sessionId), eq(schema.sessions.userId, input.userId)));
  return true;
}

/* ------------------------------------------------------------------ command palette */

export interface PaletteData {
  sites: Array<{ id: string; name: string; hostname: string; clientName: string | null; running: boolean }>;
  issues: Array<{ id: string; title: string; severity: Severity; siteName: string }>;
  counts: { openIssues: number; running: number };
}

export async function getPaletteData(ctx: Ctx): Promise<PaletteData> {
  return inOrg(ctx, async (tx) => {
    const sites = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT s.id, s.name, s.hostname, s.client_name,
             EXISTS (SELECT 1 FROM scans sc WHERE sc.site_id = s.id AND sc.status IN ('queued','running')) AS running
      FROM sites s WHERE s.org_id = ${ctx.orgId} AND s.archived_at IS NULL ORDER BY lower(s.name) LIMIT 300`));
    const issues = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.title, i.severity, s.name AS site_name FROM issues i JOIN sites s ON s.id = i.site_id
      WHERE i.org_id = ${ctx.orgId} AND i.status = 'open' AND s.archived_at IS NULL
      ORDER BY CASE i.severity WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC, i.last_seen_at DESC LIMIT 300`));
    const counts = rows<{ open: number; running: number }>(await tx.execute(sql`
      SELECT (SELECT count(*)::int FROM issues i JOIN sites s ON s.id = i.site_id WHERE i.org_id = ${ctx.orgId} AND i.status = 'open' AND s.archived_at IS NULL) AS open,
             (SELECT count(*)::int FROM scans WHERE org_id = ${ctx.orgId} AND status IN ('queued','running')) AS running`))[0];
    return {
      counts: { openIssues: Number(counts?.open ?? 0), running: Number(counts?.running ?? 0) },
      sites: sites.map((s) => ({ id: String(s.id), name: String(s.name), hostname: String(s.hostname), clientName: (s.client_name as string | null) ?? null, running: s.running === true })),
      issues: issues.map((i) => ({ id: String(i.id), title: String(i.title), severity: i.severity as Severity, siteName: String(i.site_name) })),
    };
  });
}
