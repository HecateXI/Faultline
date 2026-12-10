import type { ReactNode } from 'react';
import { IconSeverity } from '@/components/icons';
import { cn } from '@/lib/cn';
import type { CheckStatus, Confidence, Severity } from '@/engine/types';

/**
 * Badges are small, square-cornered labels (2 px radius), never pills. Text face, 11 px, medium weight.
 * Severity is always colour + amplitude glyph + word. Certainty is solid (confirmed) vs dashed (suspected,
 * not tested) so it survives greyscale printing.
 */
export type BadgeTone = 'neutral' | 'accent' | 'critical' | 'high' | 'medium' | 'low' | 'pass' | 'untested' | 'outline';
const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-ink-2 border-transparent',
  outline: 'bg-transparent text-ink-2 border-line-strong',
  accent: 'bg-accent-soft text-accent-ink border-transparent',
  critical: 'bg-critical-soft text-critical-ink border-transparent',
  high: 'bg-high-soft text-high-ink border-transparent',
  medium: 'bg-medium-soft text-medium-ink border-transparent',
  low: 'bg-low-soft text-low-ink border-transparent',
  pass: 'bg-pass-soft text-pass-ink border-transparent',
  untested: 'bg-transparent text-ink-3 border-dashed border-line-strong',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex h-5 items-center gap-1.5 rounded-xs border px-1.5 text-2xs font-[560] leading-none whitespace-nowrap', tones[tone], className)}>{children}</span>;
}

const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
const sevText: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };

/** Severity: colour + glyph + word. `quiet` drops the tinted background (use in dense tables). */
export function SeverityBadge({ severity, className, quiet = false }: { severity: Severity; className?: string; quiet?: boolean }) {
  return (
    <Badge tone={quiet ? 'outline' : severity} className={cn(quiet && 'border-transparent px-0', className)}>
      <SeverityGlyph severity={severity} className={quiet ? sevText[severity] : undefined} />
      <span className={quiet ? 'text-ink-2' : undefined}>{SEVERITY_LABEL[severity]}</span>
    </Badge>
  );
}

/** Amplitude glyph: 1-4 rising bars. Readable without colour. Inherits colour unless a text-* class is given. */
export function SeverityGlyph({ severity, className, size = 12 }: { severity: Severity; className?: string; size?: number }) {
  return <IconSeverity severity={severity} size={size} className={className} />;
}

/** Confirmed = we observed the failure and kept the evidence. Suspected = a strong signal that needs a human look. */
export function ConfidenceBadge({ confidence, className }: { confidence: Confidence; className?: string }) {
  return confidence === 'confirmed'
    ? <Badge tone="outline" className={cn('border-ink-3/60 text-ink', className)}><span className="size-1.5 bg-ink" aria-hidden="true" />Confirmed</Badge>
    : <Badge tone="untested" className={cn('text-ink-2', className)}><span className="size-1.5 border border-current" aria-hidden="true" />Suspected</Badge>;
}

const CHECK: Record<CheckStatus, { tone: BadgeTone; label: string; mark: ReactNode }> = {
  passed: { tone: 'pass', label: 'Passed', mark: <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true"><path d="M1.5 5.5l2.25 2.25L8.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg> },
  failed: { tone: 'critical', label: 'Failed', mark: <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg> },
  suspected: { tone: 'medium', label: 'Suspected', mark: <span className="size-1.5 border border-current" aria-hidden="true" /> },
  untested: { tone: 'untested', label: 'Not tested', mark: <span className="h-px w-2 bg-current" aria-hidden="true" /> },
  not_applicable: { tone: 'neutral', label: 'Not applicable', mark: null },
};
export function CheckStatusBadge({ status, className }: { status: CheckStatus; className?: string }) {
  const c = CHECK[status];
  return <Badge tone={c.tone} className={className}>{c.mark}{c.label}</Badge>;
}
