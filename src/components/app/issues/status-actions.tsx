'use client';
/**
 * Status actions for one issue: mark resolved, ignore with a reason, reopen, and retest (a new scan of the site).
 * Server Actions check the role again (member+); viewers do not get these controls at all.
 */
import Link from 'next/link';
import { useActionState } from 'react';
import { IconCheck, IconRescan } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/form';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from '../action-state';
import { FormMessage, useKeptForm } from '../action-form';

export function IssueStatusActions({ issueId, status, statusAction, retestAction, runningScanId, siteArchived, compact = false }: {
  issueId: string; status: 'open' | 'resolved' | 'ignored'; statusAction: FormAction; retestAction: FormAction<{ scanId: string }>;
  runningScanId: string | null; siteArchived: boolean; compact?: boolean;
}) {
  const [state, act, pending] = useActionState<ActionState, FormData>(statusAction, null);
  const [rState, retest, rPending] = useActionState<ActionState<{ scanId: string }>, FormData>(retestAction, null);
  const kept = useKeptForm(state);
  const scanId = rState?.ok ? rState.data?.scanId : null;
  const size = compact ? 'sm' : 'md';
  return (
    <div className={cn('space-y-3', compact && 'space-y-2')}>
      <div className="flex flex-wrap items-start gap-2">
        {status === 'open' ? (
          <>
            <form action={act}>
              <input type="hidden" name="issueId" value={issueId} />
              <input type="hidden" name="status" value="resolved" />
              <Button type="submit" size={size} variant="secondary" loading={pending} icon={!pending ? <IconCheck size={14} /> : undefined} className="max-lg:h-11">Mark resolved</Button>
            </form>
            <details className="app-confirm group">
              <summary className={cn('inline-flex cursor-pointer list-none items-center rounded-md px-3 font-[560] text-ink-2 hover:bg-surface-2 hover:text-ink max-lg:h-11 [&::-webkit-details-marker]:hidden', compact ? 'h-7 text-xs' : 'h-8 text-sm')}>
                <span className="group-open:hidden">Ignore…</span><span className="hidden group-open:inline">Cancel</span>
              </summary>
              <form ref={kept.ref} onSubmit={kept.onSubmit} action={act} className="app-pop mt-2 w-[min(28rem,calc(100vw-3rem))] space-y-2">
                <input type="hidden" name="issueId" value={issueId} />
                <input type="hidden" name="status" value="ignored" />
                <label htmlFor={`reason-${issueId}`} className="block text-xs font-[560] text-ink">Why can it be ignored?</label>
                <Textarea id={`reason-${issueId}`} name="reason" required maxLength={500} rows={2} placeholder="For example: this page is for staff only" className="max-lg:text-md" />
                <p className="text-2xs text-ink-3">Scans still record it, so you can see whether it comes back.</p>
                <Button type="submit" size="sm" variant="secondary" loading={pending} className="max-lg:h-11">Ignore this issue</Button>
              </form>
            </details>
          </>
        ) : (
          <form action={act}>
            <input type="hidden" name="issueId" value={issueId} />
            <input type="hidden" name="status" value="open" />
            <Button type="submit" size={size} variant="secondary" loading={pending} className="max-lg:h-11">Reopen</Button>
          </form>
        )}
        <form action={retest}>
          <input type="hidden" name="issueId" value={issueId} />
          <Button type="submit" size={size} variant="ghost" loading={rPending} disabled={!!runningScanId || siteArchived} icon={!rPending ? <IconRescan size={14} /> : undefined} className="max-lg:h-11">Retest</Button>
        </form>
      </div>
      {runningScanId && !scanId && <p className="text-2xs text-ink-3">A scan of this site is running. <Link href={`/app/scans/${runningScanId}`} className="link">Follow it</Link>; this issue updates when it finishes.</p>}
      {siteArchived && <p className="text-2xs text-ink-3">The site is archived. Restore it to scan again.</p>}
      <FormMessage state={state} className="mt-0" />
      {rState && !rState.ok && <FormMessage state={rState} className="mt-0" />}
      {scanId && <p role="status" className="text-xs text-pass-ink">{rState?.ok ? rState.message : ''} <Link href={`/app/scans/${scanId}`} className="link">Follow the scan</Link></p>}
    </div>
  );
}
