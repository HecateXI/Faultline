import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInForm } from '@/components/app/auth/forms';
import { getSession } from '@/server/auth';
import { signInAction } from '../actions';

export const metadata: Metadata = { title: 'Sign in' };

const safe = (v: unknown) => (typeof v === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-?=&.%]*$/.test(v) ? v : null);

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safe(sp.next);
  if (await getSession()) redirect(next ?? '/app');
  return (
    <>
      <h1 className="display-s text-ink">Sign in</h1>
      <p className="mt-2 mb-8 text-base text-ink-2">Welcome back. Your sites, issues and reports are where you left them.</p>
      <SignInForm action={signInAction} next={next} />
      <p className="mt-8 border-t border-line pt-5 text-sm text-ink-2">
        New here? <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'} className="link">Create an account</Link>
      </p>
    </>
  );
}
