/**
 * Scan service: creating scans, share links, status polling, issue status, opt-outs.
 * Plain functions with no Next.js imports so the worker, scripts and tests can use them.
 *
 * Required roles (callers do the session/role check with requireOrg; functions that take a userId
 * also re-check the membership inside the tenant transaction as defence in depth):
 *   createSiteScan      member+   (userId null = system/scheduler)
 *   requestRetest       member+
 *   setIssueStatus      member+
 *   ensureShareLink     member+
 *   revokeShareLink     admin+
 *   getScanStatus       viewer+ (or a resolved share token / anonymous scope for free scans)
 *   createLeadScan      staff only (checked against users.is_staff)
 *   addOptOut           staff only (caller checks with requireStaff)
 */
import { and, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import { parse as parseDomain } from 'tldts';
import { appDb, ownerDb, schema, type Tx } from '@/db/client';
import { withAnon, withOrg, withScanScope } from '@/db/tenant';
import type { MemberRole } from '@/db/schema';
import { normalizeTargetUrl } from '@/engine/safety/url';
import type { ScanProgress, ScanStats } from '@/engine/types';
import { FREE_SCAN_LIMITS, FREE_SCAN_RATE, PLANS } from '@/lib/plans';
import { audit } from '@/server/audit';
import { randomToken } from '@/server/crypto';
import { rateLimit } from '@/server/rate-limit';

const DAY_MS = 864e5;
export const FREE_SHARE_DAYS = 30;
const ROLE_RANK: Record<MemberRole, number> = { viewer: 0, member: 1, admin: 2, owner: 3 };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/**
 * Identity of a scanned site as stored in scans.hostname / sites.hostname: the URL host, which includes
 * a non-default port ("example.com", "127.0.0.1:4101"). Two ports on one machine are different sites.
 */
export function hostKey(url: string): string {
  return new URL(url).host.toLowerCase();
}

/** Role of a user in the org of the current tenant transaction, or null when not a member. */
export async function memberRoleIn(tx: Tx, orgId: string, userId: string): Promise<MemberRole | null> {
  const [m] = await tx.select({ role: schema.memberships.role }).from(schema.memberships)
    .where(and(eq(schema.memberships.orgId, orgId), eq(schema.memberships.userId, userId))).limit(1);
  return m?.role ?? null;
}
export async function hasMemberRole(tx: Tx, orgId: string, userId: string, min: MemberRole): Promise<boolean> {
  const role = await memberRoleIn(tx, orgId, userId);
  return role !== null && ROLE_RANK[role] >= ROLE_RANK[min];
}

const isUniqueViolation = (e: unknown): boolean => {
  let cur = e as { code?: string; cause?: unknown } | undefined;
  for (let i = 0; cur && i < 4; i++) { if (cur.code === '23505') return true; cur = cur.cause as typeof cur; }
  return false;
};

/* ------------------------------------------------------------------ opt-outs */

function optOutCandidates(hostname: string): string[] {
  const host = hostname.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  const out = new Set<string>([host]);
  if (host.startsWith('www.')) out.add(host.slice(4));
  const registrable = parseDomain(host).domain;
  if (registrable && host.endsWith(registrable)) {
    // every parent down to the registrable domain: an opt-out for example.com covers shop.example.com
    let cur = host;
    while (cur !== registrable && cur.includes('.')) { cur = cur.slice(cur.indexOf('.') + 1); out.add(cur); }
  }
  return [...out];
}

/** True when the owner of this hostname (or of its parent domain) asked not to be scanned. */
export async function isOptedOut(hostname: string): Promise<boolean> {
  const rows = await appDb().select({ h: schema.scanOptouts.hostname }).from(schema.scanOptouts)
    .where(inArray(schema.scanOptouts.hostname, optOutCandidates(hostname))).limit(1);
  return rows.length > 0;
}

/** Staff only. Records a confirmed opt-out and cancels queued scans of that hostname. */
export async function addOptOut(hostname: string, reason: string | null): Promise<{ ok: true; hostname: string } | { ok: false; code: 'invalid_hostname'; message: string }> {
  const host = hostname.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) || host.length > 253) {
    return { ok: false, code: 'invalid_hostname', message: 'Enter a valid domain name, for example example.com.' };
  }
  const db = ownerDb();
  await db.insert(schema.scanOptouts).values({ hostname: host, reason: reason?.slice(0, 500) ?? null }).onConflictDoNothing();
  await db.execute(sql`
    UPDATE scans SET status = 'blocked', error = ${OPT_OUT_MESSAGE}, finished_at = now()
    WHERE status = 'queued' AND (split_part(hostname, ':', 1) = ${host} OR split_part(hostname, ':', 1) LIKE ${'%.' + host})`);
  await audit({ action: 'optout.add', targetType: 'hostname', targetId: host });
  return { ok: true, hostname: host };
}

export const OPT_OUT_MESSAGE = 'The owner of this website has asked us not to scan it, so we did not.';

/* ------------------------------------------------------------------ free (anonymous) scans */

export type CreateFreeScanResult =
  | { ok: true; token: string; reused: boolean }
  | { ok: false; code: 'invalid_url' | 'forbidden_target' | 'rate_limited' | 'opted_out'; message: string; retryAfterSec?: number };

/**
 * A free scan of this host that a new request can share: one still queued/running (dedupe), or one that
 * COMPLETED in the last 24 hours. Failed, blocked and canceled scans are never reused, so a visitor whose
 * site was unreachable can try again (subject to the rate limits).
 */
async function findReusableFreeScan(tx: Tx, host: string): Promise<string | null> {
  const now = new Date();
  const [row] = await tx.select({ token: schema.scans.shareToken }).from(schema.scans)
    .where(and(
      isNull(schema.scans.orgId), eq(schema.scans.origin, 'free'), eq(schema.scans.hostname, host),
      gt(schema.scans.shareExpiresAt, now),
      or(
        inArray(schema.scans.status, ['queued', 'running']),
        and(eq(schema.scans.status, 'completed'), gt(schema.scans.finishedAt, new Date(now.getTime() - DAY_MS))),
      ),
    ))
    .orderBy(desc(schema.scans.createdAt)).limit(1);
  return row?.token ?? null;
}

/**
 * Anonymous scan from the marketing site. Validates the URL through the network guard, honours opt-outs,
 * reuses a recent or in-flight scan of the same host, and rate limits only when a new scan is created.
 */
export async function createFreeScan(input: { url: string; ipHash: string | null }): Promise<CreateFreeScanResult> {
  const n = normalizeTargetUrl(typeof input.url === 'string' ? input.url.slice(0, 2048) : '');
  if (!n.ok) {
    return n.reason === 'forbidden_host'
      ? { ok: false, code: 'forbidden_target', message: 'That address cannot be scanned. Enter the public address of a website.' }
      : { ok: false, code: 'invalid_url', message: 'That does not look like a website address. Try something like example.com.' };
  }
  if (await isOptedOut(n.hostname)) return { ok: false, code: 'opted_out', message: OPT_OUT_MESSAGE };

  const host = hostKey(n.url);
  const ip = input.ipHash ?? 'unknown';
  // Cheap guard on the endpoint itself (reused results are free, but not unlimited).
  const req = await rateLimit(`freescan:req:${ip}`, 30, 600);
  if (!req.ok) return { ok: false, code: 'rate_limited', message: 'Too many requests. Please wait a few minutes and try again.', retryAfterSec: req.retryAfterSec };

  const existing = await withAnon((tx) => findReusableFreeScan(tx, host));
  if (existing) return { ok: true, token: existing, reused: true };

  const limited = (retryAfterSec: number, message: string): CreateFreeScanResult => ({ ok: false, code: 'rate_limited', message, retryAfterSec });
  return withAnon(async (tx): Promise<CreateFreeScanResult> => {
    // Serialize creation per host so simultaneous requests share one scan (and only the creator is rate limited).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'freescan:' + host}))`);
    const again = await findReusableFreeScan(tx, host);
    if (again) return { ok: true, token: again, reused: true };

    const ipHour = await rateLimit(`freescan:ip:h:${ip}`, FREE_SCAN_RATE.perIpPerHour, 3600);
    if (!ipHour.ok) return limited(ipHour.retryAfterSec, 'You have started several free scans in the last hour. Please try again later, or create an account to scan more.');
    const ipDay = await rateLimit(`freescan:ip:d:${ip}`, FREE_SCAN_RATE.perIpPerDay, 86400);
    if (!ipDay.ok) return limited(ipDay.retryAfterSec, 'You have reached the daily limit for free scans. Please try again tomorrow, or create an account to scan more.');
    const hostDay = await rateLimit(`freescan:host:d:${host}`, FREE_SCAN_RATE.perHostPerDay, 86400);
    if (!hostDay.ok) return limited(hostDay.retryAfterSec, 'This website has already been scanned today. Please try again tomorrow.');
    const global = await rateLimit('freescan:global:h', FREE_SCAN_RATE.globalPerHour, 3600);
    if (!global.ok) return limited(global.retryAfterSec, 'Free scans are in high demand right now. Please try again in a little while.');

    const token = randomToken(24);
    await tx.insert(schema.scans).values({
      orgId: null, siteId: null, createdBy: null, targetUrl: n.url, hostname: host, kind: 'public', origin: 'free',
      limits: FREE_SCAN_LIMITS, progress: { phase: 'queued', message: 'Waiting to start', percent: 0, pagesVisited: 0, pagesPlanned: 0, events: [] },
      shareToken: token, shareExpiresAt: new Date(Date.now() + FREE_SHARE_DAYS * DAY_MS), requesterIpHash: input.ipHash,
    });
    return { ok: true, token, reused: false };
  });
}

/* ------------------------------------------------------------------ site scans */

export type SiteScanOrigin = 'dashboard' | 'retest' | 'scheduled';
export type CreateSiteScanResult =
  | { ok: true; scanId: string }
  | { ok: false; code: 'limit_reached' | 'already_running' | 'not_found' | 'forbidden'; message: string };

/** Scans that count against the monthly allowance (failed/canceled scans do not). */
export async function countScansThisMonth(tx: Tx, orgId: string): Promise<number> {
  const rows = (await tx.execute(sql`
    SELECT count(*)::int AS n FROM scans
    WHERE org_id = ${orgId} AND status IN ('queued','running','completed','blocked')
      AND created_at >= date_trunc('month', now())`)) as unknown as Array<{ n: number }>;
  return rows[0]?.n ?? 0;
}

async function createSiteScanTx(tx: Tx, input: { orgId: string; userId: string | null; siteId: string; origin: SiteScanOrigin }): Promise<CreateSiteScanResult> {
  if (input.userId && !(await hasMemberRole(tx, input.orgId, input.userId, 'member'))) {
    return { ok: false, code: 'forbidden', message: 'You do not have permission to start scans.' };
  }
  // One scan creation at a time per organization, so the monthly count cannot be raced.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'orgscan:' + input.orgId}))`);
  const [org] = await tx.select({ plan: schema.organizations.plan }).from(schema.organizations).where(eq(schema.organizations.id, input.orgId)).limit(1);
  const [site] = await tx.select().from(schema.sites).where(and(eq(schema.sites.id, input.siteId), eq(schema.sites.orgId, input.orgId))).limit(1);
  if (!org || !site) return { ok: false, code: 'not_found', message: 'That site does not exist.' };
  if (site.archivedAt) return { ok: false, code: 'forbidden', message: 'This site is archived. Restore it before scanning.' };
  if (await isOptedOut(site.hostname)) return { ok: false, code: 'forbidden', message: OPT_OUT_MESSAGE };

  const [active] = await tx.select({ id: schema.scans.id }).from(schema.scans)
    .where(and(eq(schema.scans.siteId, site.id), inArray(schema.scans.status, ['queued', 'running']))).limit(1);
  if (active) return { ok: false, code: 'already_running', message: 'A scan of this site is already in progress.' };

  const plan = PLANS[org.plan];
  const used = await countScansThisMonth(tx, input.orgId);
  if (used >= plan.scansPerMonth) {
    return { ok: false, code: 'limit_reached', message: `Your ${plan.name} plan includes ${plan.scansPerMonth} scans per month and all of them have been used. The allowance resets on the first day of next month.` };
  }
  const id = crypto.randomUUID();
  await tx.insert(schema.scans).values({
    id, orgId: input.orgId, siteId: site.id, createdBy: input.userId, targetUrl: site.url, hostname: site.hostname,
    kind: 'public', // authorized journey tests are a later phase; every scan is passive
    origin: input.origin, limits: plan.scan,
    progress: { phase: 'queued', message: 'Waiting to start', percent: 0, pagesVisited: 0, pagesPlanned: 0, events: [] },
  });
  return { ok: true, scanId: id };
}

/** Role: member+ (userId null = scheduler). Enforces plan limits and snapshots the plan's scan limits. */
export async function createSiteScan(input: { orgId: string; userId: string | null; siteId: string; origin: SiteScanOrigin }): Promise<CreateSiteScanResult> {
  if (!isUuid(input.siteId)) return { ok: false, code: 'not_found', message: 'That site does not exist.' };
  let res: CreateSiteScanResult;
  try {
    res = await withOrg(input.orgId, input.userId, (tx) => createSiteScanTx(tx, input));
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, code: 'already_running', message: 'A scan of this site is already in progress.' };
    throw e;
  }
  if (res.ok) await audit({ orgId: input.orgId, userId: input.userId, action: `scan.create.${input.origin}`, targetType: 'scan', targetId: res.scanId, meta: { siteId: input.siteId } });
  return res;
}

/** Role: member+. Re-scans the site an issue belongs to. */
export async function requestRetest(input: { orgId: string; userId: string; issueId: string }): Promise<CreateSiteScanResult> {
  if (!isUuid(input.issueId)) return { ok: false, code: 'not_found', message: 'That issue does not exist.' };
  const issue = await withOrg(input.orgId, input.userId, async (tx) => {
    const [i] = await tx.select({ siteId: schema.issues.siteId }).from(schema.issues)
      .where(and(eq(schema.issues.id, input.issueId), eq(schema.issues.orgId, input.orgId))).limit(1);
    return i ?? null;
  });
  if (!issue) return { ok: false, code: 'not_found', message: 'That issue does not exist.' };
  return createSiteScan({ orgId: input.orgId, userId: input.userId, siteId: issue.siteId, origin: 'retest' });
}

/* ------------------------------------------------------------------ lead scans (staff) */

export type CreateLeadScanResult =
  | { ok: true; scanId: string; token: string }
  | { ok: false; code: 'invalid_url' | 'forbidden_target' | 'opted_out' | 'forbidden'; message: string };

/** Staff only: a passive scan of a prospect's public site, owned by no organization. */
export async function createLeadScan(input: { userId: string; url: string }): Promise<CreateLeadScanResult> {
  const db = ownerDb();
  const [u] = isUuid(input.userId) ? await db.select({ isStaff: schema.users.isStaff }).from(schema.users).where(eq(schema.users.id, input.userId)).limit(1) : [];
  if (!u?.isStaff) return { ok: false, code: 'forbidden', message: 'Only staff can start lead scans.' };
  const n = normalizeTargetUrl(input.url);
  if (!n.ok) {
    return n.reason === 'forbidden_host'
      ? { ok: false, code: 'forbidden_target', message: 'That address cannot be scanned.' }
      : { ok: false, code: 'invalid_url', message: 'That does not look like a website address.' };
  }
  if (await isOptedOut(n.hostname)) return { ok: false, code: 'opted_out', message: OPT_OUT_MESSAGE };
  const token = randomToken(24);
  const [row] = await db.insert(schema.scans).values({
    orgId: null, siteId: null, createdBy: input.userId, targetUrl: n.url, hostname: hostKey(n.url), kind: 'public', origin: 'lead',
    limits: PLANS.starter.scan, progress: { phase: 'queued', message: 'Waiting to start', percent: 0, pagesVisited: 0, pagesPlanned: 0, events: [] },
    shareToken: token, shareExpiresAt: new Date(Date.now() + 90 * DAY_MS),
  }).returning({ id: schema.scans.id });
  await audit({ userId: input.userId, action: 'scan.create.lead', targetType: 'scan', targetId: row.id, meta: { hostname: hostKey(n.url) } });
  return { ok: true, scanId: row.id, token };
}

/* ------------------------------------------------------------------ share links */

export type ShareLinkResult =
  | { ok: true; token: string; expiresAt: Date | null }
  | { ok: false; code: 'not_found' | 'forbidden'; message: string };

/**
 * Role: member+. Returns the scan's share token, creating one when missing or expired.
 * New links expire after `expiresInDays` (default 30, 1..365); passing it for an existing link resets the expiry.
 */
export async function ensureShareLink(input: { orgId: string; userId: string; scanId: string; expiresInDays?: number }): Promise<ShareLinkResult> {
  if (!isUuid(input.scanId)) return { ok: false, code: 'not_found', message: 'That scan does not exist.' };
  const days = Math.min(365, Math.max(1, Math.round(input.expiresInDays ?? 30)));
  const res = await withOrg(input.orgId, input.userId, async (tx): Promise<ShareLinkResult & { created?: boolean }> => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'member'))) return { ok: false, code: 'forbidden', message: 'You do not have permission to share reports.' };
    const [scan] = await tx.select({ id: schema.scans.id, token: schema.scans.shareToken, expires: schema.scans.shareExpiresAt }).from(schema.scans)
      .where(and(eq(schema.scans.id, input.scanId), eq(schema.scans.orgId, input.orgId))).for('update').limit(1);
    if (!scan) return { ok: false, code: 'not_found', message: 'That scan does not exist.' };
    const valid = scan.token && (!scan.expires || scan.expires.getTime() > Date.now());
    if (valid && input.expiresInDays === undefined) return { ok: true, token: scan.token!, expiresAt: scan.expires };
    const token = valid ? scan.token! : randomToken(24);
    const expiresAt = new Date(Date.now() + days * DAY_MS);
    await tx.update(schema.scans).set({ shareToken: token, shareExpiresAt: expiresAt }).where(eq(schema.scans.id, scan.id));
    return { ok: true, token, expiresAt, created: !valid };
  });
  if (res.ok && res.created !== undefined) {
    await audit({ orgId: input.orgId, userId: input.userId, action: res.created ? 'scan.share.create' : 'scan.share.extend', targetType: 'scan', targetId: input.scanId, meta: { expiresInDays: days } });
  }
  return res.ok ? { ok: true, token: res.token, expiresAt: res.expiresAt } : res;
}

/** Role: admin+. Removes the share token; existing links stop working immediately. */
export async function revokeShareLink(input: { orgId: string; userId: string; scanId: string }): Promise<{ ok: true } | { ok: false; code: 'not_found' | 'forbidden'; message: string }> {
  if (!isUuid(input.scanId)) return { ok: false, code: 'not_found', message: 'That scan does not exist.' };
  const res = await withOrg(input.orgId, input.userId, async (tx) => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'admin'))) return { ok: false, code: 'forbidden', message: 'Only admins can revoke share links.' } as const;
    const rows = await tx.update(schema.scans).set({ shareToken: null, shareExpiresAt: null })
      .where(and(eq(schema.scans.id, input.scanId), eq(schema.scans.orgId, input.orgId))).returning({ id: schema.scans.id });
    return rows.length ? ({ ok: true } as const) : ({ ok: false, code: 'not_found', message: 'That scan does not exist.' } as const);
  });
  if (res.ok) await audit({ orgId: input.orgId, userId: input.userId, action: 'scan.share.revoke', targetType: 'scan', targetId: input.scanId });
  return res;
}

/* ------------------------------------------------------------------ status polling */

export interface ScanStatusView {
  status: 'queued' | 'running' | 'completed' | 'failed' | 'blocked' | 'canceled';
  progress: Partial<ScanProgress>;
  score: number | null;
  stats: Partial<ScanStats>;
  /** User-safe message for failed/blocked scans; never a stack trace. */
  error: string | null;
  finishedAt: string | null;
}

/**
 * Polling status for one scan. `orgId` is the scan's scope: the session's organization, the org returned by
 * resolveShareToken, or null for an anonymous free scan. RLS guarantees a scan outside that scope is not found.
 */
export async function getScanStatus(scope: { orgId: string | null; scanId: string }): Promise<ScanStatusView | null> {
  if (!isUuid(scope.scanId)) return null;
  const row = await withScanScope(scope.orgId, async (tx) => {
    const [s] = await tx.select({
      status: schema.scans.status, progress: schema.scans.progress, score: schema.scans.score, stats: schema.scans.stats,
      error: schema.scans.error, finishedAt: schema.scans.finishedAt,
    }).from(schema.scans)
      .where(and(eq(schema.scans.id, scope.scanId), scope.orgId ? eq(schema.scans.orgId, scope.orgId) : isNull(schema.scans.orgId))).limit(1);
    return s ?? null;
  });
  if (!row) return null;
  return { status: row.status, progress: row.progress ?? {}, score: row.score, stats: row.stats ?? {}, error: row.error, finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null };
}

/* ------------------------------------------------------------------ issues */

/**
 * Role: member+. 'resolved' set by hand is allowed, but the next scan reopens the issue if it is still detected.
 */
export async function setIssueStatus(input: { orgId: string; userId: string; issueId: string; status: 'open' | 'ignored' | 'resolved'; reason?: string }): Promise<{ ok: true } | { ok: false; code: 'not_found' | 'forbidden'; message: string }> {
  if (!isUuid(input.issueId)) return { ok: false, code: 'not_found', message: 'That issue does not exist.' };
  const reason = input.reason?.trim().slice(0, 500) || null;
  const res = await withOrg(input.orgId, input.userId, async (tx) => {
    if (!(await hasMemberRole(tx, input.orgId, input.userId, 'member'))) return { ok: false, code: 'forbidden', message: 'You do not have permission to change issues.' } as const;
    const [issue] = await tx.select({ id: schema.issues.id, status: schema.issues.status }).from(schema.issues)
      .where(and(eq(schema.issues.id, input.issueId), eq(schema.issues.orgId, input.orgId))).for('update').limit(1);
    if (!issue) return { ok: false, code: 'not_found', message: 'That issue does not exist.' } as const;
    await tx.update(schema.issues).set({
      status: input.status,
      resolvedAt: input.status === 'resolved' ? new Date() : null,
      ignoredReason: input.status === 'ignored' ? reason : null,
    }).where(eq(schema.issues.id, issue.id));
    return { ok: true, previous: issue.status } as const;
  });
  if (!res.ok) return res;
  await audit({ orgId: input.orgId, userId: input.userId, action: `issue.${input.status}`, targetType: 'issue', targetId: input.issueId, meta: { previous: res.previous, manual: true, ...(reason ? { reason } : {}) } });
  return { ok: true };
}
