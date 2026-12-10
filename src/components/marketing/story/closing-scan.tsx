'use client';
/**
 * The closing scan form at the end of the homepage. Same service, rules and messages as the hero scanner
 * (it reuses the hero's address check, error mapping and no-JavaScript server action) but without the hero's
 * "#scan" focus behaviour and field effects, so the two forms can live on one page.
 * Without JavaScript the form posts natively to the server action; with JavaScript it posts to POST /api/scan.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useId, useRef, useState, type FormEvent } from 'react';
import { IconArrowRight, IconWarning } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { startScanAction, type HeroScanActionState } from '@/components/marketing/hero/actions';
import { isFieldError, looseUrl, NETWORK_MESSAGE, toScanError, type ScanError } from '@/components/marketing/hero/url';

type Phase = { kind: 'idle' } | { kind: 'pending' } | { kind: 'success'; reused: boolean } | { kind: 'error'; error: ScanError };

export function ClosingScan({ className }: { className?: string }) {
  const id = useId();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [actionState, formAction] = useActionState<HeroScanActionState, FormData>(startScanAction, { status: 'idle' });
  const [value, setValue] = useState(actionState.status === 'error' ? actionState.value : '');
  const [phase, setPhase] = useState<Phase>(() => actionState.status === 'error'
    ? { kind: 'error', error: { code: actionState.code, message: actionState.message, retryAfterSec: actionState.retryAfterSec } }
    : { kind: 'idle' });

  const pending = phase.kind === 'pending' || phase.kind === 'success';
  const error = phase.kind === 'error' ? phase.error : null;
  const fieldError = error ? isFieldError(error.code) : false;

  const fail = (err: ScanError) => { setPhase({ kind: 'error', error: err }); if (isFieldError(err.code)) inputRef.current?.focus(); };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const c = looseUrl(value);
    if (!c.ok) { fail({ code: 'client', message: c.message, retryAfterSec: null }); return; }
    setPhase({ kind: 'pending' });
    let res: Response;
    try {
      res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ url: c.url }) });
    } catch { fail({ code: 'network', message: NETWORK_MESSAGE, retryAfterSec: null }); return; }
    let body: unknown = null;
    try { body = await res.json(); } catch { body = null; }
    const b = body as { token?: unknown; reused?: unknown } | null;
    if (res.ok && typeof b?.token === 'string' && /^[A-Za-z0-9_-]{8,200}$/.test(b.token)) {
      setPhase({ kind: 'success', reused: b.reused === true });
      router.push(`/r/${encodeURIComponent(b.token)}`);
      return;
    }
    fail(toScanError(res.status, body, res.headers.get('retry-after')));
  }

  return (
    <form action={formAction} onSubmit={onSubmit} noValidate aria-label="Scan a website" aria-busy={pending || undefined} className={cn('hero-scanner', className)} data-phase={phase.kind}>
      <label htmlFor={`${id}-url`} className="block text-sm font-[550] text-ink-2">Your website address</label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
        <div className={cn('hero-scanner__line group/line relative flex min-w-0 flex-1 items-center border-b transition-colors duration-(--dur-quick)', fieldError ? 'border-critical' : 'border-line-strong hover:border-ink-3')}>
          <span aria-hidden="true" className={cn('mono shrink-0 select-none text-[1.0625rem] text-ink-3 sm:text-lg', /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim()) && 'hidden')}>https://</span>
          <input
            ref={inputRef} id={`${id}-url`} name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="yourbusiness.com" value={value} readOnly={pending} maxLength={2000} enterKeyHint="go" required
            aria-invalid={fieldError || undefined} aria-describedby={[error ? `${id}-err` : null, `${id}-note`].filter(Boolean).join(' ')}
            onChange={(e) => { setValue(e.target.value); if (phase.kind === 'error') setPhase({ kind: 'idle' }); }}
            className="mono h-13 min-w-0 flex-1 bg-transparent pl-0.5 pr-2 text-[1.0625rem] text-ink outline-none placeholder:text-ink-3/80 sm:text-lg [&:focus-visible]:outline-none"
          />
          <span aria-hidden="true" className="hero-scanner__focus pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left scale-x-0 bg-focus transition-transform duration-(--dur-slow) ease-reconstruct group-focus-within/line:scale-x-100" />
          <span aria-hidden="true" className="hero-scanner__beam pointer-events-none absolute -bottom-px left-0 h-0.5 w-16 bg-accent opacity-0" />
        </div>
        <Button type="submit" variant="accent" size="xl" loading={pending} iconRight={<IconArrowRight size={18} />} className="w-full sm:w-auto">
          {pending ? 'Starting' : 'Crash-test my site'}
        </Button>
      </div>
      <div className="mt-3 min-h-6 text-sm leading-5">
        {error ? (
          <div id={`${id}-err`} role="alert" className="flex gap-2 text-critical-ink">
            <IconWarning size={16} className="mt-0.5 shrink-0" />
            <div className="flex flex-col gap-1">
              <p>{error.message}</p>
              {error.code === 'rate_limited' && <p className="text-ink-2">Accounts get their own allowance. <Link href="/signup" className="link">Create a free account</Link></p>}
              {error.code === 'opted_out' && <p className="text-ink-2">Is this your website and do you want it scanned after all? <Link href="/contact" className="link">Tell us</Link></p>}
              {error.code === 'forbidden_target' && <p className="text-ink-2"><Link href="/bot" className="link">Which addresses the scanner will not visit</Link></p>}
            </div>
          </div>
        ) : phase.kind === 'pending' ? (
          <p role="status" className="text-ink-2">Checking the address and queueing a read-only scan.</p>
        ) : phase.kind === 'success' ? (
          <p role="status" className="text-ink-2">{phase.reused ? 'This site was scanned recently. Opening that report.' : 'Scan queued. Opening your report.'}</p>
        ) : null}
      </div>
      <p id={`${id}-note`} className="text-sm leading-5 text-ink-2">Free. No account. Phone and desktop. It never submits forms, logs in or buys.</p>
    </form>
  );
}
