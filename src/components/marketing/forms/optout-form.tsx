'use client';

import Link from 'next/link';
import { useId, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { postJson } from '../post-json';
import { area, control, describedBy, EMAIL_RE, FieldRow, SentState } from './form-kit';

type Field = 'hostname' | 'email' | 'reason';
type Errors = Partial<Record<Field, string>>;
type Status = { s: 'idle' } | { s: 'pending' } | { s: 'error'; message: string } | { s: 'sent'; message: string; host: string };

/** "https://www.Example.com/x" -> "www.example.com". The server normalises again; this is only for feedback. */
function hostOf(raw: string): string | null {
  const host = raw.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) && host.length <= 253 ? host : null;
}

function validate(f: Field, v: string): string | undefined {
  if (f === 'hostname') return hostOf(v) ? undefined : 'Enter the domain name of the website, for example example.com.';
  if (f === 'email') return EMAIL_RE.test(v.trim()) && v.trim().length <= 254 ? undefined : 'Enter an email address where we can confirm the opt-out.';
  return v.length > 2000 ? 'Keep this under 2,000 characters.' : undefined;
}

/** Opt-out request: POST /api/optout. Requests are reviewed by hand before they take effect (docs/API.md). */
export function OptOutForm() {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ s: 'idle' });

  const onBlur = (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Read the event now: React clears currentTarget before a functional state update runs.
    const f = e.currentTarget.name as Field;
    const v = e.currentTarget.value;
    if (!v.trim() && !errors[f]) return;
    // Blur only adds errors; fixed values clear on change (see onChange), so nothing moves as focus leaves.
    const msg = validate(f, v);
    if (msg) setErrors((p) => ({ ...p, [f]: msg }));
  };

  /* While typing, an error that has been fixed disappears at once. Waiting for blur would move the layout
     under the pointer on the way to the submit button and swallow the click. New errors still wait for blur. */
  const onChange = (e: ChangeEvent<HTMLFormElement>) => {
    const t = e.target as unknown as HTMLInputElement;
    const f = t.name as Field;
    if (!errors[f] || validate(f, t.value)) return;
    setErrors((prev) => ({ ...prev, [f]: undefined }));
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.s === 'pending') return;
    const fd = new FormData(e.currentTarget);
    const hostname = String(fd.get('hostname') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const reason = String(fd.get('reason') ?? '').trim();
    const next: Errors = { hostname: validate('hostname', hostname), email: validate('email', email), reason: validate('reason', reason) };
    setErrors(next);
    const first = (['hostname', 'email', 'reason'] as Field[]).find((f) => next[f]);
    if (first) { formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }
    setStatus({ s: 'pending' });
    const res = await postJson<{ ok: true; message?: string }>('/api/optout', { hostname, email, reason: reason || undefined });
    if (res.ok) {
      setStatus({ s: 'sent', message: res.data.message ?? 'We have received your request.', host: hostOf(hostname)! });
      requestAnimationFrame(() => doneRef.current?.focus());
    } else {
      setStatus({ s: 'error', message: res.message });
      if (res.status === 400) { setErrors({ hostname: res.message }); formRef.current?.querySelector<HTMLElement>('[name="hostname"]')?.focus(); }
    }
  }

  if (status.s === 'sent') {
    return (
      <SentState headingRef={doneRef} title="Request received.">
        <p>For <span className="font-[600] text-ink">{status.host}</span>. {status.message}</p>
        <p className="mt-3 text-sm leading-6 text-ink-3">For an immediate effect, add the robots.txt lines above as well.</p>
      </SentState>
    );
  }

  const pending = status.s === 'pending';
  return (
    <form ref={formRef} method="post" onSubmit={onSubmit} onChange={onChange} noValidate aria-busy={pending || undefined}>
      <div className="grid grid-cols-1 gap-6">
        <FieldRow id={`${id}-host`} label="Website domain" hint="For example example.com. Subdomains are included once confirmed." error={errors.hostname}>
          <input id={`${id}-host`} name="hostname" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={300} placeholder="example.com" onBlur={onBlur}
            aria-invalid={!!errors.hostname || undefined} aria-describedby={describedBy(`${id}-host`, true, !!errors.hostname)} className={cn(control, 'mono')} />
        </FieldRow>
        <FieldRow id={`${id}-email`} label="Your email" hint="Used once, to confirm the opt-out. An address on the same domain helps us confirm faster." error={errors.email}>
          <input id={`${id}-email`} name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} onBlur={onBlur}
            aria-invalid={!!errors.email || undefined} aria-describedby={describedBy(`${id}-email`, true, !!errors.email)} className={control} />
        </FieldRow>
        <FieldRow id={`${id}-reason`} label="Anything to add?" optional error={errors.reason}>
          <textarea id={`${id}-reason`} name="reason" rows={3} maxLength={2000} onBlur={onBlur}
            aria-invalid={!!errors.reason || undefined} aria-describedby={describedBy(`${id}-reason`, false, !!errors.reason)} className={cn(area, 'min-h-28')} />
        </FieldRow>
      </div>
      <div className="mt-8 flex flex-col-reverse gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-5 text-sm leading-6" aria-live="polite">
          <noscript><p className="mb-1 font-[600] text-ink">Sending this form needs JavaScript, which is switched off in this browser. Blocking the scanner in robots.txt works without it.</p></noscript>
          {status.s === 'error'
            ? <p role="alert" className="text-critical-ink">{status.message}</p>
            : pending ? <p className="text-ink-2">Sending…</p>
              : <p className="text-ink-3">Reviewed by hand. See the <Link href="/privacy" className="link">privacy notice (draft)</Link>.</p>}
        </div>
        <Button type="submit" variant="primary" size="xl" loading={pending} className="shrink-0">Send opt-out request</Button>
      </div>
    </form>
  );
}
