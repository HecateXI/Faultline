import Link from 'next/link';
import type { Metadata } from 'next';
import { DangerForm } from '@/components/app/settings/forms';
import { BRAND } from '@/lib/brand';
import { requireSession } from '@/server/auth';
import { deleteAccountAction } from '../../app/settings/actions';

export const metadata: Metadata = { title: 'Your account' };

/**
 * Account deletion for people without an organization (never finished onboarding, or deleted their last
 * organization). Members of an organization delete their account from Settings, Data and privacy.
 */
export default async function AccountPage() {
  const s = await requireSession();
  return (
    <div className="mx-auto max-w-content px-4 pt-8 pb-20 sm:px-8 lg:pt-16">
      <div className="onb-card mx-auto max-w-2xl rounded-2xl px-5 py-7 sm:px-9 sm:py-9">
        <h1 className="display-s text-ink">Your account</h1>
        <p className="mt-3 text-base text-ink-2">Signed in as <span className="font-[560] text-ink">{s.user.email}</span>{s.orgs.length ? `, member of ${s.orgs.length} ${s.orgs.length === 1 ? 'organization' : 'organizations'}` : ', not a member of any organization'}.</p>
        <section aria-labelledby="del-h" className="mt-9 border-t border-line pt-6">
          <h2 id="del-h" className="text-sm font-[600] text-ink">Delete your account</h2>
          <p className="mt-1 mb-5 max-w-[60ch] text-sm text-ink-2">
            Removes your sign-in and your memberships. Organizations where you are the only member are deleted with it.
            If you are the only owner of an organization that has other members, make someone else an owner first.
            {' '}{BRAND.name} keeps no copy after deletion, except the anonymous record that a deletion happened.
          </p>
          <DangerForm action={deleteAccountAction} phrase="delete my account" prompt="Type “delete my account” to confirm" button="Delete my account" password />
        </section>
        <p className="mt-8 text-sm text-ink-3"><Link href={s.org ? '/app' : '/onboarding'} className="link">{s.org ? 'Back to the workspace' : 'Back to setting up'}</Link></p>
      </div>
    </div>
  );
}
