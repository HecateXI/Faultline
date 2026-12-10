import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Form controls (server-safe).
 * - App fields (`inputClass`, `Input`, `Textarea`, `Select`): calm, opaque surfaces with a top inner shadow
 *   for depth; focus = turquoise rim + a soft ring of light. Errors: aria-invalid turns the rim critical; the
 *   message sits below with role="alert" (never colour alone).
 * - Marketing fields (`inputClassLg`): frosted glass, 52 px, 16 px text (no iOS zoom). For the full glass field
 *   (caret light, lens edge, refraction, valid/invalid marks) use `GlassInput` from `@/components/glass`.
 */
const fieldBase = 'w-full border text-ink placeholder:text-ink-3 transition-[border-color,box-shadow,background-color] duration-(--dur-quick) ease-standard hover:border-ink-3 focus:border-focus focus:outline-none focus:shadow-[inset_0_1px_2px_rgb(0_0_0/0.08),0_0_0_3px_var(--focus-glow),0_0_22px_-6px_var(--glow-accent)] disabled:opacity-60 aria-[invalid=true]:border-critical aria-[invalid=true]:focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--critical)_22%,transparent)]';
export const inputClass = cn(fieldBase, 'h-8 rounded-md border-line-strong bg-surface px-2.5 text-sm shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]');
/** Marketing size: 52 px tall, 16 px text, frosted glass. */
export const inputClassLg = cn(fieldBase, 'h-13 rounded-[18px] border-line-strong bg-[color-mix(in_oklab,var(--surface)_72%,transparent)] px-4 text-md shadow-[inset_0_1px_0_var(--lg-rim-hi),inset_0_8px_16px_-12px_var(--lg-inner)] backdrop-blur-[18px] backdrop-saturate-150');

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
