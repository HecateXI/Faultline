'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Spinner } from '@/components/ui/button';
import { cn } from '@/lib/cn';

type State = { status: 'idle' } | { status: 'pending' } | { status: 'error'; message: string; field: boolean };

/** Loose client-side check only. The server normalises the address and decides what may be scanned. */
export function looseUrl(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const v = raw.trim();
  if (!v) return { ok: false, message: 'Enter your website address, for example yourbusiness.com.' };
  if (/\s/.test(v)) return { ok: false, message: 'A website address cannot contain spaces. It looks like yourbusiness.com.' };
  if (v.includes('@') && !v.includes('/')) return { ok: false, message: 'That looks like an email address. Enter the address of the website instead.' };
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^/]+:\d+(\/|$)/.test(v);
  const candidate = hasScheme ? v : `https://${v}`;
  let u: URL;
  try { u = new URL(candidate); } catch { return { ok: false, message: 'That does not look like a website address. Try something like yourbusiness.com.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, message: 'Faultline can only scan addresses that start with http:// or https://.' };
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') return { ok: false, message: 'Add the full address including the ending, such as .com or .be.' };
  return { ok: true, url: candidate };
}

const FALLBACK: Record<number, string> = {
  400: 'We could not read that address. Check it and try again.',
  403: 'Faultline cannot scan that address. It only visits public websites, and site owners can opt out.',
  429: 'The free scan limit has been reached for now. Please try again later, or create a free account.',
};

export function ScanForm({ className, size = 'lg', autoFocus }: { className?: string; size?: 'lg' | 'md'; autoFocus?: boolean }) {
  const router = useRouter();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });
  const pending = state.status === 'pending';
  const error = state.status === 'error' ? state : null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const check = looseUrl(value);
    if (!check.ok) { setState({ status: 'error', message: check.message, field: true }); inputRef.current?.focus(); return; }
    setState({ status: 'pending' });
    try {
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ url: check.url }) });
      let body: unknown = null;
      try { body = await res.json(); } catch { body = null; }
      const b = body as { token?: unknown; error?: { code?: unknown; message?: unknown } } | null;
      if (res.ok && typeof b?.token === 'string' && b.token.length > 0) { router.push(`/r/${encodeURIComponent(b.token)}`); return; }
      const apiMessage = typeof b?.error?.message === 'string' && b.error.message.trim() ? b.error.message.trim().slice(0, 300) : null;
      const message = apiMessage ?? FALLBACK[res.status] ?? 'The scanner is not available right now. Nothing was scanned. Please try again in a few minutes.';
      setState({ status: 'error', message, field: res.status === 400 || res.status === 403 });
    } catch {
      setState({ status: 'error', message: 'We could not reach the scanner. Check your connection and try again.', field: false });
    }
  }

  const lg = size === 'lg';
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim());
  return (
    <div className={className}>
      <form onSubmit={onSubmit} noValidate aria-busy={pending || undefined}>
        <label htmlFor={`${id}-url`} className="sr-only">Website address</label>
        <div className={cn(
          'flex flex-col gap-1.5 rounded-lg border bg-surface p-1.5 shadow-sm transition-[border-color,box-shadow] duration-150 sm:flex-row',
          'focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15',
          error?.field ? 'border-critical' : 'border-line-strong hover:border-ink-3',
        )}>
          <div className="flex min-w-0 flex-1 items-center">
            {hasScheme ? <span className="w-3" /> : <span aria-hidden="true" className={cn('mono select-none pl-3 text-base text-ink-3', lg && 'sm:text-md')}>https://</span>}
            <input
              ref={inputRef} id={`${id}-url`} name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder="yourbusiness.com" value={value} readOnly={pending} autoFocus={autoFocus} maxLength={2000}
              onChange={(e) => { setValue(e.target.value); if (state.status === 'error') setState({ status: 'idle' }); }}
              aria-invalid={error?.field || undefined} aria-describedby={error ? `${id}-err` : `${id}-note`}
              className={cn('mono min-w-0 flex-1 bg-transparent pl-0.5 pr-3 text-ink outline-none placeholder:text-ink-3', lg ? 'h-12 text-base sm:text-md' : 'h-11 text-base')}
            />
          </div>
          <button type="submit" disabled={pending} className={cn(
            'inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-accent px-5 font-medium text-white transition-[filter,transform] duration-150 hover:brightness-110 active:translate-y-px disabled:opacity-80 [[data-theme=dark]_&]:text-inverse-ink',
            lg ? 'h-12 text-[0.9375rem]' : 'h-11 text-base',
          )}>
            {pending ? <><Spinner />Starting scan…</> : <>Scan my website<ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></>}
          </button>
        </div>
        <div className="mt-3 min-h-10 text-sm leading-5">
          {error ? (
            <p id={`${id}-err`} role="alert" className="text-critical-ink">{error.message}</p>
          ) : pending ? (
            <p id={`${id}-note`} role="status" className="text-ink-2">Checking the address and queueing a read-only scan. This takes a few seconds.</p>
          ) : (
            <p id={`${id}-note`} className="text-ink-2">
              Free. No account. Read-only: we never submit forms or place orders.{' '}
              <Link href="/bot" className="whitespace-nowrap text-accent-ink underline underline-offset-4">What the scanner does</Link>
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
