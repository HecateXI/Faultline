'use client';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/cn';

/** A labelled, copyable code sample (robots.txt lines, user-agent tokens). */
export function CodeBlock({ label, code, className }: { label: string; code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* clipboard unavailable: the text is selectable */ }
  };
  return (
    <figure className={cn('overflow-hidden rounded-lg border border-line bg-surface', className)}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-line py-1.5 pl-4 pr-1.5">
        <span className="mono text-2xs text-ink-3">{label}</span>
        <button type="button" onClick={copy} className="inline-flex h-8 items-center gap-1.5 rounded-sm px-2 text-xs text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink" aria-label={copied ? 'Copied' : `Copy ${label}`}>
          {copied ? <Check size={13} strokeWidth={1.75} aria-hidden="true" /> : <Copy size={13} strokeWidth={1.75} aria-hidden="true" />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </figcaption>
      <pre className="mono overflow-x-auto bg-surface-2 px-4 py-3.5 text-[0.8125rem] leading-6 text-ink"><code>{code}</code></pre>
    </figure>
  );
}
