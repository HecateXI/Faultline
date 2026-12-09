'use client';
import Link from 'next/link';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/form';
import { postJson } from './post-json';

type Errors = Partial<Record<'hostname' | 'email', string>>;
type Status = { s: 'idle' } | { s: 'pending' } | { s: 'error'; message: string } | { s: 'sent'; message: string; host: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const control = 'h-11 text-base sm:h-10 sm:text-sm';

/** "https://www.Example.com/x" -> "www.example.com". The server normalises again; this is only for feedback. */
function hostOf(raw: string): string | null {
  const host = raw.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) ? host : null;
}

export function OptOutForm() {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ s: 'idle' });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.s === 'pending') return;
    const fd = new FormData(e.currentTarget);
    const hostname = String(fd.get('hostname') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const reason = String(fd.get('reason') ?? '').trim();
    const host = hostOf(hostname);
    const next: Errors = {};
    if (!host) next.hostname = 'Enter the domain name of the website, for example example.com.';
    if (!EMAIL.test(email)) next.email = 'Enter an email address where we can confirm the opt-out.';
    setErrors(next);
    if (Object.keys(next).length) {
      formRef.current?.querySelector<HTMLElement>(`[name="${next.hostname ? 'hostname' : 'email'}"]`)?.focus();
      return;
    }
    setStatus({ s: 'pending' });
    const res = await postJson<{ ok: true; message?: string }>('/api/optout', { hostname, email, reason: reason || undefined });
    if (res.ok) {
      setStatus({ s: 'sent', message: res.data.message ?? 'We have received your request.', host: host! });
      requestAnimationFrame(() => doneRef.current?.focus());
    } else {
      setStatus({ s: 'error', message: res.message });
      if (res.code === 'invalid_request') setErrors({ hostname: res.message });
    }
  }

  if (status.s === 'sent') {
    return (
      <div className="animate-rise rounded-lg border border-line bg-surface p-6" role="status">
        <span className="flex size-8 items-center justify-center rounded-md border border-pass/30 bg-pass-soft text-pass-ink"><Check size={16} strokeWidth={1.75} aria-hidden="true" /></span>
        <h3 ref={doneRef} tabIndex={-1} className="mt-4 text-lg font-semibold tracking-[-0.02em] text-ink outline-none">Request received for <span className="mono text-md">{status.host}</span></h3>
        <p className="mt-2 text-[0.9375rem] leading-6 text-ink-2">{status.message}</p>
        <p className="mt-3 text-sm leading-6 text-ink-3">For an immediate effect, add the robots.txt lines above as well.</p>
      </div>
    );
  }

  const pending = status.s === 'pending';
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={pending || undefined} className="rounded-lg border border-line bg-surface" aria-labelledby={`${id}-title`}>
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <h3 id={`${id}-title`} className="text-sm font-semibold text-ink">Opt-out request</h3>
        <p className="text-xs text-ink-3">Applies to the domain and its subdomains once confirmed.</p>
      </div>
      <div className="grid gap-5 p-4 sm:p-5">
        <Field label="Website domain" htmlFor={`${id}-host`} error={errors.hostname} hint="For example example.com. Subdomains are included.">
          <Input id={`${id}-host`} name="hostname" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={300} placeholder="example.com" aria-invalid={!!errors.hostname || undefined} className={`mono ${control}`} />
        </Field>
        <Field label="Your email" htmlFor={`${id}-email`} error={errors.email} hint="Used once, to confirm the opt-out. An address on the same domain helps us confirm faster.">
          <Input id={`${id}-email`} name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} aria-invalid={!!errors.email || undefined} className={control} />
        </Field>
        <Field label="Anything to add? (optional)" htmlFor={`${id}-reason`}>
          <Textarea id={`${id}-reason`} name="reason" rows={3} maxLength={2000} className="text-base sm:text-sm" />
        </Field>
      </div>
      <div className="flex flex-col gap-3 border-t border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="min-h-5 text-sm leading-5">
          {status.s === 'error'
            ? <p role="alert" className="text-critical-ink">{status.message}</p>
            : <p className="text-ink-3">Reviewed by hand. See the <Link href="/privacy" className="text-accent-ink underline underline-offset-4">privacy notice (draft)</Link>.</p>}
        </div>
        <Button type="submit" size="lg" loading={pending} className="h-11 shrink-0 sm:h-10">{pending ? 'Sending…' : 'Send opt-out request'}</Button>
      </div>
    </form>
  );
}
