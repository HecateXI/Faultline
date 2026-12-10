'use server';
/**
 * Settings Server Actions: profile, password, organization name and white-label branding, members and invitations,
 * organization deletion and account deletion. Each checks the session and role, validates with zod and calls the
 * functions in src/server/queries (members, org, account) or src/server/scans/privacy, which re-check the role
 * inside the tenant transaction.
 *
 * Roles: anyone edits their own profile and password and may delete their own account; admin+ renames the
 * organization and edits branding; owner manages members, invitations and deletes the organization.
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionState } from '@/components/app/action-state';
import type { MemberRole } from '@/db/schema';
import { hasRole, requireOrg, requireSession, signOut } from '@/server/auth';
import { changePassword, confirmPassword, updateProfileName } from '@/server/queries/account';
import { changeMemberRole, createInvitation, removeMember, revokeInvitation } from '@/server/queries/members';
import { LOGO_MAX_BYTES, setOrgLogo, updateBranding, updateOrgName } from '@/server/queries/org';
import { deleteOrganization, deleteUserAccount } from '@/server/scans/privacy';

const str = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v : ''; };
const refresh = () => revalidatePath('/app', 'layout');
const ROLE_WORDS: Record<MemberRole, string> = { owner: 'an owner', admin: 'an admin', member: 'a member', viewer: 'a viewer' };
type Actor = Awaited<ReturnType<typeof requireOrg>>;
async function actor(min: MemberRole): Promise<{ s: Actor } | { error: { ok: false; error: string } }> {
  const s = await requireOrg('viewer');
  if (hasRole(s.org.role, min)) return { s };
  return { error: { ok: false, error: `You need to be ${ROLE_WORDS[min]} to do that. Your role is ${s.org.role}.` } };
}
const first = (e: z.ZodError) => { const i = e.issues[0]; return { ok: false as const, error: i.message, field: String(i.path[0]) }; };

/* ---------------------------------------------------------------- profile */

export async function updateProfileAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const parsed = z.object({ name: z.string().trim().min(1, 'Enter your name.').max(120, 'Use at most 120 characters.') }).safeParse({ name: str(fd, 'name') });
  if (!parsed.success) return first(parsed.error);
  const res = await updateProfileName(s.user.id, parsed.data.name);
  if (!res.ok) return { ok: false, error: res.message, field: 'name' };
  refresh();
  return { ok: true, message: 'Saved.' };
}

export async function changePasswordAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const parsed = z.object({
    current: z.string().min(1, 'Enter your current password.').max(200),
    next: z.string().min(10, 'Use at least 10 characters.').max(200, 'Password is too long.'),
    confirm: z.string().max(200),
  }).safeParse({ current: str(fd, 'current'), next: str(fd, 'next'), confirm: str(fd, 'confirm') });
  if (!parsed.success) return first(parsed.error);
  if (parsed.data.next !== parsed.data.confirm) return { ok: false, error: 'The two new passwords are not the same.', field: 'confirm' };
  const res = await changePassword({ userId: s.user.id, sessionId: s.sessionId, current: parsed.data.current, next: parsed.data.next });
  if (!res.ok) return { ok: false, error: res.message, field: res.field };
  return { ok: true, message: 'Password changed. You were signed out everywhere else.' };
}

/* ---------------------------------------------------------------- organization */

export async function renameOrgAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const parsed = z.object({ name: z.string().trim().min(2, 'Enter a name of at least 2 characters.').max(80, 'Use at most 80 characters.') }).safeParse({ name: str(fd, 'name') });
  if (!parsed.success) return first(parsed.error);
  const res = await updateOrgName({ orgId: a.s.org.id, userId: a.s.user.id, name: parsed.data.name });
  if (!res.ok) return { ok: false, error: res.message, field: res.field };
  refresh();
  return { ok: true, message: 'Saved.' };
}

export async function updateBrandingAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  const parsed = z.object({
    displayName: z.string().trim().max(80, 'Use at most 80 characters.'),
    accentColor: z.string().trim().max(9).refine((v) => v === '' || /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v), 'Use a colour like #1a7f5a.'),
    reportFooter: z.string().trim().max(200, 'Use at most 200 characters.'),
  }).safeParse({ displayName: str(fd, 'displayName'), accentColor: str(fd, 'accentColor'), reportFooter: str(fd, 'reportFooter') });
  if (!parsed.success) return first(parsed.error);
  const res = await updateBranding({ orgId: a.s.org.id, userId: a.s.user.id, ...parsed.data });
  if (!res.ok) return { ok: false, error: res.message, field: res.field };
  refresh();
  return { ok: true, message: 'Branding saved. Shared reports use it from now on.' };
}

export async function uploadLogoAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('admin');
  if ('error' in a) return a.error;
  if (str(fd, 'remove')) {
    const res = await setOrgLogo({ orgId: a.s.org.id, userId: a.s.user.id, data: null });
    if (!res.ok) return { ok: false, error: res.message };
    refresh();
    return { ok: true, message: 'Logo removed.' };
  }
  const file = fd.get('logo');
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: 'Choose a PNG or JPEG file.', field: 'logo' };
  if (file.size > LOGO_MAX_BYTES) return { ok: false, error: 'The logo must be 512 KB or smaller.', field: 'logo' };
  const data = new Uint8Array(await file.arrayBuffer());
  const res = await setOrgLogo({ orgId: a.s.org.id, userId: a.s.user.id, data });
  if (!res.ok) return { ok: false, error: res.message, field: res.field };
  refresh();
  return { ok: true, message: 'Logo saved.' };
}

/* ---------------------------------------------------------------- members */

export async function createInviteAction(_p: ActionState<{ link: string; expiresAt: string }>, fd: FormData): Promise<ActionState<{ link: string; expiresAt: string }>> {
  const a = await actor('owner');
  if ('error' in a) return a.error;
  const parsed = z.object({ role: z.enum(['admin', 'member', 'viewer'], { message: 'Choose admin, member or viewer.' }), note: z.string().trim().max(120, 'Use at most 120 characters.') })
    .safeParse({ role: str(fd, 'role'), note: str(fd, 'note') });
  if (!parsed.success) return first(parsed.error);
  const res = await createInvitation({ orgId: a.s.org.id, userId: a.s.user.id, role: parsed.data.role, note: parsed.data.note || null });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return { ok: true, message: 'Invitation link created. Copy it now: it is shown only once.', data: { link: `${appUrl}/invite/${res.token}`, expiresAt: res.expiresAt.toISOString() } };
}

export async function revokeInviteAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('owner');
  if ('error' in a) return a.error;
  const res = await revokeInvitation({ orgId: a.s.org.id, userId: a.s.user.id, invitationId: str(fd, 'invitationId') });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: 'Invitation revoked.' };
}

export async function changeRoleAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('owner');
  if ('error' in a) return a.error;
  const parsed = z.object({ memberId: z.string().uuid('That person is not a member.'), role: z.enum(['owner', 'admin', 'member', 'viewer']) }).safeParse({ memberId: str(fd, 'memberId'), role: str(fd, 'role') });
  if (!parsed.success) return first(parsed.error);
  const res = await changeMemberRole({ orgId: a.s.org.id, userId: a.s.user.id, ...parsed.data });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  return { ok: true, message: 'Role changed.' };
}

export async function removeMemberAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireOrg('viewer');
  const memberId = str(fd, 'memberId');
  const self = memberId === s.user.id;
  if (!self && !hasRole(s.org.role, 'owner')) return { ok: false, error: 'Only an owner can remove members.' };
  const res = await removeMember({ orgId: s.org.id, userId: s.user.id, memberId });
  if (!res.ok) return { ok: false, error: res.message };
  refresh();
  if (res.self) redirect('/app');
  return { ok: true, message: 'Removed from the organization.' };
}

/* ---------------------------------------------------------------- deletion */

export async function deleteOrgAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const a = await actor('owner');
  if ('error' in a) return a.error;
  if (str(fd, 'confirm').trim() !== a.s.org.name.trim()) return { ok: false, error: `Type the organization's name exactly ("${a.s.org.name}") to confirm.`, field: 'confirm' };
  const res = await deleteOrganization(a.s.org.id, { actorUserId: a.s.user.id });
  if (!res.ok) return { ok: false, error: res.message };
  revalidatePath('/', 'layout');
  redirect(a.s.orgs.length > 1 ? '/app' : '/onboarding');
}

export async function deleteAccountAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (str(fd, 'confirm').trim().toLowerCase() !== 'delete my account') return { ok: false, error: 'Type "delete my account" to confirm.', field: 'confirm' };
  const pw = await confirmPassword(s.user.id, str(fd, 'password'));
  if (!pw.ok) return { ok: false, error: pw.message, field: 'password' };
  const res = await deleteUserAccount(s.user.id);
  if (!res.ok) return { ok: false, error: res.message };
  await signOut();
  redirect('/?account=deleted');
}
