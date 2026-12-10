'use server';
/** Onboarding: create the organization, add the first site, start the first scan. */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionState } from '@/components/app/action-state';
import { createOrganization, hasRole, requireOrg, requireSession } from '@/server/auth';
import { activateOrg } from '@/server/queries/account';
import { createSiteScan } from '@/server/scans/service';
import { createSite } from '@/server/sites/service';

const orgSchema = z.object({
  name: z.string().trim().min(2, 'Enter a name of at least 2 characters.').max(80, 'Use at most 80 characters.'),
  kind: z.enum(['business', 'agency'], { message: 'Choose who the workspace is for.' }),
});

export async function createOrgAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const parsed = orgSchema.safeParse({ name: fd.get('name'), kind: fd.get('kind') });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  let orgId: string;
  try {
    orgId = await createOrganization(s.user.id, parsed.data);
  } catch (e) {
    console.error('[onboarding] create org failed', e);
    return { ok: false, error: 'The organization could not be created. Please try again.' };
  }
  await activateOrg({ sessionId: s.sessionId, userId: s.user.id, orgId });
  revalidatePath('/', 'layout');
  redirect('/onboarding');
}

const siteSchema = z.object({
  url: z.string().trim().min(1, 'Enter the address of your website.').max(2048),
  name: z.string().trim().max(120).optional(),
  clientName: z.string().trim().max(120).optional(),
});

export async function addFirstSiteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireOrg('viewer');
  if (!hasRole(s.org.role, 'admin')) return { ok: false, error: 'Only admins and owners can add sites.' };
  const parsed = siteSchema.safeParse({ url: fd.get('url'), name: fd.get('name') || undefined, clientName: fd.get('clientName') || undefined });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  const res = await createSite({ orgId: s.org.id, userId: s.user.id, url: parsed.data.url, name: parsed.data.name, clientName: parsed.data.clientName });
  if (!res.ok) return { ok: false, error: res.message, field: res.code === 'invalid_url' || res.code === 'forbidden_target' || res.code === 'duplicate' ? 'url' : undefined };
  redirect(`/onboarding?site=${res.siteId}`);
}

export async function startFirstScanAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireOrg('viewer');
  if (!hasRole(s.org.role, 'member')) return { ok: false, error: 'You do not have permission to start scans.' };
  const siteId = String(fd.get('siteId') ?? '');
  const res = await createSiteScan({ orgId: s.org.id, userId: s.user.id, siteId, origin: 'dashboard' });
  if (!res.ok && res.code !== 'already_running') return { ok: false, error: res.message };
  revalidatePath('/app', 'layout');
  redirect(`/app/sites/${siteId}`);
}
