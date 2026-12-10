import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Buttons. Crisp 4 px corners, no pills. Variants:
 * - primary   graphite (ink) fill. The signature button: a beam inspects its lower edge on hover and a
 *             hairline fault appears with a 1 px slip on press (`.btn-fault` in globals.css).
 * - accent    Beam cyan fill with graphite text. The ONE scan action per view (marketing hero, report CTA).
 * - secondary paper surface + strong hairline. Everything else that needs a box.
 * - ghost     text only; toolbar and inline actions.
 * - danger    destructive actions (critical fill).
 * Sizes: sm 28 px, md 32 px (app default), lg 40 px, xl 52 px (marketing hero; full width on phones).
 * On touch screens every button in marketing must reach 44 px: use lg or xl there.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

const base = 'relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-[560] tracking-[-0.005em] select-none transition-[background-color,border-color,color,box-shadow,transform] duration-(--dur-quick) ease-standard disabled:opacity-45 disabled:pointer-events-none aria-busy:cursor-progress';
const variants: Record<ButtonVariant, string> = {
  primary: 'btn-fault bg-inverse text-inverse-ink hover:bg-[color-mix(in_oklab,var(--inverse)_88%,var(--accent))]',
  accent: 'btn-fault bg-accent text-accent-on hover:bg-[color-mix(in_oklab,var(--accent)_86%,var(--text))]',
  secondary: 'bg-surface text-ink border border-line-strong hover:border-ink-3 hover:bg-surface-2 active:translate-y-px',
  ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2 active:translate-y-px',
  danger: 'bg-critical text-critical-on hover:brightness-110 active:translate-y-px',
};
const sizes: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs rounded-sm',
  md: 'h-8 px-3 text-sm rounded-md',
  lg: 'h-10 px-4 text-base rounded-md',
  xl: 'h-13 px-6 text-md rounded-md',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type Extra = { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; icon?: ReactNode; iconRight?: ReactNode };

export function Button({ variant = 'primary', size = 'md', className, loading, icon, iconRight, children, ...rest }: ComponentProps<'button'> & Extra) {
  return (
    <button
      {...rest} disabled={rest.disabled || loading} aria-busy={loading || undefined}
      data-tone={variant === 'accent' ? 'accent' : undefined}
      className={buttonClass(variant, size, className)}
    >
      {loading ? <Spinner /> : icon}
      {children}
      {!loading && iconRight}
    </button>
  );
}

export function ButtonLink({ variant = 'primary', size = 'md', className, icon, iconRight, children, ...rest }: ComponentProps<typeof Link> & Omit<Extra, 'loading'> & { children: ReactNode }) {
  return (
    <Link {...rest} data-tone={variant === 'accent' ? 'accent' : undefined} className={buttonClass(variant, size, className)}>
      {icon}{children}{iconRight}
    </Link>
  );
}

/** Activity indicator for buttons only (pages use skeletons). A short beam orbiting a hairline ring. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('size-3.5 animate-spin [animation-duration:900ms]', className)} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
      <path d="M14.25 8A6.25 6.25 0 0 0 8 1.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}
