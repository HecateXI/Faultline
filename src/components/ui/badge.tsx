import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { CheckStatus, Confidence, Severity } from '@/engine/types';

type Tone = 'neutral' | 'accent' | 'critical' | 'high' | 'medium' | 'low' | 'pass' | 'untested';
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-2 border-line',
  accent: 'bg-accent-soft text-accent-ink border-transparent',
  critical: 'bg-critical-soft text-critical-ink border-transparent',
  high: 'bg-high-soft text-high-ink border-transparent',
  medium: 'bg-medium-soft text-medium-ink border-transparent',
  low: 'bg-low-soft text-low-ink border-transparent',
  pass: 'bg-pass-soft text-pass-ink border-transparent',
  untested: 'bg-transparent text-ink-3 border-dashed border-line-strong',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-5 items-center gap-1 rounded-xs border px-1.5 text-2xs font-medium leading-none whitespace-nowrap', tones[tone], className)}>{children}</span>;
}

const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const dot: Record<Severity, string> = { critical: 'bg-critical', high: 'bg-high', medium: 'bg-medium', low: 'bg-low' };

/** Severity is always shown as colour + shape + word, never colour alone. */
export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  return (
    <Badge tone={severity} className={className}>
      <SeverityGlyph severity={severity} />
      {SEVERITY_LABEL[severity]}
    </Badge>
  );
}

/** 1–4 filled bars: readable without colour. */
export function SeverityGlyph({ severity, className }: { severity: Severity; className?: string }) {
  const level = { low: 1, medium: 2, high: 3, critical: 4 }[severity];
  return (
    <span className={cn('inline-flex items-end gap-[1.5px]', className)} aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn('w-[2.5px] rounded-[1px]', i <= level ? dot[severity] : 'bg-current opacity-20')} style={{ height: 3 + i * 1.75 }} />
      ))}
    </span>
  );
}

/** Confirmed = we observed the failure. Suspected = strong signal that needs a human look. */
export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  return confidence === 'confirmed'
    ? <Badge tone="neutral"><span className="size-1.5 rounded-full bg-ink" aria-hidden="true" />Confirmed</Badge>
    : <Badge tone="untested"><span className="size-1.5 rounded-full border border-current" aria-hidden="true" />Suspected</Badge>;
}

const CHECK: Record<CheckStatus, { tone: Tone; label: string }> = {
  passed: { tone: 'pass', label: 'Passed' }, failed: { tone: 'critical', label: 'Failed' }, suspected: { tone: 'medium', label: 'Suspected' },
  untested: { tone: 'untested', label: 'Not tested' }, not_applicable: { tone: 'neutral', label: 'Not applicable' },
};
export function CheckStatusBadge({ status }: { status: CheckStatus }) {
  return <Badge tone={CHECK[status].tone}>{CHECK[status].label}</Badge>;
}
