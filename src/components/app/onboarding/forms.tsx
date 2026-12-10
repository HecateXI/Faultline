'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, inputClass, inputClassLg } from '@/components/ui/form';
import { IconArrowRight, IconScan } from '@/components/icons';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { fieldError, FormMessage, useKeptForm } from '../action-form';

const input = cn(inputClass, 'h-11 px-3 text-md');

export function OrgForm({ action, defaultName }: { action: FormAction; defaultName: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const kept = useKeptForm(state);
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} action={formAction} className="space-y-7">
      <Field label="Workspace name" htmlFor="org-name" hint="Usually your business or agency name. You can change it later." error={fieldError(state, 'name')}>
        <input id="org-name" name="name" required minLength={2} maxLength={80} defaultValue={defaultName} autoComplete="organization" className={input} aria-invalid={!!fieldError(state, 'name') || undefined} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-[560] text-ink">Who is it for?</legend>
        <div className="divide-y divide-line border-y border-line">
          {[
            { v: 'business', t: 'My own business', d: 'You look after one business and its website.' },
            { v: 'agency', t: 'Client websites', d: 'You are an agency or freelancer and look after sites for clients. Sites can be grouped by client.' },
          ].map((o, i) => (
            <label key={o.v} className="group flex min-h-14 cursor-pointer items-start gap-3 py-3.5 has-[:checked]:text-ink">
              <input type="radio" name="kind" value={o.v} defaultChecked={i === 0} className="mt-1 size-4 shrink-0 accent-[var(--accent-text)]" />
              <span>
                <span className="block text-base font-[560] text-ink">{o.t}</span>
                <span className="block text-sm text-ink-2">{o.d}</span>
              </span>
            </label>
          ))}
        </div>
        {fieldError(state, 'kind') && <p role="alert" className="mt-1 text-xs text-critical-ink">{fieldError(state, 'kind')}</p>}
      </fieldset>
      <div>
        <Button type="submit" size="lg" className="h-11 w-full sm:w-auto" loading={pending} iconRight={!pending ? <IconArrowRight size={16} /> : undefined}>Continue</Button>
        <FormMessage state={state && !state.ok && !state.field ? state : null} />
      </div>
    </form>
  );
}

export function SiteForm({ action, agency }: { action: FormAction; agency: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const kept = useKeptForm(state);
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} action={formAction} className="space-y-6">
      <Field label="Website address" htmlFor="site-url" hint="The public address customers type, for example yourbusiness.com." error={fieldError(state, 'url')}>
        <input id="site-url" name="url" required inputMode="url" autoComplete="url" spellCheck={false} placeholder="yourbusiness.com" className={inputClassLg} aria-invalid={!!fieldError(state, 'url') || undefined} />
      </Field>
      <div className={cn('grid gap-5', agency && 'sm:grid-cols-2')}>
        <Field label="Name (optional)" htmlFor="site-name" hint="Shown in lists. Defaults to the address.">
          <input id="site-name" name="name" maxLength={120} className={input} />
        </Field>
        {agency && (
          <Field label="Client (optional)" htmlFor="site-client" hint="Groups sites by client.">
            <input id="site-client" name="clientName" maxLength={120} className={input} />
          </Field>
        )}
      </div>
      <div>
        <Button type="submit" size="lg" className="h-11 w-full sm:w-auto" loading={pending} iconRight={!pending ? <IconArrowRight size={16} /> : undefined}>Add website</Button>
        <FormMessage state={state && !state.ok && !state.field ? state : null} />
      </div>
    </form>
  );
}

export function FirstScanForm({ action, siteId, canScan }: { action: FormAction; siteId: string; canScan: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  return (
    <form action={formAction}>
      <input type="hidden" name="siteId" value={siteId} />
      <Button type="submit" variant="accent" size="xl" className="w-full sm:w-auto" loading={pending} disabled={!canScan} icon={!pending ? <IconScan size={18} /> : undefined}>
        {pending ? 'Starting…' : 'Start the first scan'}
      </Button>
      <FormMessage state={state} />
    </form>
  );
}
