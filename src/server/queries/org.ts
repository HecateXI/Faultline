import 'server-only';
/** Read models for /app/settings: organization, branding, members, pending invitations and usage. */
import { sql } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import type { MemberRole, OrgBranding } from '@/db/schema';
import { PLANS, type PlanId } from '@/lib/plans';
import { audit } from '@/server/audit';
import { normalizeHex } from '@/server/report/brand';
import { countScansThisMonth, hasMemberRole } from '@/server/scans/service';
import { deleteObject, getObject, putObject } from '@/server/storage';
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

/* ------------------------------------------------------------------ writes (organization settings)
 * No service covers organization settings yet, so the writes live here next to the read model. They run through
 * withOrg (RLS: org_member policy) and re-check the acting user's role inside the transaction (defence in depth).
 *   updateOrgName       admin+
 *   updateBranding      admin+, plans with white-label reports only
 *   setOrgLogo          admin+, plans with white-label reports only (PNG/JPEG, magic bytes, <= 512 KB)
 */
type OrgFail = { ok: false; code: 'forbidden' | 'not_found' | 'invalid' | 'not_in_plan'; message: string; field?: string };
const tidyText = (v: string | null | undefined, max: number): string | null => {
  const s = (v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
};

export async function updateOrgName(input: { orgId: string; userId: string; name: string }): Promise<{ ok: true } | OrgFail> {
  const name = tidyText(input.name, 80);
  if (!name || name.length < 2) return { ok: false, code: 'invalid', message: 'Enter a name of at least 2 characters.', field: 'name' };
  const res = await inOrg({ orgId: input.orgId, userId: input.userId }, async (tx): Promise<{ ok: true; previous: string } | OrgFail> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return { ok: false, code: 'forbidden', message: 'Only admins and owners can rename the organization.' };
    const r = rows<{ name: string }>(await tx.execute(sql`SELECT name FROM organizations WHERE id = ${input.orgId} FOR UPDATE`))[0];
    if (!r) return { ok: false, code: 'not_found', message: 'That organization does not exist.' };
    await tx.execute(sql`UPDATE organizations SET name = ${name} WHERE id = ${input.orgId}`);
    return { ok: true, previous: r.name };
  });
  if (!res.ok) return res;
  if (res.previous !== name) await audit({ orgId: input.orgId, userId: input.userId, action: 'org.rename' });
  return { ok: true };
}

async function brandingTx(tx: Tx, orgId: string, userId: string): Promise<{ ok: true; branding: OrgBranding } | OrgFail> {
  if (!(await hasMemberRole(tx, orgId, userId, 'admin'))) return { ok: false, code: 'forbidden', message: 'Only admins and owners can change report branding.' };
  const r = rows<{ plan: PlanId; branding: OrgBranding | null }>(await tx.execute(sql`SELECT plan, branding FROM organizations WHERE id = ${orgId} FOR UPDATE`))[0];
  if (!r) return { ok: false, code: 'not_found', message: 'That organization does not exist.' };
  if (!PLANS[r.plan].whiteLabelReports) return { ok: false, code: 'not_in_plan', message: `White-label reports are included in the ${PLANS.studio.name} and ${PLANS.agency.name} plans.` };
  return { ok: true, branding: r.branding ?? {} };
}

/** Display name, accent colour and footer text for white-label reports. Empty values remove the setting. */
export async function updateBranding(input: { orgId: string; userId: string; displayName?: string | null; accentColor?: string | null; reportFooter?: string | null }): Promise<{ ok: true } | OrgFail> {
  const displayName = tidyText(input.displayName, 80);
  const reportFooter = tidyText(input.reportFooter, 200);
  let accentColor: string | null = null;
  if (input.accentColor && input.accentColor.trim()) {
    accentColor = normalizeHex(input.accentColor);
    if (!accentColor) return { ok: false, code: 'invalid', message: 'Use a colour like #1a7f5a.', field: 'accentColor' };
  }
  const res = await inOrg({ orgId: input.orgId, userId: input.userId }, async (tx): Promise<{ ok: true } | OrgFail> => {
    const cur = await brandingTx(tx, input.orgId, input.userId);
    if (!cur.ok) return cur;
    const next: OrgBranding = { ...cur.branding };
    for (const [k, v] of Object.entries({ displayName, reportFooter, accentColor }) as Array<[keyof OrgBranding, string | null]>) {
      if (v) next[k] = v; else delete next[k];
    }
    await tx.execute(sql`UPDATE organizations SET branding = ${JSON.stringify(next)}::jsonb WHERE id = ${input.orgId}`);
    return { ok: true };
  });
  if (res.ok) await audit({ orgId: input.orgId, userId: input.userId, action: 'org.branding', meta: { displayName: !!displayName, accentColor, footer: !!reportFooter } });
  return res;
}

export const LOGO_MAX_BYTES = 512 * 1024;

/** PNG or JPEG by magic bytes (never by file name or the browser's content type), with the image size for PNG/JPEG. */
export function sniffLogo(buf: Uint8Array): { type: 'image/png' | 'image/jpeg'; ext: 'png' | 'jpg'; width: number | null; height: number | null } | null {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const ihdr = String.fromCharCode(buf[12], buf[13], buf[14], buf[15]) === 'IHDR';
    return { type: 'image/png', ext: 'png', width: ihdr ? dv.getUint32(16) : null, height: ihdr ? dv.getUint32(20) : null };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    // Walk the segments to the first SOFn marker for the dimensions.
    let i = 2, width: number | null = null, height: number | null = null;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = (buf[i + 2] << 8) | buf[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { height = (buf[i + 5] << 8) | buf[i + 6]; width = (buf[i + 7] << 8) | buf[i + 8]; break; }
      if (len < 2) break;
      i += 2 + len;
    }
    return { type: 'image/jpeg', ext: 'jpg', width, height };
  }
  return null;
}

/** Store (or, with data = null, remove) the organization's report logo. The storage key is generated here only. */
export async function setOrgLogo(input: { orgId: string; userId: string; data: Uint8Array | null }): Promise<{ ok: true } | OrgFail> {
  let key: string | null = null;
  if (input.data) {
    if (input.data.byteLength > LOGO_MAX_BYTES) return { ok: false, code: 'invalid', message: 'The logo must be 512 KB or smaller.', field: 'logo' };
    const kind = sniffLogo(input.data);
    if (!kind) return { ok: false, code: 'invalid', message: 'Upload a PNG or JPEG image.', field: 'logo' };
    if ((kind.width !== null && (kind.width < 16 || kind.width > 4096)) || (kind.height !== null && (kind.height < 16 || kind.height > 4096))) {
      return { ok: false, code: 'invalid', message: 'Use an image between 16 and 4096 pixels wide and high.', field: 'logo' };
    }
    // Check role and plan before writing anything to storage.
    const pre = await inOrg({ orgId: input.orgId, userId: input.userId }, (tx) => brandingTx(tx, input.orgId, input.userId));
    if (!pre.ok) return pre;
    key = `branding/${input.orgId.toLowerCase()}/logo-${crypto.randomUUID()}.${kind.ext}`;
    await putObject(key, input.data);
  }
  const res = await inOrg({ orgId: input.orgId, userId: input.userId }, async (tx): Promise<({ ok: true; old: string | null }) | OrgFail> => {
    const cur = await brandingTx(tx, input.orgId, input.userId);
    if (!cur.ok) return cur;
    const next: OrgBranding = { ...cur.branding };
    if (key) next.logoKey = key; else delete next.logoKey;
    await tx.execute(sql`UPDATE organizations SET branding = ${JSON.stringify(next)}::jsonb WHERE id = ${input.orgId}`);
    return { ok: true, old: cur.branding.logoKey ?? null };
  });
  if (!res.ok) { if (key) await deleteObject(key); return res; }
  if (res.old && res.old !== key) await deleteObject(res.old);
  await audit({ orgId: input.orgId, userId: input.userId, action: key ? 'org.logo_set' : 'org.logo_remove' });
  return { ok: true };
}

/** The stored logo of the organization (for the authenticated logo route), or null. */
export async function getOrgLogo(ctx: Ctx): Promise<{ data: Buffer; type: 'image/png' | 'image/jpeg' } | null> {
  const key = await inOrg(ctx, async (tx) => {
    const r = rows<{ branding: OrgBranding | null }>(await tx.execute(sql`SELECT branding FROM organizations WHERE id = ${ctx.orgId} LIMIT 1`))[0];
    return r?.branding?.logoKey ?? null;
  });
  if (!key || !/^branding\/[0-9a-f-]{36}\/logo-[0-9a-f-]{36}\.(png|jpg)$/.test(key) || !key.startsWith(`branding/${ctx.orgId.toLowerCase()}/`)) return null;
  const data = await getObject(key);
  if (!data) return null;
  const kind = sniffLogo(data);
  return kind ? { data, type: kind.type } : null;
}
