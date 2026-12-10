import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Form controls. Square-ish (4 px), paper surface, strong hairline; focus = deep-teal border + soft beam
 * ring. Errors: aria-invalid turns the border critical; the message sits below with role="alert".
 * Phones: controls in marketing forms use `inputClassLg` (52 px) or at least 44 px, and 16 px text so iOS
 * does not zoom.
 */
export const inputClass = 'h-8 w-full rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink placeholder:text-ink-3 transition-[border-color,box-shadow,background-color] duration-(--dur-quick) hover:border-ink-3 focus:border-focus focus:outline-none focus:ring-3 focus:ring-accent/30 disabled:opacity-60 aria-[invalid=true]:border-critical aria-[invalid=true]:focus:ring-critical/20';
/** Marketing size: 52 px tall, 16 px text. */
export const inputClassLg = cn(inputClass, 'h-13 px-4 text-md');

export function Input({ className, ...rest }: ComponentProps<'input'>) {
  return <input {...rest} className={cn(inputClass, className)} />;
}
export function Textarea({ className, ...rest }: ComponentProps<'textarea'>) {
  return <textarea {...rest} className={cn(inputClass, 'h-auto min-h-20 py-2 leading-5', className)} />;
}
export function Select({ className, children, ...rest }: ComponentProps<'select'>) {
  return (
    <select
      {...rest}
      className={cn(inputClass, 'appearance-none bg-no-repeat pr-8 [background-image:linear-gradient(45deg,transparent_50%,var(--text-3)_50%),linear-gradient(135deg,var(--text-3)_50%,transparent_50%)] [background-position:calc(100%-14px)_55%,calc(100%-10px)_55%] [background-size:4px_4px,4px_4px]', className)}
    >
      {children}
    </select>
  );
}

/** Label + control + hint/error, wired for accessibility. Pass the same id to the control. */
export function Field({ label, htmlFor, hint, error, children, className }: { label: string; htmlFor: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="text-sm font-[560] text-ink">{label}</label>
      {children}
      {error
        ? <p role="alert" className="flex items-start gap-1.5 text-xs text-critical-ink"><span aria-hidden="true" className="mt-[5px] h-px w-2.5 shrink-0 bg-current" />{error}</p>
        : hint ? <p className="text-xs text-ink-3">{hint}</p> : null}
    </div>
  );
}
