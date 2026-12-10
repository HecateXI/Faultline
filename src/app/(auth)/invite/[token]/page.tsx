import type { Metadata } from 'next';
import { ActionForm, SubmitButton } from '@/components/app/action-form';
import { ROLE_HINT, ROLE_LABEL } from '@/components/app/format';
import { ButtonLink } from '@/components/ui/button';
import { formatDate } from '@/components/report/format';
import { getSession } from '@/server/auth';
import { resolveInvitation } from '@/server/queries/members';
import { acceptInviteAction } from '../../actions';

export const metadata: Metadata = { title: 'Invitation', referrer: 'no-referrer' };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, session] = await Promise.all([resolveInvitation(token), getSession()]);
  if (!invite) {
    return (
      <>
        <h1 className="display-s text-ink">This invitation is not valid</h1>
        <p className="mt-3 text-base text-ink-2">The link may have expired, been used already or been revoked. Ask the person who invited you for a new link.</p>
        <div className="mt-8"><ButtonLink href={session ? '/app' : '/login'} variant="secondary" size="lg">{session ? 'Go to your workspace' : 'Sign in'}</ButtonLink></div>
      </>
    );
  }
  const already = session?.orgs.some((o) => o.id === invite.orgId);
  const here = `/invite/${token}`;
  return (
    <>
      <p className="text-sm text-ink-3">You have been invited to join</p>
      <h1 className="display-s mt-1 break-words text-ink">{invite.orgName}</h1>
      <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
        <div className="flex justify-between gap-4 py-3"><dt className="text-ink-3">Role</dt><dd className="text-right"><span className="font-[560] text-ink">{ROLE_LABEL[invite.role]}</span><br /><span className="text-xs text-ink-3">{ROLE_HINT[invite.role]}</span></dd></div>
        <div className="flex justify-between gap-4 py-3"><dt className="text-ink-3">Link valid until</dt><dd className="text-ink">{formatDate(invite.expiresAt)}</dd></div>
      </dl>
      <div className="mt-8">
        {already ? (
          <ButtonLink href="/app" size="lg" className="h-11 w-full">You are already a member. Open the workspace</ButtonLink>
        ) : session ? (
          <ActionForm action={acceptInviteAction}>
            <input type="hidden" name="token" value={token} />
            <p className="mb-4 text-sm text-ink-2">Signed in as <span className="font-[560] text-ink">{session.user.email}</span>.</p>
            <SubmitButton size="lg" className="h-11 w-full" pendingLabel="Joining…">Join {invite.orgName}</SubmitButton>
          </ActionForm>
        ) : (
          <div className="space-y-3">
            <ButtonLink href={`/signup?next=${encodeURIComponent(here)}`} size="lg" className="h-11 w-full">Create an account to join</ButtonLink>
            <ButtonLink href={`/login?next=${encodeURIComponent(here)}`} variant="secondary" size="lg" className="h-11 w-full">I already have an account</ButtonLink>
          </div>
        )}
      </div>
      <p className="mt-6 text-xs text-ink-3">Not expecting this? You can ignore it; nothing happens unless you join.</p>
    </>
  );
}
