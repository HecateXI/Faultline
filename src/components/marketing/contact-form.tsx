'use client';
import Link from 'next/link';
import { useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import { postJson } from './post-json';

export type ContactKind = 'contact' | 'demo';
export interface PlanOption { id: string; label: string }

type Errors = Partial<Record<'name' | 'email' | 'message', string>>;
type Status = { s: 'idle' } | { s: 'pending' } | { s: 'error'; message: string } | { s: 'sent'; message: string; email: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const control = 'h-11 text-base sm:h-10 sm:text-sm';

export function ContactForm({ initialKind, initialPlan, plans }: { initialKind: ContactKind; initialPlan: string | null; plans: PlanOption[] }) {
  const id = useId();
  const [kind, setKind] = useState<ContactKind>(initialKind);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>({ s: 'idle' });
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);
  const demo = kind === 'demo';

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status.s === 'pending') return;
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? '').trim();
    const name = v('name'), email = v('email'), company = v('company'), message = v('message');
    const plan = v('plan'), time = v('time');

    const next: Errors = {};
    if (!name) next.name = 'Enter your name.';
    if (!EMAIL.test(email)) next.email = 'Enter an email address we can reply to, like you@company.com.';
    if (!demo && message.length < 5) next.message = 'Write a short message, at least a few words.';
    setErrors(next);
    if (Object.keys(next).length) {
      const first = (['name', 'email', 'message'] as const).find((k) => next[k]);
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }

    const planLabel = plans.find((p) => p.id === plan)?.label;
    const body = demo
      ? [message || 'I would like a demo or early access.', '', `Plan: ${planLabel ?? 'not sure yet'}`, time ? `Preferred time: ${time}` : null].filter((l) => l !== null).join('\n')
      : message;

    setStatus({ s: 'pending' });
    const res = await postJson<{ ok: true; message?: string }>('/api/contact', { kind, name, email, company: company || undefined, message: body.slice(0, 5000), website: v('website') });
    if (res.ok) {
      setStatus({ s: 'sent', message: res.data.message ?? 'We have received your message.', email });
      requestAnimationFrame(() => doneRef.current?.focus());
    } else {
      setStatus({ s: 'error', message: res.message });
    }
  }

  if (status.s === 'sent') {
    return (
      <div className="animate-rise rounded-lg border border-line bg-surface p-6 lg:p-8" role="status">
        <span className="flex size-8 items-center justify-center rounded-md border border-pass/30 bg-pass-soft text-pass-ink"><Check size={16} strokeWidth={1.75} aria-hidden="true" /></span>
        <h2 ref={doneRef} tabIndex={-1} className="mt-5 text-xl font-semibold tracking-[-0.02em] text-ink outline-none">{demo ? 'Request received.' : 'Message received.'}</h2>
        <p className="mt-2 max-w-[32rem] text-[0.9375rem] leading-6 text-ink-2">{status.message} A person reads every message and replies by email to <span className="mono text-sm text-ink">{status.email}</span>.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="lg" onClick={() => { setStatus({ s: 'idle' }); setErrors({}); }}>Send another message</Button>
          <Link href="/" className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink">Back to the home page<ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" /></Link>
        </div>
      </div>
    );
  }

  const pending = status.s === 'pending';
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={pending || undefined} className="rounded-lg border border-line bg-surface">
      <fieldset className="border-b border-line p-4 sm:px-6">
        <legend className="sr-only">What is this about?</legend>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-surface-2 p-1">
          {([['contact', 'A question'], ['demo', 'A demo or early access']] as const).map(([k, label]) => (
            <label key={k} className={cn(
              'relative flex h-10 cursor-pointer items-center justify-center rounded-sm px-2 text-center text-sm transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent',
              kind === k ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-2 hover:text-ink',
            )}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 p-4 sm:grid-cols-2 sm:p-6">
        <Field label="Your name" htmlFor={`${id}-name`} error={errors.name}>
          <Input id={`${id}-name`} name="name" autoComplete="name" maxLength={120} required aria-invalid={!!errors.name || undefined} className={control} />
        </Field>
        <Field label="Email" htmlFor={`${id}-email`} error={errors.email}>
          <Input id={`${id}-email`} name="email" type="email" autoComplete="email" inputMode="email" maxLength={254} required aria-invalid={!!errors.email || undefined} className={control} />
        </Field>
        <Field label="Company or website (optional)" htmlFor={`${id}-company`} className="sm:col-span-2">
          <Input id={`${id}-company`} name="company" autoComplete="organization" maxLength={160} className={control} />
        </Field>

        {demo && (
          <>
            <Field label="Plan you are interested in" htmlFor={`${id}-plan`} hint="Paid plans are switched on by hand during early access.">
              <Select id={`${id}-plan`} name="plan" defaultValue={initialPlan ?? ''} className={control}>
                <option value="">Not sure yet</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="When suits you for a call? (optional)" htmlFor={`${id}-time`} hint="Free text, for example “Tuesday afternoon, CET”. We reply to agree a time.">
              <Input id={`${id}-time`} name="time" maxLength={200} className={control} />
            </Field>
          </>
        )}

        <Field
          label={demo ? 'Anything we should know? (optional)' : 'Message'}
          htmlFor={`${id}-message`}
          error={errors.message}
          hint={demo ? 'How many sites, what they run on, what you would like to see.' : 'Please do not include passwords or other secrets.'}
          className="sm:col-span-2"
        >
          <Textarea id={`${id}-message`} name="message" rows={demo ? 4 : 6} maxLength={4500} required={!demo} aria-invalid={!!errors.message || undefined} className="min-h-28 text-base sm:text-sm" />
        </Field>

        {/* Honeypot: hidden from people and assistive technology; bots tend to fill it in. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor={`${id}-website`}>Leave this field empty</label>
          <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-h-5 text-sm leading-5">
          {status.s === 'error'
            ? <p role="alert" className="text-critical-ink">{status.message}</p>
            : <p className="text-ink-3">We use your details only to reply. See the <Link href="/privacy" className="text-accent-ink underline underline-offset-4">privacy notice (draft)</Link>.</p>}
        </div>
        <Button type="submit" variant="primary" size="lg" loading={pending} className="h-11 shrink-0 sm:h-10">{pending ? 'Sending…' : demo ? 'Send request' : 'Send message'}</Button>
      </div>
    </form>
  );
}
