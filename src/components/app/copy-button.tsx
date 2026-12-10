'use client';
import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconCopy } from '@/components/icons';
import { cn } from '@/lib/cn';

/** Copies a value to the clipboard and says so (visually and to screen readers). */
export function CopyButton({ value, label = 'Copy', className, compact = false }: { value: string; label?: string; className?: string; compact?: boolean }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 1800);
  };
  return (
    <button
      type="button" onClick={copy}
      className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-xs font-[560] text-ink-2 transition-colors duration-(--dur-quick) hover:border-ink-3 hover:text-ink max-lg:h-11',
        compact && 'px-2', className)}
    >
      {copied === 'ok' ? <IconCheck size={14} className="text-pass" /> : <IconCopy size={14} />}
      <span className={cn(compact && 'sr-only')}>{copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Select and copy' : label}</span>
      <span className="sr-only" aria-live="polite">{copied === 'ok' ? 'Copied to the clipboard' : ''}</span>
    </button>
  );
}
