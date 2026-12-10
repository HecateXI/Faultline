'use client';

import { useEffect, useTransition } from 'react';
import { IconRescan } from '@/components/icons';
import { Frame } from '@/components/marketing/layout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { FaultSurface, faultZone } from './fault-surface';
import { Roads, type Road } from './roads';

const ERROR_ROADS: Road[] = [
  { href: '/', title: 'Back to the home page', note: 'The free scan starts there.' },
  { href: '/contact', title: 'Tell us what happened', note: 'Mention the reference shown above, if there is one.' },
];

/**
 * Shared body of the error boundaries. The surface mends while a retry runs; if the retry fails the
 * boundary mounts again and the surface breaks again. Only the digest (a hash Next.js generates on the
 * server) is shown, never the error message, which may contain internals.
 */
export function ErrorView({ error, retry, headingLevel = 'h1' }: { error: Error & { digest?: string }; retry: () => void; headingLevel?: 'h1' | 'h2' }) {
  const [pending, start] = useTransition();
  const H = headingLevel;

  useEffect(() => {
    // The message stays in the browser console for whoever is debugging; nothing is sent anywhere.
    console.error(error);
  }, [error]);

  // When the server shell itself failed, React renders the document on the client and the root layout's inline
  // theme script never runs. Apply the stored theme here so the error does not also flash the wrong palette.
  useEffect(() => {
    const d = document.documentElement;
    if (d.dataset.theme) return;
    try {
      const t = localStorage.getItem('fl-theme');
      d.dataset.theme = t === 'light' || t === 'dark' ? t : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch { d.dataset.theme = 'light'; }
  }, []);

  return (
    <Frame className={cn(faultZone, 'grid grid-cols-1 gap-x-gutter gap-y-10 pt-10 pb-section md:pt-16 lg:grid-cols-12 lg:items-start')}>
      <div className="min-w-0 lg:col-span-5 lg:pt-6">
        <p className="text-sm font-[560] text-ink-2">Something failed</p>
        <H className="display-l mt-3">This page has a fault.</H>
        <p className="lede mt-5 max-w-[34rem] text-ink-2">
          Part of this page failed to load. Trying again usually works; if it keeps happening, tell us and a person will look into it.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button size="lg" onClick={() => start(() => retry())} loading={pending} icon={<IconRescan size={18} />}>
            {pending ? 'Trying again' : 'Try again'}
          </Button>
          {error.digest ? <code className="font-mono text-sm text-ink-2">Reference: {error.digest}</code> : null}
        </div>
      </div>
      <div className="min-w-0 lg:col-span-7 lg:row-span-2">
        <FaultSurface face="Fault" caption={error.digest ? `Reference ${error.digest}` : 'Render error'} mended={pending} />
      </div>
      <Roads roads={ERROR_ROADS} className="min-w-0 lg:col-span-5" />
    </Frame>
  );
}
