import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { IconArrowRight } from '@/components/icons';
import { cn } from '@/lib/cn';

/**
 * Layout primitives for the marketing pages. Compositions are page-specific (asymmetric, editorial);
 * these only fix the frame, the reading measure and a few recurring text patterns.
 */

/** The 1440 px marketing frame with fluid gutters (same frame as the homepage hero). */
export function Frame({ children, className, as: Tag = 'div', ...rest }: { children: ReactNode; className?: string; as?: 'div' | 'section' | 'header' | 'footer' | 'nav' } & Omit<ComponentProps<'div'>, 'children' | 'className'>) {
  return <Tag {...rest} className={cn('mx-auto w-full max-w-page px-gutter', className)}>{children}</Tag>;
}

/** A link that reads as an action: text + arrow that nudges on hover. */
export function ArrowLink({ href, children, className, tone = 'ink' }: { href: string; children: ReactNode; className?: string; tone?: 'ink' | 'accent' }) {
  return (
    <Link
      href={href}
      className={cn(
        'group/al inline-flex min-h-11 items-center gap-2 text-md font-[560] underline-offset-4 transition-colors duration-(--dur-quick) hover:underline md:min-h-0',
        tone === 'accent' ? 'text-accent-ink' : 'text-ink',
        className,
      )}
    >
      <span>{children}</span>
      <IconArrowRight size={16} className="transition-transform duration-(--dur-base) ease-standard group-hover/al:translate-x-1" />
    </Link>
  );
}

/** Long-form reading text (legal drafts, policies). */
export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('prose-fl', className)}>{children}</div>;
}

/** Visible "draft" status for texts that have not had legal review. */
export function DraftNotice({ children }: { children: ReactNode }) {
  return (
    <div role="note" className="flex max-w-[44rem] items-start gap-3 rounded-sm border border-dashed border-line-strong bg-surface px-4 py-3 text-sm leading-6 text-ink">
      <span className="mt-0.5 inline-flex h-5 shrink-0 items-center rounded-xs bg-ink px-1.5 text-xs font-[650] text-[var(--bg)]">Draft</span>
      <p>{children}</p>
    </div>
  );
}

/** schema.org data as JSON-LD. `<` is escaped so text can never close the script element. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
