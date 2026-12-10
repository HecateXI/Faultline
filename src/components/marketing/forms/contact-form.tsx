'use client';

import Link from 'next/link';
import { useId, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { postJson } from '../post-json';
import { area, control, describedBy, EMAIL_RE, FieldRow, Honeypot, SentState } from './form-kit';
import s from './forms.module.css';

export type ContactKind = 'contact' | 'demo';
export interface PlanOption { id: string; label: string }

type Field = 'name' | 'email' | 'company' | 'message';
type Errors = Partial<Record<Field, string>>;
type Status = { s: 'idle' } | { s: 'pending' } | { s: 'error'; message: string } | { s: 'sent'; message: string; email: string };

/** Mirrors the API's limits (docs/API.md, POST /api/contact) so most mistakes are caught before sending. */
function validate(field: Field, value: string, kind: ContactKind): string | undefined {
  const v = value.trim();
  switch (field) {
    case 'name': return !v ? 'Enter your name.' : v.length > 120 ? 'Keep the name under 120 characters.' : undefined;
    case 'email': return !EMAIL_RE.test(v) ? 'Enter an email address we can reply to, like you@company.com.' : v.length > 254 ? 'That email address is too long.' : undefined;
    case 'company': return v.length > 160 ? 'Keep this under 160 characters.' : undefined;
    case 'message':
      if (kind === 'contact' && v.length < 5) return 'Write a short message, at least a few words.';
      return v.length > 4500 ? 'Keep the message under 4,500 characters.' : undefined;
  }
}

/**
 * Contact and early-access form. POSTs to /api/contact with a honeypot. Fields validate when you leave them
 * and again on submit (focus moves to the first problem). The chosen plan travels inside the message text,
 * because the API has no plan field.
 */
export function ContactForm({ initialKind, initialPlan, plans }: { initialKind: ContactKind; initialPlan: string | null; plans: PlanOption[] }) {
  const id = useId();
  const [kind, setKind] = useState<ContactKind>(initialKind);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ s: 'idle' });
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const demo = kind === 'demo';

  const onBlur = (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const f = e.currentTarget.name as Field;
    const v = e.currentTarget.value;
    // only complain about an empty field after the person typed into it or tried to send
    if (!v.trim() && !errors[f]) return;
    // Blur only adds errors; fixed values clear on change (see onChange), so nothing moves as focus leaves.
    const msg = validate(f, v, kind);
    if (msg) setErrors((prev) => ({ ...prev, [f]: msg }));
  };

  /* While typing, an error that has been fixed disappears at once. Waiting for blur would move the layout
     under the pointer on the way to the submit button and swallow the click. New errors still wait for blur. */
  const onChange = (e: ChangeEvent<HTMLFormElement>) => {
    const t = e.target as unknown as HTMLInputElement;
    const f = t.name as Field;
    if (!errors[f] || validate(f, t.value, kind)) return;
    setErrors((prev) => ({ ...prev, [f]: undefined }));
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.s === 'pending') return;
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? '').trim();
    const values: Record<Field, string> = { name: v('name'), email: v('email'), company: v('company'), message: v('message') };
    const next: Errors = {};
    (Object.keys(values) as Field[]).forEach((f) => { const m = validate(f, values[f], kind); if (m) next[f] = m; });
    setErrors(next);
    const first = (['name', 'email', 'company', 'message'] as Field[]).find((f) => next[f]);
    if (first) { formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(); return; }

    const plan = plans.find((p) => p.id === v('plan'));
    const body = demo
      ? [values.message || 'I would like a demo or early access.', '', `Plan: ${plan?.label ?? 'not sure yet'}`].join('\n')
      : values.message;

    setStatus({ s: 'pending' });
    const res = await postJson<{ ok: true; message?: string }>('/api/contact', {
      kind, name: values.name, email: values.email, company: values.company || undefined, message: body.slice(0, 5000), website: v('website'),
    });
    if (res.ok) {
      setStatus({ s: 'sent', message: res.data.message ?? 'We have received your message.', email: values.email });
      requestAnimationFrame(() => doneRef.current?.focus());
    } else {
      setStatus({ s: 'error', message: res.message });
    }
  }

  if (status.s === 'sent') {
    return (
      <SentState headingRef={doneRef} title={demo ? 'Request received.' : 'Message received.'}>
        <p>{status.message} A person reads it and replies by email to <span className="font-[600] text-ink">{status.email}</span>.</p>
        {demo && <p className="mt-3 text-sm leading-6 text-ink-3">Paid plans are switched on by hand during early access, so the reply is where we agree the details.</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="button" variant="secondary" size="lg" onClick={() => { setStatus({ s: 'idle' }); setErrors({}); }}>Write another message</Button>
          <Link href="/" className="inline-flex min-h-11 items-center text-sm font-[560] text-ink-2 underline-offset-4 hover:text-ink hover:underline">Back to the home page</Link>
        </div>
      </SentState>
    );
  }

  const pending = status.s === 'pending';
  const err = (f: Field) => errors[f];
  return (
    <form ref={formRef} method="post" onSubmit={onSubmit} onChange={onChange} noValidate aria-busy={pending || undefined} className="relative">
      <Honeypot />
      <fieldset>
        <legend className="text-sm font-[600] text-ink">What is this about?</legend>
        <div className={cn(s.kinds, 'mt-2')}>
          {([['contact', 'A question', 'Reports, the scanner, a fix'], ['demo', 'Demo or early access', 'A paid plan, switched on by hand']] as const).map(([k, title, hint]) => (
            <label key={k} className={s.kind}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setErrors((e) => ({ ...e, message: undefined })); }} className="sr-only" />
              <span className={s.kindTitle}>{title}</span>
              <span className={s.kindHint}>{hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <FieldRow id={`${id}-name`} label="Your name" error={err('name')}>
          <input id={`${id}-name`} name="name" autoComplete="name" maxLength={120} onBlur={onBlur} aria-invalid={!!err('name') || undefined} aria-describedby={describedBy(`${id}-name`, false, !!err('name'))} className={control} />
        </FieldRow>
        <FieldRow id={`${id}-email`} label="Email" error={err('email')}>
          <input id={`${id}-email`} name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} onBlur={onBlur} aria-invalid={!!err('email') || undefined} aria-describedby={describedBy(`${id}-email`, false, !!err('email'))} className={control} />
        </FieldRow>
        <FieldRow id={`${id}-company`} label="Business or website" optional error={err('company')} className="sm:col-span-2">
          <input id={`${id}-company`} name="company" autoComplete="organization" maxLength={160} onBlur={onBlur} aria-invalid={!!err('company') || undefined} aria-describedby={describedBy(`${id}-company`, false, !!err('company'))} className={control} />
        </FieldRow>
        {demo && (
          <FieldRow id={`${id}-plan`} label="Plan" hint="Introductory monthly prices, excluding VAT." className="sm:col-span-2">
            <select id={`${id}-plan`} name="plan" defaultValue={initialPlan ?? ''} aria-describedby={`${id}-plan-hint`} className={cn(control, 'appearance-none bg-no-repeat pr-10 [background-image:linear-gradient(45deg,transparent_50%,var(--text-3)_50%),linear-gradient(135deg,var(--text-3)_50%,transparent_50%)] [background-position:calc(100%-20px)_55%,calc(100%-15px)_55%] [background-size:5px_5px,5px_5px]')}>
              <option value="">Not sure yet</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </FieldRow>
        )}
        <FieldRow
          id={`${id}-message`}
          label={demo ? 'Anything we should know?' : 'Your message'}
          optional={demo}
          hint={demo ? 'How many sites, what they are built with, when a call would suit you.' : 'Found a security problem in this product? Say so in the first line and leave out exploit details until we reply.'}
          error={err('message')}
          className="sm:col-span-2"
        >
          <textarea id={`${id}-message`} name="message" rows={6} maxLength={4500} onBlur={onBlur} aria-invalid={!!err('message') || undefined} aria-describedby={describedBy(`${id}-message`, true, !!err('message'))} className={area} />
        </FieldRow>
      </div>

      <div className="mt-8 flex flex-col-reverse gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-h-5 text-sm leading-6" aria-live="polite">
          <noscript><p className="mb-1 font-[600] text-ink">Sending this form needs JavaScript, which is switched off in this browser.</p></noscript>
          {status.s === 'error'
            ? <p role="alert" className="text-critical-ink">{status.message}</p>
            : pending ? <p className="text-ink-2">Sending…</p>
              : <p className="text-ink-3">A person replies by email. See the <Link href="/privacy" className="link">privacy notice (draft)</Link>.</p>}
        </div>
        <Button type="submit" variant={demo ? 'accent' : 'primary'} size="xl" loading={pending} className="shrink-0">
          {demo ? 'Send request' : 'Send message'}
        </Button>
      </div>
    </form>
  );
}
