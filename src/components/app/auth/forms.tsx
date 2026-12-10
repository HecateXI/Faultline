'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, inputClass } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { fieldError, FormMessage, useKeptForm } from '../action-form';

/** Auth inputs: 44 px tall and 16 px text (no zoom on iOS). */
export const authInput = cn(inputClass, 'h-11 px-3 text-md');

export function SignInForm({ action, next }: { action: FormAction; next: string | null }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const kept = useKeptForm(state);
  const general = state && !state.ok && !state.field ? state : null;
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} action={formAction} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Email" htmlFor="email" error={fieldError(state, 'email')}>
        <input id="email" name="email" type="email" autoComplete="email" required className={authInput} aria-invalid={!!fieldError(state, 'email') || undefined} />
      </Field>
      <Field label="Password" htmlFor="password" error={fieldError(state, 'password')}>
        <PasswordInput id="password" name="password" autoComplete="current-password" invalid={!!fieldError(state, 'password')} />
      </Field>
      <div className="pt-1">
        <Button type="submit" size="lg" className="h-11 w-full" loading={pending}>{pending ? 'Signing in…' : 'Sign in'}</Button>
        <FormMessage state={general} />
      </div>
      <p className="text-xs leading-5 text-ink-3">
        Forgot your password? Password reset by email is not available yet. <Link href="/contact" className="link">Email us via the contact page</Link> and we will reset it by hand.
      </p>
    </form>
  );
}

export function SignUpForm({ action, next, planNote }: { action: FormAction; next: string | null; planNote: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const kept = useKeptForm(state);
  const general = state && !state.ok && !state.field ? state : null;
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} action={formAction} className="space-y-5" noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Your name" htmlFor="name" error={fieldError(state, 'name')}>
        <input id="name" name="name" autoComplete="name" required maxLength={120} className={authInput} aria-invalid={!!fieldError(state, 'name') || undefined} />
      </Field>
      <Field label="Work email" htmlFor="email" error={fieldError(state, 'email')}>
        <input id="email" name="email" type="email" autoComplete="email" required className={authInput} aria-invalid={!!fieldError(state, 'email') || undefined} />
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 10 characters. A short sentence is easy to remember." error={fieldError(state, 'password')}>
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={10} invalid={!!fieldError(state, 'password')} />
      </Field>
      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-ink-2">
          <input type="checkbox" name="terms" required className="mt-0.5 size-[18px] shrink-0 accent-[var(--accent-text)]" aria-invalid={!!fieldError(state, 'terms') || undefined} />
          <span>I agree to the <Link href="/terms" className="link">terms</Link> and the <Link href="/privacy" className="link">privacy policy</Link>.</span>
        </label>
        {fieldError(state, 'terms') && <p role="alert" className="mt-1 text-xs text-critical-ink">{fieldError(state, 'terms')}</p>}
      </div>
      <div className="pt-1">
        <Button type="submit" size="lg" className="h-11 w-full" loading={pending}>{pending ? 'Creating your account…' : 'Create account'}</Button>
        <FormMessage state={general} />
      </div>
      <p className="text-xs leading-5 text-ink-3">{planNote}</p>
    </form>
  );
}

function PasswordInput({ id, name, autoComplete, minLength, invalid }: { id: string; name: string; autoComplete: string; minLength?: number; invalid?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        id={id} name={name} type={shown ? 'text' : 'password'} autoComplete={autoComplete} required minLength={minLength} maxLength={200}
        className={cn(authInput, 'pr-16')} aria-invalid={invalid || undefined}
      />
      <button
        type="button" onClick={() => setShown((v) => !v)} aria-pressed={shown} aria-controls={id}
        className="absolute inset-y-0 right-0 inline-flex w-16 items-center justify-center rounded-r-md text-xs font-[560] text-ink-2 hover:text-ink"
      >
        {shown ? 'Hide' : 'Show'}<span className="sr-only"> password</span>
      </button>
    </div>
  );
}
