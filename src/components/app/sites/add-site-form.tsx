'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, inputClass } from '@/components/ui/form';
import { IconPlus } from '@/components/icons';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { fieldError, FormMessage, useKeptForm } from '../action-form';

/** Add a site: address, optional name and client (agencies), and whether to scan straight away. */
export function AddSiteForm({ action, agency, canScan, compact = false }: { action: FormAction; agency: boolean; canScan: boolean; compact?: boolean }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);
  const kept = useKeptForm(state);
  const urlErr = fieldError(state, 'url');
  return (
    <form ref={kept.ref} onSubmit={kept.onSubmit} action={formAction} className="space-y-5">
      <Field label="Website address" htmlFor="add-url" hint="The public address, for example yourbusiness.com. We add https:// if it is missing." error={urlErr}>
        <input id="add-url" name="url" required inputMode="url" autoComplete="url" spellCheck={false} placeholder="yourbusiness.com" className={cn(inputClass, 'h-11 text-md sm:h-10')} aria-invalid={!!urlErr || undefined} />
      </Field>
      {!compact && (
        <div className={cn('grid gap-5', agency && 'sm:grid-cols-2')}>
          <Field label="Name (optional)" htmlFor="add-name" hint="Shown in lists. Defaults to the address.">
            <input id="add-name" name="name" maxLength={120} className={cn(inputClass, 'h-11 sm:h-8')} />
          </Field>
          {agency && (
            <Field label="Client (optional)" htmlFor="add-client" hint="Sites with the same client are grouped together.">
              <input id="add-client" name="clientName" maxLength={120} className={cn(inputClass, 'h-11 sm:h-8')} />
            </Field>
          )}
        </div>
      )}
      {canScan && (
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm text-ink sm:min-h-0">
          <input type="checkbox" name="scanNow" defaultChecked className="mt-0.5 size-4 shrink-0 accent-[var(--accent-text)]" />
          <span>Start a scan right away<span className="block text-xs text-ink-3">A passive check of public pages, like a visitor would see them. No sign-in, no forms submitted.</span></span>
        </label>
      )}
      <div>
        <Button type="submit" size="lg" className="h-11 w-full sm:h-10 sm:w-auto" loading={pending} icon={!pending ? <IconPlus size={16} /> : undefined}>Add site</Button>
        <FormMessage state={state && !state.ok && !state.field ? state : null} />
      </div>
    </form>
  );
}
