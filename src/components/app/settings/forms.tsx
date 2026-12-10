'use client';
/**
 * Settings forms. Each posts to a Server Action (they work without JavaScript), shows the server's message, and
 * keeps irreversible steps behind a typed confirmation.
 */
import { useActionState, useEffect, useState, type ReactNode } from 'react';
import { IconCheck, IconPlus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Field, inputClass, Select } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { ActionForm, fieldError, FormMessage, SubmitButton, useKeptForm } from '../action-form';
import { CopyButton } from '../copy-button';

const input = cn(inputClass, 'max-lg:h-11 max-lg:text-md');

export function ProfileForm({ action, name, email }: { action: FormAction; name: string; email: string }) {
  return (
    <ActionForm action={action} className="max-w-md space-y-4" inline={['name']}>
      {({ state }) => (
        <>
          <Field label="Name" htmlFor="p-name" error={fieldError(state, 'name')}>
            <input id="p-name" name="name" defaultValue={name} required maxLength={120} autoComplete="name" className={input} />
          </Field>
          <Field label="Email" htmlFor="p-email" hint="Used to sign in. Changing it is not possible yet; contact us if you need to.">
            <input id="p-email" value={email} readOnly className={cn(input, 'bg-surface-2 text-ink-2')} />
          </Field>
          <SubmitButton variant="secondary" pendingLabel="Saving…">Save</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function PasswordForm({ action, others }: { action: FormAction; others: number }) {
  return (
    <ActionForm action={action} resetOnSuccess className="max-w-md space-y-4" inline={['current', 'next', 'confirm']}>
      {({ state }) => (
        <>
          <Field label="Current password" htmlFor="pw-cur" error={fieldError(state, 'current')}>
            <input id="pw-cur" name="current" type="password" required autoComplete="current-password" maxLength={200} className={input} />
          </Field>
          <Field label="New password" htmlFor="pw-new" hint="At least 10 characters." error={fieldError(state, 'next')}>
            <input id="pw-new" name="next" type="password" required minLength={10} autoComplete="new-password" maxLength={200} className={input} />
          </Field>
          <Field label="New password again" htmlFor="pw-conf" error={fieldError(state, 'confirm')}>
            <input id="pw-conf" name="confirm" type="password" required minLength={10} autoComplete="new-password" maxLength={200} className={input} />
          </Field>
          <p className="text-xs text-ink-3">{others > 0 ? `You are also signed in on ${others} other ${others === 1 ? 'device or browser' : 'devices or browsers'}; changing the password signs them out.` : 'Changing the password signs out every other device.'}</p>
          <SubmitButton variant="secondary" pendingLabel="Changing…">Change password</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}

export function OrgNameForm({ action, name, disabled }: { action: FormAction; name: string; disabled: boolean }) {
  return (
    <ActionForm action={action} className="max-w-md space-y-4" inline={['name']}>
      {({ state }) => (
        <>
          <Field label="Organization name" htmlFor="o-name" error={fieldError(state, 'name')} hint={disabled ? 'Only admins and owners can rename the organization.' : 'Shown to members and in shared reports.'}>
            <input id="o-name" name="name" defaultValue={name} required minLength={2} maxLength={80} disabled={disabled} className={input} />
          </Field>
          {!disabled && <SubmitButton variant="secondary" pendingLabel="Saving…">Save</SubmitButton>}
        </>
      )}
    </ActionForm>
  );
}

export function BrandingForm({ action, displayName, accentColor, reportFooter, orgName }: { action: FormAction; displayName: string; accentColor: string; reportFooter: string; orgName: string }) {
  const [color, setColor] = useState(accentColor || '');
  const [name, setName] = useState(displayName);
  const valid = /^#([0-9a-f]{6})$/i.test(color);
  return (
    <ActionForm action={action} className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,16rem)]" inline={['displayName', 'accentColor', 'reportFooter']}>
      {({ state }) => (
        <>
          <div className="max-w-md space-y-4">
            <Field label="Name in reports" htmlFor="b-name" hint={`Shown instead of our name in shared reports. Empty: “${orgName}”.`} error={fieldError(state, 'displayName')}>
              <input id="b-name" name="displayName" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={orgName} className={input} />
            </Field>
            <Field label="Accent colour" htmlFor="b-accent" hint="Hex value. Text in that colour is darkened or lightened in reports where needed, so it stays readable." error={fieldError(state, 'accentColor')}>
              <span className="flex items-center gap-2">
                <input type="color" aria-label="Pick a colour" value={valid ? color : '#00687a'} onChange={(e) => setColor(e.target.value)} className="h-8 w-10 shrink-0 cursor-pointer rounded-md border border-line-strong bg-surface p-0.5 max-lg:h-11" />
                <input id="b-accent" name="accentColor" value={color} onChange={(e) => setColor(e.target.value)} maxLength={7} placeholder="#1a7f5a" spellCheck={false} className={cn(input, 'mono w-32')} />
              </span>
            </Field>
            <Field label="Report footer" htmlFor="b-foot" hint="Plain text, up to 200 characters. For example your agency's name and contact." error={fieldError(state, 'reportFooter')}>
              <textarea id="b-foot" name="reportFooter" defaultValue={reportFooter} maxLength={200} rows={2} className={cn(input, 'h-auto min-h-16 py-2 leading-5')} />
            </Field>
            <SubmitButton variant="secondary" pendingLabel="Saving…">Save branding</SubmitButton>
          </div>
          <figure aria-label="Preview" className="self-start">
            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="h-1.5" style={{ background: valid ? color : 'var(--accent)' }} />
              <div className="p-4">
                <p className="text-2xs text-ink-3">Website report</p>
                <p className="title mt-1 truncate text-md text-ink">{name.trim() || orgName}</p>
                <p className="mt-3 h-1.5 w-3/4 rounded-xs bg-surface-3" /><p className="mt-1.5 h-1.5 w-1/2 rounded-xs bg-surface-3" />
              </div>
            </div>
            <figcaption className="mt-2 text-2xs text-ink-3">A sketch of a shared report header, not the real report.</figcaption>
          </figure>
        </>
      )}
    </ActionForm>
  );
}

export function LogoForm({ action, hasLogo, version }: { action: FormAction; hasLogo: boolean; version: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [tooBig, setTooBig] = useState(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-line-strong bg-surface">
        {preview ? <img src={preview} alt="New logo preview" className="max-h-full max-w-full object-contain" />
          : hasLogo ? <img src={`/app/settings/organization/logo?v=${encodeURIComponent(version)}`} alt="Current report logo" className="max-h-full max-w-full object-contain" />
          : <span className="text-2xs text-ink-3">No logo</span>}
      </div>
      <div className="min-w-0 space-y-3">
        <ActionForm action={action} className="space-y-3" onSuccess={() => setPreview(null)} inline={['logo']}>
          {({ state }) => (
            <>
              <Field label="Logo for shared reports" htmlFor="b-logo" hint="PNG or JPEG, up to 512 KB. A wide logo on a transparent background works best." error={fieldError(state, 'logo') ?? (tooBig ? 'The logo must be 512 KB or smaller.' : null)}>
                <input id="b-logo" name="logo" type="file" accept="image/png,image/jpeg" required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    setTooBig(!!f && f.size > 512 * 1024);
                    setPreview((old) => { if (old) URL.revokeObjectURL(old); return f ? URL.createObjectURL(f) : null; });
                  }}
                  className="block w-full max-w-sm text-sm text-ink-2 file:mr-3 file:h-8 file:cursor-pointer file:rounded-md file:border file:border-line-strong file:bg-surface file:px-3 file:text-sm file:font-[560] file:text-ink max-lg:file:h-11" />
              </Field>
              <SubmitButton variant="secondary" disabled={tooBig} pendingLabel="Uploading…">Upload logo</SubmitButton>
            </>
          )}
        </ActionForm>
        {hasLogo && (
          <ActionForm action={action}>
            <input type="hidden" name="remove" value="1" />
            <SubmitButton variant="ghost" pendingLabel="Removing…">Remove the logo</SubmitButton>
          </ActionForm>
        )}
      </div>
    </div>
  );
}

export function InviteForm({ action, disabled, seatsNote }: { action: FormAction<{ link: string; expiresAt: string }>; disabled: boolean; seatsNote: string }) {
  const [state, formAction, pending] = useActionState<ActionState<{ link: string; expiresAt: string }>, FormData>(action, null);
  const keep = useKeptForm(state, { resetOnSuccess: true });
  const link = state?.ok ? state.data : null;
  return (
    <div>
      <form onSubmit={keep} action={formAction} className="flex flex-wrap items-end gap-3">
        <Field label="Role" htmlFor="inv-role">
          <Select id="inv-role" name="role" defaultValue="member" disabled={disabled} className="w-40 max-lg:h-11 max-lg:text-md">
            <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
          </Select>
        </Field>
        <Field label="Who is it for? (optional)" htmlFor="inv-note" className="min-w-0 flex-[1_1_14rem]">
          <input id="inv-note" name="note" maxLength={120} disabled={disabled} placeholder="For example: Sam, web developer" className={input} />
        </Field>
        <Button type="submit" disabled={disabled} loading={pending} icon={!pending ? <IconPlus size={14} /> : undefined} className="max-lg:h-11">Create invitation link</Button>
      </form>
      <p className="mt-2 text-xs text-ink-3">{seatsNote}</p>
      <FormMessage state={state && !state.ok ? state : null} />
      {link && (
        <div role="status" className="app-pop app-glass-card mt-4 rounded-lg p-4">
          <p className="flex items-center gap-1.5 text-sm font-[600] text-ink"><IconCheck size={14} className="text-pass" />Invitation link created</p>
          <p className="mt-1 text-xs text-ink-2">Send it to the person yourself; we do not email it. It works once, until {new Date(link.expiresAt).toUTCString().slice(5, 16)}, and is shown only now.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="mono min-w-0 flex-1 truncate rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{link.link}</code>
            <CopyButton value={link.link} label="Copy link" />
          </div>
        </div>
      )}
    </div>
  );
}

export function RoleSelect({ action, memberId, role, name }: { action: FormAction; memberId: string; role: string; name: string }) {
  return (
    <ActionForm action={action} className="flex items-center gap-2">
      <input type="hidden" name="memberId" value={memberId} />
      <label htmlFor={`role-${memberId}`} className="sr-only">Role of {name}</label>
      <Select id={`role-${memberId}`} name="role" defaultValue={role} className="w-28 max-lg:h-11"
        onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        <option value="owner">Owner</option><option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer</option>
      </Select>
      <noscript><SubmitButton size="sm" variant="secondary">Save</SubmitButton></noscript>
    </ActionForm>
  );
}

export function RemoveMemberButton({ action, memberId, label, confirmText }: { action: FormAction; memberId: string; label: string; confirmText: string }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="memberId" value={memberId} />
      <details className="app-confirm group relative">
        <summary className="inline-flex h-8 cursor-pointer list-none items-center rounded-md px-2.5 text-xs font-[560] text-ink-2 hover:bg-surface-2 hover:text-ink max-lg:h-11 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">{label}</span><span className="hidden group-open:inline">Cancel</span>
        </summary>
        <div className="app-pop mt-1 flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-2">{confirmText}</span>
          <SubmitButton size="sm" variant="danger" pendingLabel="Removing…">{label}</SubmitButton>
        </div>
      </details>
    </ActionForm>
  );
}

export function RevokeInviteButton({ action, invitationId }: { action: FormAction; invitationId: string }) {
  return (
    <ActionForm action={action}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="Revoking…" className="max-lg:h-11">Revoke</SubmitButton>
    </ActionForm>
  );
}

/** Typed confirmation for irreversible deletions. */
export function DangerForm({ action, phrase, prompt, button, password = false, exact = false, children }: {
  action: FormAction; phrase: string; prompt: string; button: string; password?: boolean;
  /** Require the exact spelling (organization names); otherwise letter case does not matter. Same rule as the server. */
  exact?: boolean; children?: ReactNode;
}) {
  const [typed, setTyped] = useState('');
  const match = exact ? typed.trim() === phrase.trim() : typed.trim().toLowerCase() === phrase.trim().toLowerCase();
  return (
    <ActionForm action={action} className="max-w-md space-y-4" inline={['confirm', 'password']}>
      {({ state }) => (
        <>
          {children}
          <Field label={prompt} htmlFor={`danger-${button}`} error={fieldError(state, 'confirm')}>
            <input id={`danger-${button}`} name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} className={input} placeholder={phrase} />
          </Field>
          {password && (
            <Field label="Your password" htmlFor={`danger-pw-${button}`} error={fieldError(state, 'password')}>
              <input id={`danger-pw-${button}`} name="password" type="password" required autoComplete="current-password" className={input} />
            </Field>
          )}
          <SubmitButton variant="danger" disabled={!match} pendingLabel="Deleting…">{button}</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
