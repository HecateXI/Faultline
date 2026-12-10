'use client';
/**
 * Report actions (client): print / save as PDF from the browser (always available, no server work), copy the
 * share link, and a server-generated PDF download where the organisation's plan includes it. Also prepares the
 * page for printing (light theme, every disclosure open) and restores it afterwards, and moves focus to the
 * report title when the live scan has just turned into this report.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { IconCopy, IconExport, IconRescan } from '@/components/icons';
import { Button, buttonClass } from '@/components/ui/button';
import { AnimatedNumber } from '@/components/ui/motion';
import { cn } from '@/lib/cn';

export function ReportActions({ token, pdfHref, className }: { token: string | null; pdfHref: string | null; className?: string }) {
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href.split('#')[0].split('?')[0]);
      setCopied('done');
    } catch { setCopied('failed'); }
    window.setTimeout(() => setCopied('idle'), 2400);
  };
  return (
    <div className={cn('fl-no-print flex flex-wrap items-center gap-2', className)}>
      <Button variant="secondary" size="lg" onClick={() => window.print()} icon={<IconExport size={16} />} className="md:h-9">
        Print or save as PDF
      </Button>
      {pdfHref && (
        // A plain download link: the router must not fetch the route handler as a page (that would render the PDF twice).
        <a href={pdfHref} download className={buttonClass('secondary', 'lg', 'md:h-9')}>
          <IconExport size={16} />Download PDF
        </a>
      )}
      {token && (
        <Button variant="ghost" size="lg" onClick={copy} icon={<IconCopy size={16} />} className="md:h-9" aria-live="polite">
          {copied === 'done' ? 'Link copied' : copied === 'failed' ? 'Copy the address bar' : 'Copy link'}
        </Button>
      )}
    </div>
  );
}

/** Print preparation + arrival focus. Renders nothing. */
export function ReportBehaviour({ token }: { token: string | null }) {
  useEffect(() => {
    const root = document.documentElement;
    let prevTheme: string | undefined;
    let opened: HTMLDetailsElement[] = [];
    const before = () => {
      prevTheme = root.dataset.theme;
      root.dataset.theme = 'light';
      opened = [...document.querySelectorAll<HTMLDetailsElement>('.fl-report details:not([open])')];
      opened.forEach((d) => { d.open = true; });
      // Screenshots below the fold are lazy; ask for them now so they have a chance to be in the printout.
      document.querySelectorAll<HTMLImageElement>('.fl-report img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
    };
    const after = () => {
      if (prevTheme) root.dataset.theme = prevTheme;
      opened.forEach((d) => { d.open = false; });
      opened = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);

  useEffect(() => {
    if (!token) return;
    const key = `fl-report-arrived:${token}`;
    try {
      if (sessionStorage.getItem(key)) {
        sessionStorage.removeItem(key);
        document.documentElement.dataset.flArrived = token;
        document.getElementById('report-title')?.focus({ preventScroll: true });
      }
    } catch {}
  }, [token]);
  return null;
}

/**
 * "Scan again" for failed / blocked scans: starts a NEW free scan of the same address through POST /api/scan
 * (failed and blocked scans are never reused), then opens it. API errors are shown verbatim (written for visitors).
 */
export function RescanButton({ url, label = 'Scan again' }: { url: string; label?: string }) {
  const router = useRouter();
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'pending' } | { kind: 'error'; message: string }>({ kind: 'idle' });
  const busy = useRef(false);
  const go = async () => {
    if (busy.current) return;
    busy.current = true;
    setState({ kind: 'pending' });
    try {
      const res = await fetch('/api/scan', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ url }) });
      const body = (await res.json().catch(() => null)) as { token?: string; error?: { message?: string } } | null;
      if (res.ok && body?.token && /^[A-Za-z0-9_-]{8,200}$/.test(body.token)) { router.push(`/r/${encodeURIComponent(body.token)}`); return; }
      const retry = res.headers.get('retry-after');
      const wait = retry && /^\d+$/.test(retry) ? ` You can try again in about ${Math.max(1, Math.round(Number(retry) / 60))} minutes.` : '';
      setState({ kind: 'error', message: `${body?.error?.message ?? 'The scan could not be started.'}${res.status === 429 ? wait : ''}` });
    } catch {
      setState({ kind: 'error', message: 'We could not reach our server. Check your connection and try again.' });
    }
    busy.current = false;
  };
  return (
    <div>
      <Button variant="accent" size="xl" onClick={go} loading={state.kind === 'pending'} icon={state.kind === 'pending' ? undefined : <IconRescan size={18} />}>
        {state.kind === 'pending' ? 'Starting' : label}
      </Button>
      <p className="mt-3 min-h-5 text-sm" role={state.kind === 'error' ? 'alert' : undefined}>
        {state.kind === 'error' ? <span className="text-critical-ink">{state.message}</span> : null}
      </p>
    </div>
  );
}

/**
 * The score numeral. Server and first render show the real value (no-JS, print and screen readers see it at
 * once). Only when the visitor watched the live scan resolve into this report does it count up from zero.
 */
export function ScoreNumeral({ value, token }: { value: number; token: string | null }) {
  const [from, setFrom] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!token) return;
    let arrived = document.documentElement.dataset.flArrived === token;
    try { arrived ||= sessionStorage.getItem(`fl-report-arrived:${token}`) !== null; } catch {}
    if (arrived) setFrom(0);
  }, [token]);
  return <AnimatedNumber key={from === undefined ? 'still' : 'count'} value={value} from={from} />;
}
