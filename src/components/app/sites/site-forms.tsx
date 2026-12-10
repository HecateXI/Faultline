'use client';
/**
 * Site actions: run a scan, schedule, name and client, domain verification, report share link and archive.
 * Every form posts to a Server Action (works without JavaScript); the server checks the role and the plan again.
 */
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { IconCheck, IconClose, IconLock, IconScan, IconShare } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Field, inputClass, Select } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { ActionForm, fieldError, FormMessage, SubmitButton } from '../action-form';
import { CopyButton } from '../copy-button';

type Schedule = 'manual' | 'weekly' | 'daily';
const SCHEDULES: Array<{ v: Schedule; t: string; d: string }> = [
  { v: 'manual', t: 'Only when you start a scan', d: 'Nothing runs on its own.' },
  { v: 'weekly', t: 'Every week', d: 'A full scan once a week. Changes since the previous scan show up as new, resolved or came back.' },
  { v: 'daily', t: 'Every day', d: 'A full scan every day, for sites where a broken page costs bookings or sales.' },
];

export function RunScanForm({ action, siteId, disabled, reason, size = 'md', label = 'Run a scan' }: { action: FormAction; siteId: string; disabled?: boolean; reason?: string; size?: 'md' | 'lg'; label?: string }) {
  return (
    <ActionForm action={action} className="flex flex-col items-start" showMessage>
      <input type="hidden" name="siteId" value={siteId} />
      <SubmitButton variant="accent" size={size} icon={<IconScan size={15} />} disabled={disabled} pendingLabel="Starting…">{label}</SubmitButton>
      {disabled && reason && <p className="mt-1.5 max-w-[28ch] text-2xs text-ink-3">{reason}</p>}
    </ActionForm>
  );
}

export function ScheduleForm({ action, siteId, current, allowed, planName, disabled, nextScanAt }: {
  action: FormAction; siteId: string; current: Schedule; allowed: Schedule[]; planName: string; disabled?: boolean; nextScanAt: string | null;
}) {
  const [value, setValue] = useState<Schedule>(current);
  return (
    <ActionForm action={action}>
      <input type="hidden" name="siteId" value={siteId} />
      <fieldset disabled={disabled}>
        <legend className="sr-only">How often to scan</legend>
        <div className="app-choice-group divide-y divide-line border-y border-line">
          {SCHEDULES.map((o) => {
            const ok = allowed.includes(o.v);
            return (
              <label key={o.v} className={cn('app-choice flex min-h-14 items-start gap-3 py-3', ok ? 'cursor-pointer' : 'cursor-not-allowed opacity-70')} data-checked={value === o.v || undefined}>
                <input type="radio" name="schedule" value={o.v} checked={value === o.v} onChange={() => setValue(o.v)} disabled={!ok} className="mt-1 size-4 shrink-0 accent-[var(--accent-text)]" />
                <span className="min-w-0">
                  <span className="block text-sm font-[560] text-ink">{o.t}</span>
                  <span className="block text-xs text-ink-2">{o.d}</span>
                  {!ok && <span className="mt-0.5 block text-2xs text-ink-3">Not included in the {planName} plan. <Link href="/app/settings/plan" className="link">See plans</Link></span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <SubmitButton disabled={disabled || value === current} pendingLabel="Saving…">Save schedule</SubmitButton>
        {current !== 'manual' && nextScanAt && <span className="text-xs text-ink-3">Next scheduled scan: {new Date(nextScanAt).toUTCString().slice(0, 22)} UTC</span>}
      </div>
    </ActionForm>
  );
}

export function SiteDetailsForm({ action, siteId, name, clientName, agency, disabled }: { action: FormAction; siteId: string; name: string; clientName: string | null; agency: boolean; disabled?: boolean }) {
  return (
    <ActionForm action={action} inline={['name']}>
      {({ state }) => (
        <>
          <input type="hidden" name="siteId" value={siteId} />
          <fieldset disabled={disabled} className={cn('grid gap-4', agency && 'sm:grid-cols-2')}>
            <Field label="Name" htmlFor="site-name" error={fieldError(state, 'name')}>
              <input id="site-name" name="name" defaultValue={name} required maxLength={120} className={cn(inputClass, 'max-lg:h-11 max-lg:text-md')} />
            </Field>
            {agency && (
              <Field label="Client" htmlFor="site-client" hint="Sites with the same client are grouped together.">
                <input id="site-client" name="clientName" defaultValue={clientName ?? ''} maxLength={120} className={cn(inputClass, 'max-lg:h-11 max-lg:text-md')} />
              </Field>
            )}
          </fieldset>
          <div className="mt-4"><SubmitButton variant="secondary" disabled={disabled} pendingLabel="Saving…">Save</SubmitButton></div>
        </>
      )}
    </ActionForm>
  );
}

type Method = 'meta' | 'file' | 'dns';
const METHODS: Method[] = ['meta', 'file', 'dns'];
interface Attempt { method: Method; ok: boolean; detail: string }

export function VerifyPanel({ action, siteId, hostname, origin, metaName, filePath, txtRecord, token, verifiedAt, method, canManage }: {
  action: FormAction<{ attempts: Attempt[] }>; siteId: string; hostname: string; origin: string; metaName: string; filePath: string; txtRecord: string; token: string;
  verifiedAt: string | null; method: string | null; canManage: boolean;
}) {
  const [tab, setTab] = useState<Method>('meta');
  const [state, formAction, pending] = useActionState<ActionState<{ attempts: Attempt[] }>, FormData>(action, null);
  const done = !!verifiedAt || (state?.ok ?? false);
  if (done) {
    return (
      <div className="flex items-start gap-3">
        <IconLock size={18} className="mt-0.5 shrink-0 text-pass" />
        <div className="text-sm">
          <p className="font-[600] text-ink">Ownership verified</p>
          <p className="mt-0.5 text-ink-2">
            {state?.ok && state.message ? state.message : `Verified ${verifiedAt ? `on ${new Date(verifiedAt).toUTCString().slice(5, 16)}` : ''}${method ? ` with ${method === 'meta' ? 'the meta tag' : method === 'file' ? 'the verification file' : 'the DNS record'}` : ''}.`}
          </p>
        </div>
      </div>
    );
  }
  const snippets: Record<Method, { label: string; how: string; code: string }> = {
    meta: { label: 'Meta tag', how: `Add this tag inside the <head> of the home page of ${hostname}:`, code: `<meta name="${metaName}" content="${token}">` },
    file: { label: 'File', how: `Create a plain text file at this address, containing only the code below:`, code: token },
    dns: { label: 'DNS record', how: `Add a TXT record on ${hostname.replace(/:\d+$/, '')} with this value (DNS changes can take a while to appear):`, code: txtRecord },
  };
  const s = snippets[tab];
  return (
    <div>
      <p className="max-w-[62ch] text-sm text-ink-2">Not needed for public scans. Verifying proves you control the site; it will be required for authorised journey tests, which are planned. Use any one method.</p>
      <div role="tablist" aria-label="Verification method" className="app-tabs relative mt-4 inline-flex rounded-md border border-line-strong p-0.5"
        style={{ ['--tab-i' as string]: METHODS.indexOf(tab) }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
          e.preventDefault();
          const i = METHODS.indexOf(tab);
          const next = METHODS[e.key === 'Home' ? 0 : e.key === 'End' ? METHODS.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + METHODS.length) % METHODS.length];
          setTab(next);
          document.getElementById(`verify-tab-${next}`)?.focus();
        }}>
        <span className="app-tabs-pill" aria-hidden="true" />
        {METHODS.map((m) => (
          <button key={m} type="button" role="tab" aria-selected={tab === m} aria-controls={`verify-${m}`} id={`verify-tab-${m}`} tabIndex={tab === m ? 0 : -1} onClick={() => setTab(m)}
            className={cn('app-tab-btn relative z-[1] h-8 w-24 rounded-sm px-3 text-xs font-[560] max-lg:h-10', tab === m ? 'text-ink' : 'text-ink-2 hover:text-ink')}>
            {snippets[m].label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`verify-${tab}`} aria-labelledby={`verify-tab-${tab}`} className="mt-4 space-y-2">
        <p className="text-sm text-ink-2">{s.how}</p>
        {tab === 'file' && (
          <div className="flex flex-wrap items-center gap-2">
            <code className="mono min-w-0 flex-1 truncate rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{origin}{filePath}</code>
            <CopyButton value={`${origin}${filePath}`} label="Copy address" />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <code className="mono min-w-0 flex-1 break-all rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{s.code}</code>
          <CopyButton value={s.code} />
        </div>
      </div>
      {canManage ? (
        <form action={formAction} className="mt-5">
          <input type="hidden" name="siteId" value={siteId} />
          <Button type="submit" variant="secondary" loading={pending} icon={!pending ? <IconLock size={14} /> : undefined}>{pending ? 'Checking…' : 'Verify now'}</Button>
          <FormMessage state={state && !state.ok ? state : null} />
          {state && !state.ok && state.data?.attempts && state.data.attempts.length > 0 && (
            <ul className="mt-3 space-y-1.5 border-l border-line-strong pl-3 text-xs">
              {state.data.attempts.map((a) => (
                <li key={a.method} className="flex items-start gap-2">
                  {a.ok ? <IconCheck size={13} className="mt-px shrink-0 text-pass" /> : <IconClose size={13} className="mt-px shrink-0 text-ink-3" />}
                  <span><span className="font-[560] text-ink">{snippets[a.method].label}:</span> <span className="text-ink-2">{a.detail}</span></span>
                </li>
              ))}
            </ul>
          )}
        </form>
      ) : <p className="mt-4 text-xs text-ink-3">An admin or owner can run the check.</p>}
    </div>
  );
}

export function SharePanel({ shareAction, revokeAction, scanId, appUrl, token, expiresAt, canShare, canRevoke }: {
  shareAction: FormAction<{ token: string; expiresAt: string | null }>; revokeAction: FormAction; scanId: string; appUrl: string;
  token: string | null; expiresAt: string | null; canShare: boolean; canRevoke: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionState<{ token: string; expiresAt: string | null }>, FormData>(shareAction, null);
  const [revState, revAction, revPending] = useActionState<ActionState, FormData>(revokeAction, null);
  // The actions revalidate the page, so the props always hold the current link (or none after a revoke).
  const url = token ? `${appUrl}/r/${token}` : null;
  const revoked = !url && revState?.ok === true;
  return (
    <div>
      <p className="max-w-[62ch] text-sm text-ink-2">A link to the latest report that works without an account, for a colleague, a developer or a client. Anyone with the link can open the report until it expires or you revoke it.</p>
      {url ? (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <code className="mono min-w-0 flex-1 truncate rounded-md border border-line bg-surface-2 px-3 py-2 text-xs text-ink">{url}</code>
            <CopyButton value={url} label="Copy link" />
          </div>
          <p className="text-xs text-ink-3">{expiresAt ? `Works until ${new Date(expiresAt).toUTCString().slice(5, 16)}.` : 'Does not expire.'} <a href={url} target="_blank" rel="noopener noreferrer" className="link">Open the report</a></p>
        </div>
      ) : <p className="mt-3 text-xs text-ink-3">{revoked ? 'Link revoked. Anyone who had it can no longer open the report.' : 'No active link.'}</p>}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        {canShare && (
          <form action={formAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="scanId" value={scanId} />
            <Field label="Valid for" htmlFor="share-days">
              <Select id="share-days" name="days" defaultValue="30" className="w-32 max-lg:h-11">
                <option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">1 year</option>
              </Select>
            </Field>
            <Button type="submit" variant="secondary" loading={pending} icon={!pending ? <IconShare size={14} /> : undefined} className="max-lg:h-11">{url ? 'Renew link' : 'Create link'}</Button>
          </form>
        )}
        {canRevoke && url && (
          <form action={revAction}>
            <input type="hidden" name="scanId" value={scanId} />
            <Button type="submit" variant="ghost" loading={revPending} className="max-lg:h-11">Revoke</Button>
          </form>
        )}
      </div>
      <FormMessage state={state && !state.ok ? state : null} />
      <FormMessage state={revState && !revState.ok ? revState : null} />
      {!canShare && <p className="mt-2 text-xs text-ink-3">Members and above can create links.</p>}
    </div>
  );
}

export function ArchiveForm({ action, siteId, name, archived }: { action: FormAction; siteId: string; name: string; archived: boolean }) {
  if (archived) {
    return (
      <ActionForm action={action}>
        <input type="hidden" name="siteId" value={siteId} />
        <input type="hidden" name="restore" value="1" />
        <p className="mb-3 text-sm text-ink-2">This site is archived: it is not scanned and does not count against your plan. Restoring it counts against the site limit again.</p>
        <SubmitButton variant="secondary" pendingLabel="Restoring…">Restore site</SubmitButton>
      </ActionForm>
    );
  }
  return (
    <ActionForm action={action}>
      <input type="hidden" name="siteId" value={siteId} />
      <p className="mb-3 max-w-[62ch] text-sm text-ink-2">Archiving stops scheduled scans and frees the site&apos;s place in your plan. Its scans, issues and reports are kept, and you can restore it later.</p>
      <details className="app-confirm group">
        <summary className="inline-flex h-8 cursor-pointer list-none items-center rounded-md border border-line-strong bg-surface px-3 text-sm font-[560] text-ink hover:border-ink-3 max-lg:h-11 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Archive site…</span><span className="hidden group-open:inline">Keep the site</span>
        </summary>
        <div className="app-pop mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink">Archive {name}?</span>
          <SubmitButton variant="danger" pendingLabel="Archiving…">Archive</SubmitButton>
        </div>
      </details>
    </ActionForm>
  );
}
