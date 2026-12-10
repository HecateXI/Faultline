import 'server-only';
/** Read models for /app/settings: organization, branding, members, pending invitations and usage. */
import { sql } from 'drizzle-orm';
import type { MemberRole, OrgBranding } from '@/db/schema';
import { PLANS, type PlanId } from '@/lib/plans';
import { countScansThisMonth } from '@/server/scans/service';
import { inOrg, int, iso, isoReq, rows, type Ctx } from './common';

export interface OrgSettings {
  org: { id: string; name: string; slug: string; kind: 'business' | 'agency'; plan: PlanId; branding: OrgBranding; isDemo: boolean; createdAt: string };
  members: Array<{ userId: string; name: string; email: string; role: MemberRole; joinedAt: string }>;
  invitations: Array<{ id: string; role: MemberRole; note: string | null; createdAt: string; expiresAt: string; createdByName: string | null }>;
  usage: { scansThisMonth: number; activeSites: number; archivedSites: number; seatsUsed: number; pendingInvites: number; prospectScansThisMonth: number };
}

export async function getOrgSettings(ctx: Ctx): Promise<OrgSettings | null> {
  const org = ctx.orgId;
  return inOrg(ctx, async (tx) => {
    const o = rows<Record<string, unknown>>(await tx.execute(sql`SELECT id, name, slug, kind, plan, branding, is_demo, created_at FROM organizations WHERE id = ${org} LIMIT 1`))[0];
    if (!o) return null;
    const members = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT m.user_id, u.name, u.email, m.role, m.created_at FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.org_id = ${org}
      ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'member' THEN 2 ELSE 3 END, m.created_at`));
    const invites = rows<Record<string, unknown>>(await tx.execute(sql`
      SELECT i.id, i.role, i.note, i.created_at, i.expires_at, u.name AS created_by_name FROM invitations i LEFT JOIN users u ON u.id = i.created_by
      WHERE i.org_id = ${org} AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()
      ORDER BY i.created_at DESC`));
    const sites = rows<{ active: number; archived: number }>(await tx.execute(sql`
      SELECT count(*) FILTER (WHERE archived_at IS NULL)::int AS active, count(*) FILTER (WHERE archived_at IS NOT NULL)::int AS archived FROM sites WHERE org_id = ${org}`))[0];
    const prospect = rows<{ n: number }>(await tx.execute(sql`
      SELECT count(*)::int AS n FROM usage_events WHERE org_id = ${org} AND kind = 'prospect_scan' AND created_at >= date_trunc('month', now())`))[0];
    return {
      org: {
        id: String(o.id), name: String(o.name), slug: String(o.slug), kind: o.kind as 'business' | 'agency', plan: o.plan as PlanId,
        branding: (o.branding as OrgBranding) ?? {}, isDemo: o.is_demo === true, createdAt: isoReq(o.created_at),
      },
      members: members.map((m) => ({ userId: String(m.user_id), name: String(m.name), email: String(m.email), role: m.role as MemberRole, joinedAt: isoReq(m.created_at) })),
      invitations: invites.map((i) => ({ id: String(i.id), role: i.role as MemberRole, note: (i.note as string | null) ?? null, createdAt: isoReq(i.created_at), expiresAt: iso(i.expires_at) ?? '', createdByName: (i.created_by_name as string | null) ?? null })),
      usage: {
        scansThisMonth: await countScansThisMonth(tx, org), activeSites: int(sites?.active), archivedSites: int(sites?.archived),
        seatsUsed: members.length, pendingInvites: invites.length, prospectScansThisMonth: int(prospect?.n),
      },
    };
  });
}

export const planOf = (plan: PlanId) => PLANS[plan];
