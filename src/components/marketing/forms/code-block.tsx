'use client';

import { useState } from 'react';
import { IconCheck, IconCopy } from '@/components/icons';
import { cn } from '@/lib/cn';
import s from './forms.module.css';

/** A short snippet with a copy button. The text is rendered as text (never HTML). */
export function CodeBlock({ label, code, className }: { label: string; code: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable: the text stays selectable */ }
  };
  return (
    <figure className={cn(s.code, className)}>
      <figcaption className={s.codeHead}>
        <span className="text-xs font-[560] text-ink-2">{label}</span>
        <button type="button" onClick={copy} className={s.copy}>
          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </figcaption>
      <pre className={s.codeBody} tabIndex={0}>{code}</pre>
    </figure>
  );
}
