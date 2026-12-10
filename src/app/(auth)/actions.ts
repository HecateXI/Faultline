'use server';
/**
 * Sign in, sign up, sign out and accepting an invitation. Validation with zod; the auth service
 * (src/server/auth.ts) owns sessions, hashing and rate limits and returns plain-language AuthError messages.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionState } from '@/components/app/action-state';
import { acceptInvitation } from '@/server/queries/members';
import { activateOrg } from '@/server/queries/account';
import { AuthError, getSession, signIn, signOut, signUp } from '@/server/auth';

/** Only same-site paths may be used as a post-login destination (no open redirects). */
function safeNext(v: FormDataEntryValue | null, fallback: string): string {
  const s = typeof v === 'string' ? v : '';
  return /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(s) && !s.startsWith('/\\') ? s : fallback;
}

const signInSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email address.').max(254).email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(200),
});

export async function signInAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({ email: fd.get('email'), password: fd.get('password') });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  try {
    await signIn(parsed.data);
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.message };
    console.error('[auth] sign-in failed', e);
    return { ok: false, error: 'Something went wrong on our side. Please try again.' };
  }
  redirect(safeNext(fd.get('next'), '/app'));
}

const signUpSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(120, 'Use at most 120 characters.'),
  email: z.string().trim().min(1, 'Enter your email address.').max(254).email('Enter a valid email address.'),
  password: z.string().min(10, 'Use at least 10 characters.').max(200, 'Password is too long.'),
  terms: z.literal('on', { message: 'Please accept the terms and the privacy policy.' }),
});

export async function signUpAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password'), terms: fd.get('terms') ?? undefined });
  if (!parsed.success) { const i = parsed.error.issues[0]; return { ok: false, error: i.message, field: String(i.path[0]) }; }
  try {
    await signUp({ name: parsed.data.name, email: parsed.data.email, password: parsed.data.password });
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.message, field: e.code === 'email_taken' ? 'email' : e.code === 'weak_password' ? 'password' : undefined };
    console.error('[auth] sign-up failed', e);
    return { ok: false, error: 'Something went wrong on our side. Please try again.' };
  }
  redirect(safeNext(fd.get('next'), '/onboarding'));
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect('/login');
}

export async function acceptInviteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const session = await getSession();
  const token = String(fd.get('token') ?? '');
  if (!session) redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  const res = await acceptInvitation({ token, userId: session.user.id });
  if (!res.ok) return { ok: false, error: res.message };
  await activateOrg({ sessionId: session.sessionId, userId: session.user.id, orgId: res.orgId });
  redirect('/app');
}
