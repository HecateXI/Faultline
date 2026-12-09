import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { hash, verify } from '@node-rs/argon2';
import { and, eq, gt, sql } from 'drizzle-orm';
import { ownerDb, schema } from '@/db/client';
import { withUser } from '@/db/tenant';
import type { MemberRole, PlanTier } from '@/db/schema';
import { hashIp, randomToken, sha256 } from './crypto';
import { rateLimit } from './rate-limit';
import { audit } from './audit';

const COOKIE = 'fl_session';
const SESSION_DAYS = 30;
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 }; // OWASP minimum for argon2id

export interface OrgContext { id: string; name: string; slug: string; plan: PlanTier; kind: 'business' | 'agency'; role: MemberRole }
export interface SessionContext {
  sessionId: string;
  user: { id: string; email: string; name: string; isStaff: boolean };
  orgs: OrgContext[];
  /** Active organization, or null when the user has none yet. */
  org: OrgContext | null;
}

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null;
}

async function loadOrgs(userId: string): Promise<OrgContext[]> {
  const rows = (await withUser(userId, (tx) => tx.execute(sql`select * from user_memberships(${userId})`))) as unknown as Array<{ org_id: string; role: MemberRole; org_name: string; org_slug: string; plan: PlanTier; kind: 'business' | 'agency' }>;
  return rows.map((r) => ({ id: r.org_id, name: r.org_name, slug: r.org_slug, plan: r.plan, kind: r.kind, role: r.role }));
}

/** Current session, or null. Cached per request. */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = ownerDb(); // auth lookups are not tenant data
  const [row] = await db.select({ s: schema.sessions, u: schema.users }).from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), gt(schema.sessions.expiresAt, new Date()))).limit(1);
  if (!row) return null;
  const orgs = await loadOrgs(row.u.id);
  const org = orgs.find((o) => o.id === row.s.activeOrgId) ?? orgs[0] ?? null;
  return { sessionId: row.s.id, user: { id: row.u.id, email: row.u.email, name: row.u.name, isStaff: row.u.isStaff }, orgs, org };
});

export async function requireSession(): Promise<SessionContext> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

const ROLE_RANK: Record<MemberRole, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };
export const hasRole = (role: MemberRole, min: MemberRole) => ROLE_RANK[role] >= ROLE_RANK[min];

/** Session with an active organization and at least `min` role. Use at the top of every app page/action. */
export async function requireOrg(min: MemberRole = 'viewer'): Promise<SessionContext & { org: OrgContext }> {
  const s = await requireSession();
  if (!s.org) redirect('/onboarding');
  if (!hasRole(s.org.role, min)) throw new AuthError('forbidden', 'You do not have permission to do that.');
  return s as SessionContext & { org: OrgContext };
}

export async function requireStaff(): Promise<SessionContext> {
  const s = await requireSession();
  if (!s.user.isStaff) redirect('/app');
  return s;
}

export class AuthError extends Error {
  constructor(public code: 'invalid_credentials' | 'email_taken' | 'rate_limited' | 'forbidden' | 'weak_password', message: string) { super(message); }
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'Password is too long.';
  return null;
}

async function startSession(userId: string): Promise<void> {
  const token = randomToken(32);
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await ownerDb().insert(schema.sessions).values({ tokenHash: sha256(token), userId, expiresAt, ipHash: hashIp(await clientIp()), userAgent: h.get('user-agent')?.slice(0, 300) ?? null });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', expires: expiresAt });
}

export async function signUp(input: { email: string; name: string; password: string }): Promise<{ userId: string }> {
  const ip = hashIp(await clientIp());
  if (!(await rateLimit(`signup:${ip ?? 'unknown'}`, 10, 3600)).ok) throw new AuthError('rate_limited', 'Too many attempts. Try again later.');
  const weak = validatePassword(input.password);
  if (weak) throw new AuthError('weak_password', weak);
  const email = input.email.trim().toLowerCase();
  const db = ownerDb();
  const [existing] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (existing) throw new AuthError('email_taken', 'An account with this email already exists.');
  const [u] = await db.insert(schema.users).values({ email, name: input.name.trim(), passwordHash: await hash(input.password, ARGON) }).returning({ id: schema.users.id });
  await startSession(u.id);
  await audit({ userId: u.id, action: 'user.signup', ipHash: ip });
  return { userId: u.id };
}

// Verified against when the account does not exist, so response time does not reveal which emails are registered.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hash('faultline-dummy-password', ARGON));

export async function signIn(input: { email: string; password: string }): Promise<void> {
  const ip = hashIp(await clientIp());
  const email = input.email.trim().toLowerCase();
  const [a, b] = await Promise.all([rateLimit(`login:ip:${ip ?? 'unknown'}`, 20, 900), rateLimit(`login:email:${sha256(email)}`, 8, 900)]);
  if (!a.ok || !b.ok) throw new AuthError('rate_limited', 'Too many sign-in attempts. Try again in a few minutes.');
  const [u] = await ownerDb().select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  let ok = false;
  try { ok = await verify(u?.passwordHash ?? (await getDummyHash()), input.password); } catch { ok = false; }
  if (!u || !ok) {
    await audit({ action: 'user.login_failed', meta: { emailHash: sha256(email).slice(0, 16) }, ipHash: ip });
    throw new AuthError('invalid_credentials', 'Email or password is incorrect.');
  }
  await startSession(u.id);
  await audit({ userId: u.id, action: 'user.login', ipHash: ip });
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await ownerDb().delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(token)));
  jar.delete(COOKIE);
}

export async function setActiveOrg(orgId: string): Promise<void> {
  const s = await requireSession();
  if (!s.orgs.some((o) => o.id === orgId)) throw new AuthError('forbidden', 'Not a member of that organization.');
  await ownerDb().update(schema.sessions).set({ activeOrgId: orgId }).where(eq(schema.sessions.id, s.sessionId));
}

/** Create an organization owned by the user (onboarding). */
export async function createOrganization(userId: string, input: { name: string; kind: 'business' | 'agency' }): Promise<string> {
  const base = input.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'org';
  const slug = `${base}-${randomToken(3).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
  const orgId = await withUser(userId, async (tx) => {
    const id = crypto.randomUUID();
    // Insert without RETURNING: the row only becomes visible to this user once the membership exists.
    await tx.insert(schema.organizations).values({ id, name: input.name.trim(), slug, kind: input.kind });
    await tx.insert(schema.memberships).values({ orgId: id, userId, role: 'owner' });
    return id;
  });
  await audit({ orgId, userId, action: 'org.create' });
  return orgId;
}

/** Guard for state-changing route handlers (server actions already enforce same-origin). */
export async function assertSameOrigin(req: Request): Promise<void> {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin || !host || new URL(origin).host !== host) throw new AuthError('forbidden', 'Cross-origin request rejected.');
}
