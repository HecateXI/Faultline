import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignUpForm } from '@/components/app/auth/forms';
import { PLANS } from '@/lib/plans';
import { getSession } from '@/server/auth';
import { signUpAction } from '../actions';

export const metadata: Metadata = { title: 'Create an account' };

const safe = (v: unknown) => (typeof v === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(v) ? v : null);

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safe(sp.next);
  if (await getSession()) redirect(next ?? '/app');
  const free = PLANS.free;
  const planNote = `Accounts start on the ${free.name} plan: ${free.maxSites} ${free.maxSites === 1 ? 'site' : 'sites'} and ${free.scansPerMonth} scans a month, no card needed. Paid plans are activated by hand during early access.`;
  return (
    <>
      <h1 className="display-s text-ink">Create your account</h1>
      <p className="mt-2 mb-8 text-base text-ink-2">Add your website, run a first scan, and see what a customer would run into.</p>
      <SignUpForm action={signUpAction} next={next} planNote={planNote} />
      <p className="mt-8 border-t border-line pt-5 text-sm text-ink-2">
        Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="link">Sign in</Link>
      </p>
    </>
  );
}
