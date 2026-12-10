'use client';
/**
 * GlassSurface: the Liquid Glass material as a component. Five materials (docs/LIQUID_AURORA.md section 5):
 *   clear   controls over rich backgrounds (labels only, >= 14 px / 560)
 *   frost   anything carrying text (default)
 *   smoke   light ink in both themes (toasts, consoles, dialogs over busy scenes)
 *   iris    selection and the one signature element per view (spectral edge that turns toward the cursor)
 *   optical lenses (never text)
 * `interactive` = the specular gathers toward the cursor and a glint runs along the rim (engine tracking).
 * `refract` = SVG displacement refraction at the curved rim (Chromium, capable GPU; others keep the CSS tier).
 * `adapt` = floating surfaces: frost over content, clear over the field, drop light tinted by the section.
 * Server-renders the full CSS material; the engine only enhances.
 */
import { useRef, type ComponentPropsWithoutRef, type ElementType, type Ref } from 'react';
import { cn } from '@/lib/cn';
import type { RefractOptions } from './engine/controller';
import { mergeRefs, useGlass } from './hooks';

export type GlassMaterial = 'clear' | 'frost' | 'smoke' | 'iris' | 'optical';
export type GlassShape = 'default' | 'round' | 'capsule';

export const glassClass = (material: GlassMaterial = 'frost', shape: GlassShape = 'default', className?: string) =>
  cn('lg', `lg-${material}`, shape === 'round' && 'lg-round', shape === 'capsule' && 'lg-capsule', className);

type Props<T extends ElementType> = {
  as?: T;
  material?: GlassMaterial;
  shape?: GlassShape;
  interactive?: boolean;
  refract?: boolean | RefractOptions;
  adapt?: boolean;
  ref?: Ref<HTMLElement>;
} & Omit<ComponentPropsWithoutRef<T>, 'as'>;

export function GlassSurface<T extends ElementType = 'div'>({ as, material = 'frost', shape = 'default', interactive = false, refract = false, adapt = false, className, ref, ...rest }: Props<T>) {
  const own = useRef<HTMLElement>(null);
  const refractOpts: RefractOptions | false = refract === true ? { priority: 4 } : refract || false;
  useGlass(own, { track: interactive ? { radius: 120 } : false, refract: refractOpts, adapt });
  const Tag = (as ?? 'div') as ElementType;
  return (
    <Tag
      {...rest}
      ref={mergeRefs(own, ref)}
      data-lg-live={interactive ? '' : undefined}
      data-lg-adapt={adapt ? '' : undefined}
      className={glassClass(material, shape, className)}
    />
  );
}
