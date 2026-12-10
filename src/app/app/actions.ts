'use server';
/**
 * Dashboard Server Actions. Each one checks the session and role (requireOrg + hasRole), validates input with
 * zod and calls the services in src/server/scans and src/server/sites, which re-check the role inside the tenant
 * transaction. Expected failures come back as { ok: false, error } with the service's plain-language message.
 *
 * Roles: viewer reads only; member runs scans/retests and changes issue status; admin manages sites, schedules,
 * verification and revokes share links; owner manages plan, members and deletion (src/app/app/settings/actions.ts).
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionState } from '@/components/app/action-state';
import type { MemberRole } from '@/db/schema';
import { hasRole, requireOrg, type OrgContext, type SessionContext } from '@/server/auth';
import { activateOrg } from '@/server/queries/account';
import { createSiteScan, ensureShareLink, requestRetest, revokeShareLink, setIssueStatus } from '@/server/scans/service';
import { archiveSite, createSite, restoreSite, updateSite, verifySite, type VerificationAttempt } from '@/server/sites/service';

type Actor = SessionContext & { org: OrgContext };
const ROLE_WORDS: Record<MemberRole, string> = { owner: 'an owner', admin: 'an admin', member: 'a member', viewer: 'a viewer' };

async function actor(min: MemberRole): Promise<{ s: Actor } | { error: { ok: false; error: string } }> {
  const s = await requireOrg('viewer');
  if (!hasRole(s.org.role, min)) return { error: { ok: false as const, error: `You need to be ${ROLE_WORDS[min]} or higher to do that. Your role is ${s.org.role}.` } };
  return { s };
}
const str = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v : ''; };
const refresh = () => revalidatePath('/app', 'layout');

/* ---------------------------------------------------------------- organization switch */

export async function switchOrgAction(fd: FormData): Promise<void> {
  const s = await requireOrg('viewer');
  const orgId = str(fd, 'orgId');
  if (orgId && orgId !== s.org.id) await activateOrg({ sessionId: s.sessionId, userId: s.user.id, orgId });
  refresh();
  redirect('/app');
}

/* ---------------------------------------------------------------- scans */

/** Form action: start a scan of a site. Redirects to the live scan unless `stay` is set. */
export async function startScanAction(_prev: ActionState, fd: FormData): Promise<ActionState<{ scanId: string }>> {
  const a = await actor('member');
  if ('error' in a) return a.error;
  const siteId = str(fd, 'siteId');
  const res = await createSiteScan({ orgId: a.s.org.id, userId: a.s.user.id, siteId, origin: 'dashboard' });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  if (str(fd, 'stay')) return { ok: true, message: 'Scan started.', data: { scanId: res.scanId } };
  redirect(`/app/scans/${res.scanId}`);
}

/** Programmatic version for the command palette. */
export async function startScanFor(siteId: string): Promise<ActionState<{ scanId: string }>> {
  const a = await actor('member');
  if ('error' in a) return a.error;
  const res = await createSiteScan({ orgId: a.s.org.id, userId: a.s.user.id, siteId: String(siteId), origin: 'dashboard' });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, data: { scanId: res.scanId } };
}

export async function retestIssueAction(_prev: ActionState, fd: FormData): Promise<ActionState<{ scanId: string }>> {
  const a = await actor('member');
  if ('error' in a) return a.error;
  const res = await requestRetest({ orgId: a.s.org.id, userId: a.s.user.id, issueId: str(fd, 'issueId') });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: 'Retest started. The issue updates when the scan finishes.', data: { scanId: res.scanId } };
}

/* ---------------------------------------------------------------- issues */

const issueStatusSchema = z.object({
  issueId: z.string().uuid('That issue does not exist.'),
  status: z.enum(['open', 'resolved', 'ignored']),
  reason: z.string().trim().max(500, 'Keep the reason under 500 characters.').optional(),
});

export async function setIssueStatusAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('member');
  if ('error' in a) return a.error;
  const parsed = issueStatusSchema.safeParse({ issueId: str(fd, 'issueId'), status: str(fd, 'status'), reason: str(fd, 'reason') || undefined });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  if (parsed.data.status === 'ignored' && !parsed.data.reason) return { ok: false, error: 'Say briefly why this can be ignored, so the team knows later.', field: 'reason' };
  const res = await setIssueStatus({ orgId: a.s.org.id, userId: a.s.user.id, ...parsed.data });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  const msg = { open: 'Reopened.', resolved: 'Marked as resolved. The next scan checks it again and reopens it if the problem is still there.', ignored: 'Ignored. It leaves the open list until you reopen it; scans still record it, and the health score is not changed.' }[parsed.data.status];
  return { ok: true, message: msg };
}

/* ---------------------------------------------------------------- sites */

const createSiteSchema = z.object({
  url: z.string().trim().min(1, 'Enter the address of the website.').max(2048),
  name: z.string().trim().max(120).optional(),
  clientName: z.string().trim().max(120).optional(),
});

export async function createSiteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const parsed = createSiteSchema.safeParse({ url: str(fd, 'url'), name: str(fd, 'name') || undefined, clientName: str(fd, 'clientName') || undefined });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  const res = await createSite({ orgId: a.s.org.id, userId: a.s.user.id, ...parsed.data });
  if (!res.ok) return { ok: false, error: res.message, field: ['invalid_url', 'forbidden_target', 'duplicate', 'opted_out'].includes(res.code) ? 'url' : undefined };
  let scanId: string | null = null;
  if (str(fd, 'scanNow') === 'on' && hasRole(a.s.org.role, 'member')) {
    const scan = await createSiteScan({ orgId: a.s.org.id, userId: a.s.user.id, siteId: res.siteId, origin: 'dashboard' });
    if (scan.ok) scanId = scan.scanId;
  }
  refresh();
  redirect(scanId ? `/app/sites/${res.siteId}?started=1` : `/app/sites/${res.siteId}`);
}

const updateSiteSchema = z.object({
  siteId: z.string().uuid('That site does not exist.'),
  name: z.string().trim().min(1, 'Enter a name for the site.').max(120).optional(),
  clientName: z.string().trim().max(120).optional(),
  schedule: z.enum(['manual', 'weekly', 'daily']).optional(),
});

export async function updateSiteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const raw = { siteId: str(fd, 'siteId'), name: fd.has('name') ? str(fd, 'name') : undefined, clientName: fd.has('clientName') ? str(fd, 'clientName') : undefined, schedule: fd.has('schedule') ? str(fd, 'schedule') : undefined };
  const parsed = updateSiteSchema.safeParse(raw);
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  const res = await updateSite({ orgId: a.s.org.id, userId: a.s.user.id, ...parsed.data, clientName: parsed.data.clientName === undefined ? undefined : parsed.data.clientName || null });
  if (!res.ok) return { ok: false, error: res.message, field: res.code === 'schedule_not_allowed' ? 'schedule' : undefined };
  refresh();
  return { ok: true, message: parsed.data.schedule ? 'Schedule saved.' : 'Saved.' };
}

export async function archiveSiteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const siteId = str(fd, 'siteId');
  const res = str(fd, 'restore') ? await restoreSite({ orgId: a.s.org.id, userId: a.s.user.id, siteId }) : await archiveSite({ orgId: a.s.org.id, userId: a.s.user.id, siteId });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: str(fd, 'restore') ? 'Site restored.' : 'Site archived. Its history is kept and it no longer counts against your plan.' };
}

export async function verifySiteAction(_prev: ActionState<{ attempts: VerificationAttempt[] }>, fd: FormData): Promise<ActionState<{ attempts: VerificationAttempt[] }>> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const res = await verifySite({ orgId: a.s.org.id, siteId: str(fd, 'siteId'), userId: a.s.user.id });
  if (!res.ok) return { ok: false, error: res.message, data: { attempts: 'attempts' in res ? res.attempts ?? [] : [] } };
  refresh();
  const how = { meta: 'the meta tag', file: 'the verification file', dns: 'the DNS record' }[res.method];
  return { ok: true, message: res.alreadyVerified ? 'This site is already verified.' : `Verified with ${how}. You can remove it again after a while if you like; we only check once.` };
}

/* ---------------------------------------------------------------- share links */

export async function shareReportAction(_prev: ActionState<{ token: string; expiresAt: string | null }>, fd: FormData): Promise<ActionState<{ token: string; expiresAt: string | null }>> {
  const a = await actor('member');
  if ('error' in a) return a.error;
  const days = Number(str(fd, 'days')) || undefined;
  const res = await ensureShareLink({ orgId: a.s.org.id, userId: a.s.user.id, scanId: str(fd, 'scanId'), expiresInDays: days && days >= 1 && days <= 365 ? days : undefined });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: 'Share link ready.', data: { token: res.token, expiresAt: res.expiresAt ? res.expiresAt.toISOString() : null } };
}

export async function revokeShareAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const res = await revokeShareLink({ orgId: a.s.org.id, userId: a.s.user.id, scanId: str(fd, 'scanId') });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: 'Link revoked. Anyone who had it can no longer open the report.' };
}
