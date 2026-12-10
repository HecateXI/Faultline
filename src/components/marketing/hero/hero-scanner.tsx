'use client';
/**
 * The hero scanner: one address line on a rule, the scan action at its end. Works before hydration and
 * without JavaScript (native submit to a server action), and with JavaScript posts to POST /api/scan.
 * Focus inspects the field; submit sends a pulse; success puts the field into its scanning state for a
 * short, skippable beat (none under reduced motion or without the live field) and opens /r/<token>.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { IconArrowRight, IconWarning } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useReducedMotion } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import { startScanAction, type HeroScanActionState } from './actions';
import { useHeroField } from './hero-field';
import { isFieldError, looseUrl, NETWORK_MESSAGE, toScanError, type ScanError } from './url';

type Phase =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'success'; reused: boolean }
  | { kind: 'error'; error: ScanError };

/** The beat between a started scan and the report (ms). Skippable; zero without motion. */
const BEAT_MS = 900;

export function HeroScanner({ className }: { className?: string }) {
  const id = useId();
  const router = useRouter();
  const field = useHeroField();
  const reduced = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [actionState, formAction] = useActionState<HeroScanActionState, FormData>(startScanAction, { status: 'idle' });
  const [value, setValue] = useState(actionState.status === 'error' ? actionState.value : '');
  const [phase, setPhase] = useState<Phase>(() => actionState.status === 'error' ? { kind: 'error', error: { code: actionState.code, message: actionState.message, retryAfterSec: actionState.retryAfterSec } } : { kind: 'idle' });
  const skipRef = useRef<(() => void) | null>(null);
  const [beat, setBeat] = useState(false);

  const pending = phase.kind === 'pending' || phase.kind === 'success';
  const error = phase.kind === 'error' ? phase.error : null;
  const fieldError = error ? isFieldError(error.code) : false;
  const check = value.trim() ? looseUrl(value) : null;

  // "Scan a website" links point at #scan: put the cursor in the field when the visitor arrives there.
  useEffect(() => {
    const focusIfTarget = () => { if (window.location.hash === '#scan') inputRef.current?.focus({ preventScroll: true }); };
    focusIfTarget();
    window.addEventListener('hashchange', focusIfTarget);
    return () => window.removeEventListener('hashchange', focusIfTarget);
  }, []);

  // During the beat, any key or click skips straight to the report.
  useEffect(() => {
    if (phase.kind !== 'success') return;
    const skip = () => skipRef.current?.();
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => { window.removeEventListener('keydown', skip); window.removeEventListener('pointerdown', skip); };
  }, [phase.kind]);

  const pulseFromInput = (strength: number) => {
    const r = inputRef.current?.getBoundingClientRect();
    if (r) field?.current?.pulseFracture({ x: r.left + Math.min(r.width * 0.3, 160), y: r.top + r.height / 2 }, strength);
  };

  const fail = (err: ScanError) => {
    setPhase({ kind: 'error', error: err });
    field?.current?.setState('idle');
    if (isFieldError(err.code)) inputRef.current?.focus();
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); // JavaScript path: the server action below stays the no-JS fallback.
    if (pending) return;
    const c = looseUrl(value);
    if (!c.ok) { fail({ code: 'client', message: c.message, retryAfterSec: null }); return; }
    setPhase({ kind: 'pending' });
    pulseFromInput(1);
    let res: Response;
    try {
      res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ url: c.url }) });
    } catch {
      fail({ code: 'network', message: NETWORK_MESSAGE, retryAfterSec: null });
      return;
    }
    let body: unknown = null;
    try { body = await res.json(); } catch { body = null; }
    const b = body as { token?: unknown; reused?: unknown } | null;
    if (res.ok && typeof b?.token === 'string' && /^[A-Za-z0-9_-]{8,200}$/.test(b.token)) {
      const href = `/r/${encodeURIComponent(b.token)}`;
      setPhase({ kind: 'success', reused: b.reused === true });
      router.prefetch(href);
      const live = !!field?.current?.ready && !reduced;
      let gone = false;
      const go = () => { if (gone) return; gone = true; skipRef.current = null; router.push(href, { transitionTypes: ['scan-start'] }); };
      skipRef.current = go;
      if (live) { setBeat(true); field?.current?.beginScan(); window.setTimeout(go, BEAT_MS); }
      else go();
      return; // stay in this state while the report page loads
    }
    fail(toScanError(res.status, body, res.headers.get('retry-after')));
  }

  const describedBy = [error ? `${id}-err` : null, `${id}-note`].filter(Boolean).join(' ');

  return (
    <form
      action={formAction} onSubmit={onSubmit} noValidate aria-label="Scan a website" aria-busy={pending || undefined}
      className={cn('hero-scanner @container', className)} data-phase={phase.kind}
    >
      <label htmlFor={`${id}-url`} className="block text-sm font-[550] text-ink-2">Your website address</label>
      {/* Input and button share a row when the form itself is wide enough (container query), else they stack. */}
      <div className="mt-2 flex flex-col gap-3 @min-[28rem]:flex-row @min-[28rem]:items-end @min-[28rem]:gap-4">
        <div
          className={cn(
            'hero-scanner__line group/line relative flex min-w-0 flex-1 items-center border-b transition-colors duration-(--dur-quick)',
            fieldError ? 'border-critical' : 'border-line-strong hover:border-ink-3',
          )}
        >
          <span aria-hidden="true" className={cn('mono shrink-0 select-none text-base text-ink-3 lg:text-[1.0625rem] xl:text-lg', /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim()) && 'hidden')}>https://</span>
          <input
            ref={inputRef} id={`${id}-url`} name="url" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="yourbusiness.com" value={value} readOnly={pending} maxLength={2000} enterKeyHint="go" required
            aria-invalid={fieldError || undefined} aria-describedby={describedBy}
            onChange={(e) => { setValue(e.target.value); if (phase.kind === 'error') setPhase({ kind: 'idle' }); }}
            onFocus={() => { field?.current?.setState('inspect'); pulseFromInput(0.55); }}
            onBlur={() => { if (!pending) field?.current?.setState('idle'); }}
            className="mono h-13 min-w-0 flex-1 bg-transparent pl-0.5 pr-2 text-base text-ink outline-none placeholder:text-ink-3 lg:text-[1.0625rem] xl:text-lg [&:focus-visible]:outline-none"
          />
          {/* Focus: a 2 px focus-coloured rule draws in from the left; a short beam inspects it once. */}
          <span aria-hidden="true" className="hero-scanner__focus pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left scale-x-0 bg-focus transition-transform duration-(--dur-slow) ease-reconstruct group-focus-within/line:scale-x-100" />
          <span aria-hidden="true" className="hero-scanner__beam pointer-events-none absolute -bottom-px left-0 h-0.5 w-16 bg-accent opacity-0" />
        </div>
        <Button
          type="submit" variant="accent" size="xl" loading={pending}
          iconRight={<IconArrowRight size={18} />}
          className="w-full @min-[28rem]:w-auto"
        >
          {pending ? 'Starting' : 'Crash-test my site'}
        </Button>
      </div>

      {/* One line that is never empty: what will happen, the live status, or what went wrong. */}
      <div className="mt-3 min-h-5 text-sm leading-5" data-slot="status">
        {error ? (
          <div id={`${id}-err`} role="alert" className="flex gap-2 text-critical-ink">
            <IconWarning size={16} className="mt-0.5 shrink-0" />
            <div className="flex min-w-0 flex-col gap-1">
              <p>{error.message}</p>
              {error.code === 'rate_limited' && <p className="text-ink-2">Accounts get their own allowance. <Link href="/signup" className="link">Create a free account</Link></p>}
              {error.code === 'opted_out' && <p className="text-ink-2">Is this your website and do you want it scanned after all? <Link href="/contact" className="link">Tell us</Link></p>}
              {error.code === 'forbidden_target' && <p className="text-ink-2"><Link href="/bot" className="link">Which addresses the scanner will not visit</Link></p>}
            </div>
          </div>
        ) : phase.kind === 'pending' ? (
          <p role="status" className="text-ink-2">Checking the address and queueing a read-only scan.</p>
        ) : phase.kind === 'success' ? (
          <p role="status" className="text-ink-2">
            {phase.reused ? 'This site was scanned recently. Opening that report.' : 'Scan queued. Opening your report.'}
            {beat && <span className="text-ink-3"> Press any key to skip.</span>}
          </p>
        ) : check?.ok ? (
          <p className="truncate text-ink-2" aria-hidden="true">Opens <span className="mono text-ink">{check.display}</span> on a phone and a desktop.</p>
        ) : (
          <p className="text-ink-3">Opens your site on a phone and a desktop, the way a customer would.</p>
        )}
      </div>

      <p id={`${id}-note`} className="mt-2 text-sm leading-5 text-ink-2">
        Free. No account.{' '}
        <Link href="/bot" className="link">Read-only: we never submit forms or place orders.</Link>
      </p>
    </form>
  );
}
