'use client';

import type { ReactNode, RefObject } from 'react';
import { IconCheck } from '@/components/icons';
import { cn } from '@/lib/cn';
import s from './forms.module.css';

/**
 * Marketing form pieces. Unlike ui/Field, the row wires aria-describedby itself (hint + error ids), so a
 * screen reader hears the hint and the current error when the control is focused.
 */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const describedBy = (id: string, hint: boolean, error: boolean) => [hint ? `${id}-hint` : null, error ? `${id}-err` : null].filter(Boolean).join(' ') || undefined;

export function FieldRow({ id, label, optional, hint, error, children, className }: { id: string; label: string; optional?: boolean; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="text-sm font-[600] text-ink">
        {label}{optional && <span className="ml-1.5 font-[450] text-ink-3">optional</span>}
      </label>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs leading-5 text-ink-3">{hint}</p>}
      {error && (
        <p id={`${id}-err`} className="flex items-start gap-2 text-sm leading-5 text-critical-ink">
          <span aria-hidden="true" className="mt-2 h-[2px] w-3 shrink-0 -skew-y-12 bg-current" />{error}
        </p>
      )}
    </div>
  );
}

/** Classes for a 52 px marketing control (16 px text, so iOS does not zoom). */
export const control = 'h-13 w-full rounded-md border border-line-strong bg-bg px-4 text-md text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] duration-(--dur-quick) hover:border-ink-3 focus:border-focus focus:outline-none focus:ring-3 focus:ring-accent/30 aria-[invalid=true]:border-critical aria-[invalid=true]:focus:ring-critical/20';
export const area = cn(control, 'h-auto min-h-36 py-3 leading-6');

/** Visually hidden trap field: people never see or fill it; naive bots do. The API rejects non-empty values. */
export function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden">
      <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
    </div>
  );
}

/** The success state: a mark that settles from a slip into place, a heading that takes focus, and a body. */
export function SentState({ headingRef, title, children }: { headingRef: RefObject<HTMLHeadingElement | null>; title: string; children: ReactNode }) {
  return (
    <div role="status" className={cn(s.sent, 'rounded-lg border border-line-strong bg-surface p-6 md:p-8')}>
      <span className={cn(s.sentMark, 'flex size-10 items-center justify-center rounded-md bg-pass-soft text-pass-ink')} aria-hidden="true"><IconCheck size={18} /></span>
      <h2 ref={headingRef} tabIndex={-1} className="title mt-5 text-2xl text-ink outline-none">{title}</h2>
      <div className="mt-2 max-w-[34rem] text-md leading-7 text-ink-2">{children}</div>
    </div>
  );
}
