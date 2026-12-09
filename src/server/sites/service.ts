/**
 * Sites service. Plain functions (no Next.js imports). Everything runs through withOrg (RLS enforced).
 *
 * Required roles (callers check with requireOrg; functions re-check the membership as defence in depth):
 *   createSite     admin+
 *   updateSite     admin+
 *   archiveSite    admin+
 *   restoreSite    admin+
 *   verifySite     admin+   (userId optional: when given it is checked and audit logged)
 *
 * Domain verification is required for future authorized tests only. Passive public scans of an unverified
 * site are allowed.
 */
import { and, eq, isNull, sql } from 'drizzle-orm';
import { schema, type Tx } from '@/db/client';
import { withOrg } from '@/db/tenant';
import type { Site } from '@/db/schema';
import { normalizeTargetUrl } from '@/engine/safety/url';
import { BRAND } from '@/lib/brand';
import { PLANS } from '@/lib/plans';
import { audit } from '@/server/audit';
import { randomToken } from '@/server/crypto';
import { rateLimit } from '@/server/rate-limit';
import { hasMemberRole, hostKey, isOptedOut, isUuid, OPT_OUT_MESSAGE } from '@/server/scans/service';
import { defaultVerificationNetwork, type VerificationNetwork } from './verify-network';

const DAY_MS = 864e5;
type Fail<C extends string> = { ok: false; code: C; message: string };
const NOT_FOUND = { ok: false, code: 'not_found', message: 'That site does not exist.' } as const;
const FORBIDDEN = { ok: false, code: 'forbidden', message: 'Only admins can manage sites.' } as const;

const isUniqueViolation = (e: unknown): boolean => {
  let cur = e as { code?: string; cause?: unknown } | undefined;
  for (let i = 0; cur && i < 4; i++) { if (cur.code === '23505') return true; cur = cur.cause as typeof cur; }
  return false;
};
const tidy = (v: string | null | undefined, max: number): string | null => {
  const s = (v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  return s || null;
};

async function activeSiteCount(tx: Tx, orgId: string): Promise<number> {
  const rows = (await tx.execute(sql`SELECT count(*)::int AS n FROM sites WHERE org_id = ${orgId} AND archived_at IS NULL`)) as unknown as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}
async function orgPlan(tx: Tx, orgId: string) {
  const [org] = await tx.select({ plan: schema.organizations.plan }).from(schema.organizations).where(eq(schema.organizations.id, orgId)).limit(1);
  return org ? PLANS[org.plan] : null;
}

/* ------------------------------------------------------------------ create */

export type CreateSiteResult =
  | { ok: true; siteId: string }
  | Fail<'invalid_url' | 'forbidden_target' | 'opted_out' | 'limit_reached' | 'duplicate' | 'forbidden' | 'not_found'>;

/** Role: admin+. Adds a site (unique per organization and host), subject to the plan's site limit. */
export async function createSite(input: { orgId: string; userId: string; url: string; name?: string; clientName?: string }): Promise<CreateSiteResult> {
  const n = normalizeTargetUrl(typeof input.url === 'string' ? input.url.slice(0, 2048) : '');
  if (!n.ok) {
    return n.reason === 'forbidden_host'
      ? { ok: false, code: 'forbidden_target', message: 'That address cannot be scanned. Enter the public address of your website.' }
      : { ok: false, code: 'invalid_url', message: 'That does not look like a website address. Try something like example.com.' };
  }
  if (await isOptedOut(n.hostname)) return { ok: false, code: 'opted_out', message: OPT_OUT_MESSAGE };
  const host = hostKey(n.url);
  let res: CreateSiteResult;
  try {
    res = await withOrg(input.orgId, input.userId, async (tx): Promise<CreateSiteResult> => {
      if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return FORBIDDEN;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgsites:' + input.orgId}))`);
      const plan = await orgPlan(tx, input.orgId);
      if (!plan) return { ok: false, code: 'not_found', message: 'That organization does not exist.' };
      const [dup] = await tx.select({ id: schema.sites.id, archivedAt: schema.sites.archivedAt }).from(schema.sites)
        .where(and(eq(schema.sites.orgId, input.orgId), eq(schema.sites.hostname, host))).limit(1);
      if (dup) {
        return { ok: false, code: 'duplicate', message: dup.archivedAt ? 'This website was added before and is archived. Restore it instead of adding it again.' : 'This website has already been added.' };
      }
      if ((await activeSiteCount(tx, input.orgId)) >= plan.maxSites) {
        return { ok: false, code: 'limit_reached', message: `Your ${plan.name} plan includes ${plan.maxSites} ${plan.maxSites === 1 ? 'site' : 'sites'}. Archive a site or upgrade to add another.` };
      }
      const id = crypto.randomUUID();
      await tx.insert(schema.sites).values({
        id, orgId: input.orgId, name: tidy(input.name, 120) ?? host, url: n.url, hostname: host, clientName: tidy(input.clientName, 120),
        verificationToken: randomToken(16), schedule: 'manual',
      });
      return { ok: true, siteId: id };
    });
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, code: 'duplicate', message: 'This website has already been added.' };
    throw e;
  }
  if (res.ok) await audit({ orgId: input.orgId, userId: input.userId, action: 'site.create', targetType: 'site', targetId: res.siteId, meta: { hostname: host } });
  return res;
}

/* ------------------------------------------------------------------ update */

export type UpdateSiteResult = { ok: true } | Fail<'not_found' | 'forbidden' | 'schedule_not_allowed' | 'invalid'>;

/**
 * Role: admin+. Changes name, client name and/or schedule. Only schedules allowed by the plan are accepted;
 * changing the schedule sets next_scan_at (one period from now, or null for manual).
 */
export async function updateSite(input: { orgId: string; userId: string; siteId: string; name?: string; clientName?: string | null; schedule?: 'manual' | 'weekly' | 'daily' }): Promise<UpdateSiteResult> {
  if (!isUuid(input.siteId)) return NOT_FOUND;
  const changes: Record<string, unknown> = {};
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<UpdateSiteResult> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return FORBIDDEN;
    const [site] = await tx.select().from(schema.sites).where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId))).for('update').limit(1);
    if (!site) return NOT_FOUND;
    const set: Partial<Pick<Site, 'name' | 'clientName' | 'schedule' | 'nextScanAt'>> = {};
    if (input.name !== undefined) {
      const name = tidy(input.name, 120);
      if (!name) return { ok: false, code: 'invalid', message: 'Enter a name for the site.' };
      set.name = name;
    }
    if (input.clientName !== undefined) set.clientName = tidy(input.clientName, 120);
    if (input.schedule !== undefined && input.schedule !== site.schedule) {
      if (!['manual', 'weekly', 'daily'].includes(input.schedule)) return { ok: false, code: 'invalid', message: 'Unknown schedule.' };
      const plan = await orgPlan(tx, input.orgId);
      if (!plan) return NOT_FOUND;
      if (!plan.schedules.includes(input.schedule)) {
        return { ok: false, code: 'schedule_not_allowed', message: `${input.schedule === 'daily' ? 'Daily' : 'Weekly'} scans are not included in your ${plan.name} plan.` };
      }
      if (input.schedule !== 'manual' && site.archivedAt) return { ok: false, code: 'invalid', message: 'This site is archived. Restore it before scheduling scans.' };
      set.schedule = input.schedule;
      set.nextScanAt = input.schedule === 'manual' ? null : new Date(Date.now() + (input.schedule === 'daily' ? 1 : 7) * DAY_MS);
    }
    if (Object.keys(set).length) {
      await tx.update(schema.sites).set(set).where(eq(schema.sites.id, site.id));
      Object.assign(changes, { ...set, ...(set.nextScanAt ? { nextScanAt: set.nextScanAt.toISOString() } : {}) });
    }
    return { ok: true };
  });
  if (res.ok && Object.keys(changes).length) await audit({ orgId: input.orgId, userId: input.userId, action: 'site.update', targetType: 'site', targetId: input.siteId, meta: changes });
  return res;
}

/* ------------------------------------------------------------------ archive / restore */

/** Role: admin+. Archived sites keep their history, are not scanned, and do not count against the site limit. */
export async function archiveSite(input: { orgId: string; userId: string; siteId: string }): Promise<{ ok: true } | Fail<'not_found' | 'forbidden'>> {
  if (!isUuid(input.siteId)) return NOT_FOUND;
  const res = await withOrg(input.orgId, input.userId, async (tx) => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return FORBIDDEN;
    const rows = await tx.update(schema.sites).set({ archivedAt: new Date(), schedule: 'manual', nextScanAt: null })
      .where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId), isNull(schema.sites.archivedAt))).returning({ id: schema.sites.id });
    if (!rows.length) {
      const [exists] = await tx.select({ id: schema.sites.id }).from(schema.sites).where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId))).limit(1);
      return exists ? ({ ok: true, changed: false } as const) : NOT_FOUND;
    }
    // Scans that have not started yet are canceled; a running scan is allowed to finish.
    await tx.update(schema.scans).set({ status: 'canceled', finishedAt: new Date(), error: 'Canceled because the site was archived.' })
      .where(and(eq(schema.scans.siteId, input.siteId), eq(schema.scans.status, 'queued')));
    return { ok: true, changed: true } as const;
  });
  if (!res.ok) return res;
  if (res.changed) await audit({ orgId: input.orgId, userId: input.userId, action: 'site.archive', targetType: 'site', targetId: input.siteId });
  return { ok: true };
}

/** Role: admin+. Restoring counts against the plan's site limit again. */
export async function restoreSite(input: { orgId: string; userId: string; siteId: string }): Promise<{ ok: true } | Fail<'not_found' | 'forbidden' | 'limit_reached'>> {
  if (!isUuid(input.siteId)) return NOT_FOUND;
  const res = await withOrg(input.orgId, input.userId, async (tx) => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return FORBIDDEN;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgsites:' + input.orgId}))`);
    const [site] = await tx.select({ id: schema.sites.id, archivedAt: schema.sites.archivedAt }).from(schema.sites)
      .where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId))).for('update').limit(1);
    if (!site) return NOT_FOUND;
    if (!site.archivedAt) return { ok: true, changed: false } as const;
    const plan = await orgPlan(tx, input.orgId);
    if (!plan) return NOT_FOUND;
    if ((await activeSiteCount(tx, input.orgId)) >= plan.maxSites) {
      return { ok: false, code: 'limit_reached', message: `Your ${plan.name} plan includes ${plan.maxSites} ${plan.maxSites === 1 ? 'site' : 'sites'}. Archive another site or upgrade first.` } as const;
    }
    await tx.update(schema.sites).set({ archivedAt: null }).where(eq(schema.sites.id, site.id));
    return { ok: true, changed: true } as const;
  });
  if (!res.ok) return res;
  if (res.changed) await audit({ orgId: input.orgId, userId: input.userId, action: 'site.restore', targetType: 'site', targetId: input.siteId });
  return { ok: true };
}

/* ------------------------------------------------------------------ domain verification */

export type VerificationMethod = 'meta' | 'file' | 'dns';
export interface VerificationAttempt { method: VerificationMethod; ok: boolean; detail: string }
export type VerifySiteResult =
  | { ok: true; method: VerificationMethod; alreadyVerified?: boolean }
  | (Fail<'not_found' | 'forbidden' | 'rate_limited' | 'not_verified'> & { attempts?: VerificationAttempt[] });

/** "faultline-verification" while the product name is the codename; derived from the single brand constant. */
export const VERIFICATION_META_NAME = `${BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-verification`;
export const VERIFICATION_FILE_PATH = `/.well-known/${VERIFICATION_META_NAME}.txt`;
export const verificationTxtRecord = (token: string) => `${VERIFICATION_META_NAME}=${token}`;

/** Extract the content of <meta name="faultline-verification"> tags from HTML, as text. The HTML is never rendered. */
export function extractVerificationMeta(html: string): string[] {
  const out: string[] = [];
  const head = html.slice(0, 512_000);
  for (const m of head.matchAll(/<meta\b[^>]{0,2000}>/gi)) {
    const tag = m[0];
    const attr = (name: string): string | null => {
      // Preceded by whitespace (or a slash), so "data-name=" or "xcontent=" never match.
      const a = new RegExp(`[\\s/]${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
      return a ? (a[1] ?? a[2] ?? a[3] ?? '').trim() : null;
    };
    if (attr('name')?.toLowerCase() === VERIFICATION_META_NAME) { const c = attr('content'); if (c) out.push(c); }
  }
  return out;
}

/**
 * Role: admin+. REAL ownership check, through the engine's network guard. Succeeds when ONE of these holds:
 *   meta: <meta name="faultline-verification" content="<token>"> on the home page
 *   file: /.well-known/faultline-verification.txt contains the token
 *   dns:  TXT record "faultline-verification=<token>" on the hostname
 */
export async function verifySite(input: { orgId: string; siteId: string; userId?: string | null }, deps: { network?: VerificationNetwork } = {}): Promise<VerifySiteResult> {
  if (!isUuid(input.siteId)) return NOT_FOUND;
  const userId = input.userId ?? null;
  const pre = await withOrg(input.orgId, userId, async (tx) => {
    if (userId && !(await hasMemberRole(tx, input.orgId, userId, 'admin'))) return FORBIDDEN;
    const [site] = await tx.select().from(schema.sites).where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId))).limit(1);
    return site ? ({ ok: true, site } as const) : NOT_FOUND;
  });
  if (!pre.ok) return pre;
  const site = pre.site;
  if (site.verifiedAt && site.verificationMethod) return { ok: true, method: site.verificationMethod as VerificationMethod, alreadyVerified: true };

  const rl = await rateLimit(`verify:site:${site.id}`, 10, 600);
  if (!rl.ok) return { ok: false, code: 'rate_limited', message: 'Too many verification attempts. Please wait a few minutes and try again.' };

  const network = deps.network ?? defaultVerificationNetwork();
  const token = site.verificationToken;
  const target = new URL(site.url);
  const attempts: VerificationAttempt[] = [];
  let method: VerificationMethod | null = null;

  // (a) meta tag on the home page
  try {
    const res = await network.fetchText(site.url);
    if (!res.ok) attempts.push({ method: 'meta', ok: false, detail: res.reason });
    else if (res.status >= 400) attempts.push({ method: 'meta', ok: false, detail: `The home page answered with HTTP ${res.status}.` });
    else {
      const found = extractVerificationMeta(res.body);
      if (found.includes(token)) { method = 'meta'; attempts.push({ method: 'meta', ok: true, detail: 'Verification meta tag found on the home page.' }); }
      else attempts.push({ method: 'meta', ok: false, detail: found.length ? 'A verification meta tag was found, but its content does not match this site\'s token.' : 'No verification meta tag was found on the home page.' });
    }
  } catch (e) { console.error('[verify] meta check failed', e); attempts.push({ method: 'meta', ok: false, detail: 'The home page could not be loaded.' }); }

  // (b) well-known file
  if (!method) {
    try {
      const res = await network.fetchText(new URL(VERIFICATION_FILE_PATH, target.origin).toString());
      if (!res.ok) attempts.push({ method: 'file', ok: false, detail: res.reason });
      else if (res.status !== 200) attempts.push({ method: 'file', ok: false, detail: `${VERIFICATION_FILE_PATH} answered with HTTP ${res.status}.` });
      else if (res.body.slice(0, 4096).split(/\s+/).includes(token)) { method = 'file'; attempts.push({ method: 'file', ok: true, detail: 'Verification file found.' }); }
      else attempts.push({ method: 'file', ok: false, detail: `${VERIFICATION_FILE_PATH} exists but does not contain this site's token.` });
    } catch (e) { console.error('[verify] file check failed', e); attempts.push({ method: 'file', ok: false, detail: 'The verification file could not be loaded.' }); }
  }

  // (c) DNS TXT record
  if (!method) {
    try {
      const records = await network.resolveTxt(target.hostname);
      if (records === null) attempts.push({ method: 'dns', ok: false, detail: 'DNS verification is not possible for this address.' });
      else if (records.some((r) => r.trim() === verificationTxtRecord(token))) { method = 'dns'; attempts.push({ method: 'dns', ok: true, detail: 'Verification TXT record found.' }); }
      else attempts.push({ method: 'dns', ok: false, detail: records.some((r) => r.trim().startsWith(`${VERIFICATION_META_NAME}=`)) ? 'A verification TXT record was found, but it does not match this site\'s token.' : 'No verification TXT record was found.' });
    } catch (e) { console.error('[verify] dns check failed', e); attempts.push({ method: 'dns', ok: false, detail: 'The DNS records could not be read.' }); }
  }

  if (!method) {
    await audit({ orgId: input.orgId, userId, action: 'site.verify_failed', targetType: 'site', targetId: site.id });
    return { ok: false, code: 'not_verified', message: 'We could not verify ownership yet. Add the meta tag, the file or the DNS record, then try again. DNS changes can take a while to become visible.', attempts };
  }
  const verified = method;
  await withOrg(input.orgId, userId, (tx) => tx.update(schema.sites).set({ verifiedAt: new Date(), verificationMethod: verified })
    .where(and(eq(schema.sites.id, site.id), eq(schema.sites.orgId, input.orgId))));
  await audit({ orgId: input.orgId, userId, action: 'site.verify', targetType: 'site', targetId: site.id, meta: { method: verified } });
  return { ok: true, method: verified };
}
