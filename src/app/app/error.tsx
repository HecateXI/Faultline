'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { IconWarning } from '@/components/icons';
import { Button, buttonClass } from '@/components/ui/button';

/** Error boundary for the workspace: the shell stays, the page says what happened and offers a retry. */
export default function AppError({ error, retry, reset }: { error: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const digest = error && typeof error === 'object' && 'digest' in error ? String((error as { digest?: unknown }).digest ?? '') : '';
  const forbidden = error instanceof Error && /permission/i.test(error.message);
  return (
    <div className="max-w-xl py-10" role="alert">
      <IconWarning size={20} className="text-medium" />
      <h1 className="title mt-4 text-2xl text-ink">{forbidden ? 'You do not have access to this' : 'This page could not be loaded'}</h1>
      <p className="mt-2 text-base text-ink-2">
        {forbidden ? 'Your role in this organization does not allow it. Ask an owner if you need access.' : 'Something went wrong on our side. Your data is safe; trying again usually helps.'}
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={() => (retry ?? reset ?? (() => window.location.reload()))()}>Try again</Button>
        <Link href="/app" className={buttonClass('secondary')}>Go to the overview</Link>
      </div>
      {digest && <p className="diag mt-6 text-ink-3">Reference {digest}</p>}
    </div>
  );
}
