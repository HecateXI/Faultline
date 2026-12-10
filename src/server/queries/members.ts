import 'server-only';
/**
 * Members and invitations (write side for the App area's own table, migrations/0040_invitations.sql).
 * No other service covers these, so they live here next to the read models. Everything runs through withOrg
 * (RLS) and re-checks the acting user's role inside the transaction as defence in depth.
 *
 *   createInvitation   owner   (respects the plan's seats: members + pending invitations)
 *   revokeInvitation   owner
 *   resolveInvitation  anyone with the link (SECURITY DEFINER lookup by token hash; reveals only org name + role)
 *   acceptInvitation   the signed-in invitee
 *   changeMemberRole   owner   (never leaves an organization without an owner)
 *   removeMember       owner, or the member themselves (leave); never the last owner
 *
 * Nothing is emailed: the owner copies the link. Only the SHA-256 of the token is stored.
 */
import { and, eq, isNull, sql } from 'drizzle-orm';
import { appDb, schema, type Tx } from '@/db/client';
import type { MemberRole } from '@/db/schema';
import { withOrg } from '@/db/tenant';
import { PLANS, type PlanId } from '@/lib/plans';
import { audit } from '@/server/audit';
import { randomToken, sha256 } from '@/server/crypto';
import { hasMemberRole, memberRoleIn } from '@/server/scans/service';
import { isoReq, isUuid, rows } from './common';
import { invitations } from './tables';

type Fail = { ok: false; code: string; message: string };
const INVITE_DAYS = 7;
const NOT_OWNER: Fail = { ok: false, code: 'forbidden', message: 'Only an owner can manage members.' };

async function seatsInUse(tx: Tx, orgId: string) {
  const r = rows<{ members: number; pending: number; plan: PlanId }>(await tx.execute(sql`
    SELECT (SELECT count(*)::int FROM memberships WHERE org_id = ${orgId}) AS members,
           (SELECT count(*)::int FROM invitations WHERE org_id = ${orgId} AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now()) AS pending,
           (SELECT plan FROM organizations WHERE id = ${orgId}) AS plan`))[0];
  return { members: Number(r?.members ?? 0), pending: Number(r?.pending ?? 0), plan: PLANS[(r?.plan ?? 'free') as PlanId] };
}

export async function createInvitation(input: { orgId: string; userId: string; role: MemberRole; note?: string | null }): Promise<{ ok: true; token: string; expiresAt: Date } | Fail> {
  if (!['admin', 'member', 'viewer'].includes(input.role)) return { ok: false, code: 'invalid', message: 'Choose admin, member or viewer.' };
  const note = (input.note ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || null;
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<{ ok: true; token: string; expiresAt: Date; id: string } | Fail> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'owner'))) return NOT_OWNER;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgseats:' + input.orgId}))`);
    const s = await seatsInUse(tx, input.orgId);
    if (s.members + s.pending >= s.plan.seats) {
      return { ok: false, code: 'limit_reached', message: `Your ${s.plan.name} plan includes ${s.plan.seats} ${s.plan.seats === 1 ? 'seat' : 'seats'}, and ${s.members} ${s.members === 1 ? 'is' : 'are'} in use${s.pending ? ` with ${s.pending} pending ${s.pending === 1 ? 'invitation' : 'invitations'}` : ''}. Revoke an invitation or change plan to invite more people.` };
    }
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + INVITE_DAYS * 864e5);
    const id = crypto.randomUUID();
    await tx.insert(invitations).values({ id, orgId: input.orgId, role: input.role, tokenHash: sha256(token), note, createdBy: input.userId, expiresAt });
    return { ok: true, token, expiresAt, id };
  });
  if (!res.ok) return res;
  await audit({ orgId: input.orgId, userId: input.userId, action: 'member.invite', targetType: 'invitation', targetId: res.id, meta: { role: input.role } });
  return { ok: true, token: res.token, expiresAt: res.expiresAt };
}

export async function revokeInvitation(input: { orgId: string; userId: string; invitationId: string }): Promise<{ ok: true } | Fail> {
  if (!isUuid(input.invitationId)) return { ok: false, code: 'not_found', message: 'That invitation does not exist.' };
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<{ ok: true } | Fail> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'owner'))) return NOT_OWNER;
    const r = await tx.update(invitations).set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, input.invitationId), eq(invitations.orgId, input.orgId), isNull(invitations.acceptedAt), isNull(invitations.revokedAt)))
      .returning({ id: invitations.id });
    return r.length ? { ok: true } : { ok: false, code: 'not_found', message: 'That invitation does not exist or was already used.' };
  });
  if (res.ok) await audit({ orgId: input.orgId, userId: input.userId, action: 'member.invite_revoke', targetType: 'invitation', targetId: input.invitationId });
  return res;
}

export interface ResolvedInvitation { id: string; orgId: string; orgName: string; role: MemberRole; expiresAt: string }

/** Look up a pending invitation by its link token. Returns null for unknown, expired, used or revoked links. */
export async function resolveInvitation(token: string): Promise<ResolvedInvitation | null> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) return null;
  const r = rows<Record<string, unknown>>(await appDb().execute(sql`select id, org_id, org_name, role, expires_at from resolve_invitation(${sha256(token)})`))[0];
  if (!r) return null;
  return { id: String(r.id), orgId: String(r.org_id), orgName: String(r.org_name), role: r.role as MemberRole, expiresAt: isoReq(r.expires_at) };
}

export async function acceptInvitation(input: { token: string; userId: string }): Promise<{ ok: true; orgId: string; already?: boolean } | Fail> {
  const inv = await resolveInvitation(input.token);
  if (!inv) return { ok: false, code: 'not_found', message: 'This invitation link is not valid any more. Ask the person who invited you for a new link.' };
  const res = await withOrg(inv.orgId, input.userId, async (tx): Promise<{ ok: true; orgId: string; already?: boolean } | Fail> => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgseats:' + inv.orgId}))`);
    const [row] = await tx.select().from(invitations).where(and(eq(invitations.id, inv.id), eq(invitations.orgId, inv.orgId))).for('update').limit(1);
    if (!row || row.acceptedAt || row.revokedAt || row.expiresAt.getTime() <= Date.now()) {
      return { ok: false, code: 'not_found', message: 'This invitation link is not valid any more. Ask the person who invited you for a new link.' };
    }
    if (await memberRoleIn(tx, inv.orgId, input.userId)) {
      return { ok: true, orgId: inv.orgId, already: true };
    }
    // The pending invitation itself holds a seat, so accepting it never needs more than the plan allows.
    const s = await seatsInUse(tx, inv.orgId);
    if (s.members >= s.plan.seats) {
      return { ok: false, code: 'limit_reached', message: 'This organization has no free seats left. Ask the owner to free a seat or change plan.' };
    }
    await tx.insert(schema.memberships).values({ orgId: inv.orgId, userId: input.userId, role: row.role });
    await tx.update(invitations).set({ acceptedAt: new Date(), acceptedBy: input.userId }).where(eq(invitations.id, row.id));
    return { ok: true, orgId: inv.orgId };
  });
  if (res.ok && !res.already) await audit({ orgId: inv.orgId, userId: input.userId, action: 'member.join', targetType: 'invitation', targetId: inv.id, meta: { role: inv.role } });
  return res;
}

async function ownerCount(tx: Tx, orgId: string) {
  const r = rows<{ n: number }>(await tx.execute(sql`SELECT count(*)::int AS n FROM memberships WHERE org_id = ${orgId} AND role = 'owner'`))[0];
  return Number(r?.n ?? 0);
}

export async function changeMemberRole(input: { orgId: string; userId: string; memberId: string; role: MemberRole }): Promise<{ ok: true } | Fail> {
  if (!isUuid(input.memberId) || !['owner', 'admin', 'member', 'viewer'].includes(input.role)) return { ok: false, code: 'invalid', message: 'Choose a valid role.' };
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<{ ok: true; previous?: MemberRole } | Fail> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'owner'))) return NOT_OWNER;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgowners:' + input.orgId}))`);
    const current = await memberRoleIn(tx, input.orgId, input.memberId);
    if (!current) return { ok: false, code: 'not_found', message: 'That person is not a member.' };
    if (current === input.role) return { ok: true };
    if (current === 'owner' && (await ownerCount(tx, input.orgId)) <= 1) {
      return { ok: false, code: 'last_owner', message: 'An organization needs at least one owner. Make someone else an owner first.' };
    }
    await tx.update(schema.memberships).set({ role: input.role }).where(and(eq(schema.memberships.orgId, input.orgId), eq(schema.memberships.userId, input.memberId)));
    return { ok: true, previous: current };
  });
  if (res.ok && 'previous' in res && res.previous) await audit({ orgId: input.orgId, userId: input.userId, action: 'member.role', targetType: 'user', targetId: input.memberId, meta: { from: res.previous, to: input.role } });
  return res.ok ? { ok: true } : res;
}

export async function removeMember(input: { orgId: string; userId: string; memberId: string }): Promise<{ ok: true; self: boolean } | Fail> {
  if (!isUuid(input.memberId)) return { ok: false, code: 'not_found', message: 'That person is not a member.' };
  const self = input.memberId === input.userId;
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<{ ok: true } | Fail> => {
    if (!self && !(await hasMemberRole(tx, input.orgId, input.userId, 'owner'))) return NOT_OWNER;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgowners:' + input.orgId}))`);
    const current = await memberRoleIn(tx, input.orgId, input.memberId);
    if (!current) return { ok: false, code: 'not_found', message: 'That person is not a member.' };
    if (current === 'owner' && (await ownerCount(tx, input.orgId)) <= 1) {
      return { ok: false, code: 'last_owner', message: self ? 'You are the only owner. Make someone else an owner, or delete the organization instead.' : 'An organization needs at least one owner.' };
    }
    await tx.delete(schema.memberships).where(and(eq(schema.memberships.orgId, input.orgId), eq(schema.memberships.userId, input.memberId)));
    return { ok: true };
  });
  if (!res.ok) return res;
  // Sessions of the removed person that had this organization active fall back to another membership.
  await audit({ orgId: input.orgId, userId: input.userId, action: self ? 'member.leave' : 'member.remove', targetType: 'user', targetId: input.memberId });
  return { ok: true, self };
}
