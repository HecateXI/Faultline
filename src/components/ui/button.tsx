import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Buttons (server-safe). The Liquid Glass recipe in CSS only (`.lgb` in src/components/glass/glass.css): a body
 * of glass with a sheen where the light enters, a rim that catches the key light, an inner shadow for
 * thickness, an edge reflection and a specular highlight; pressing compresses the surface on the `press`
 * spring. When the glass engine is running on the page (the glass nav or any glass component installs it),
 * the specular follows the cursor (`data-lg-track`).
 * For the full physical experience (magnetic pull, ripples, perimeter light, loading/success/error states) use
 * `GlassButton` from `@/components/glass` in client components.
 *
 * Variants:
 * - primary   pearl glass with obsidian ink (Nocturne) / smoked glass with light ink (Pearl). Was graphite fill.
 * - accent    turquoise glass. The ONE scan action per view (marketing hero, report CTA).
 * - secondary regular glass + hairline. Everything else that needs a box.
 * - ghost     text only; a glass surface appears on hover (toolbars, inline actions).
 * - danger    destructive actions (critical glass).
 * Sizes: sm 28 px, md 32 px (app default, compact radius), lg 40 px and xl 52 px (marketing: capsules; touch
 * screens raise lg to 44 px).
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

const base = 'lgb relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap font-[560] tracking-[-0.005em] select-none disabled:opacity-45 disabled:pointer-events-none aria-busy:cursor-progress';
const variants: Record<ButtonVariant, string> = {
  primary: 'lgb-primary',
  accent: 'lgb-accent',
  secondary: 'lgb-secondary',
  ghost: 'lgb-ghost',
  danger: 'lgb-danger',
};
const sizes: Record<ButtonSize, string> = {
  sm: 'lgb-sm h-7 px-2.5 text-xs rounded-[7px]',
  md: 'lgb-md h-8 px-3 text-sm rounded-[9px]',
  lg: 'lgb-lg h-10 px-[18px] text-base pointer-coarse:min-h-11',
  xl: 'lgb-xl h-13 px-7 text-md',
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
      data-lg-track=""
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
    <Link {...rest} data-tone={variant === 'accent' ? 'accent' : undefined} data-lg-track="" className={buttonClass(variant, size, className)}>
      {icon}{children}{iconRight}
    </Link>
  );
}

/** Activity indicator for buttons only (pages use skeletons). A bead of light orbiting a faint ring. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn('size-3.5 animate-spin [animation-duration:900ms]', className)} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.5" />
      <path d="M14.25 8A6.25 6.25 0 0 0 8 1.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
