'use client';
/**
 * Forms that call Server Actions with useActionState: pending state, inline success/error messages and
 * progressive enhancement (they post without JavaScript too). Messages come from the server in plain language.
 */
import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Button, type ButtonSize, type ButtonVariant } from '@/components/ui/button';
import { IconCheck } from '@/components/icons';
import { cn } from '@/lib/cn';
import type { ActionState, FormAction } from './action-state';

export function ActionForm<D = unknown>({ action, children, className, resetOnSuccess = false, showMessage = true, onSuccess, id, 'aria-label': ariaLabel, inline }: {
  action: FormAction<D>;
  children: ReactNode | ((s: { state: ActionState<D>; pending: boolean }) => ReactNode);
  className?: string; resetOnSuccess?: boolean; showMessage?: boolean; onSuccess?: (state: ActionState<D>) => void; id?: string; 'aria-label'?: string;
  /** Fields whose errors the form shows inline (next to the field); other errors appear below the form. */
  inline?: string[];
}) {
  const [state, formAction, pending] = useActionState<ActionState<D>, FormData>(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const last = useRef<ActionState<D>>(null);
  useEffect(() => {
    if (!state || state === last.current) return;
    last.current = state;
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    }
  }, [state, resetOnSuccess, onSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} id={id} aria-label={ariaLabel} noValidate={false}>
      {typeof children === 'function' ? children({ state, pending }) : children}
      {showMessage && <FormMessage state={state && !state.ok && state.field && inline?.includes(state.field) ? null : state} />}
    </form>
  );
}

/** Success: a quiet confirmation (role=status). Failure: the server's message (role=alert). */
export function FormMessage({ state, className }: { state: ActionState<unknown>; className?: string }) {
  if (!state) return null;
  if (state.ok) {
    return state.message ? (
      <p role="status" className={cn('mt-2.5 flex items-start gap-1.5 text-xs text-pass-ink', className)}>
        <IconCheck size={14} className="mt-px" />{state.message}
      </p>
    ) : null;
  }
  return (
    <p role="alert" className={cn('mt-2.5 flex items-start gap-1.5 text-xs text-critical-ink', className)}>
      <span aria-hidden="true" className="mt-[8px] h-px w-2.5 shrink-0 bg-current" />{state.error}
    </p>
  );
}

export function SubmitButton({ children, variant = 'primary', size = 'md', className, icon, name, value, disabled, pendingLabel }: {
  children: ReactNode; variant?: ButtonVariant; size?: ButtonSize; className?: string; icon?: ReactNode; name?: string; value?: string; disabled?: boolean; pendingLabel?: string;
}) {
  const { pending, data } = useFormStatus();
  // Several submit buttons can share a form: only the one that was pressed shows the spinner.
  const mine = pending && (!name || data?.get(name) === value);
  return (
    <Button type="submit" variant={variant} size={size} className={className} icon={icon} name={name} value={value} disabled={disabled || pending} loading={mine}>
      {mine && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

/** Field-level error for a form whose state names the failing field. */
export function fieldError(state: ActionState<unknown>, field: string): string | null {
  return state && !state.ok && state.field === field ? state.error : null;
}
