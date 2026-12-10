import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { EXAMPLE } from '@/components/marketing/demo/example';

/**
 * Device frames for the miniature site. They size themselves to their parent's width (container units), so
 * the same frame works in the 3D stage, in flow scenes and in the demo. Frames use our own tokens (steel and
 * surfaces); the screen inside keeps the fictional site's palette. Decorative (aria-hidden by the caller).
 */
export function BrowserFrame({ path, children, className, style, ...data }: { path: string; children: ReactNode; className?: string; style?: CSSProperties } & Record<`data-${string}`, string>) {
  return (
    <div {...data} className={cn('@container relative [transform-style:preserve-3d]', className)} style={style}>
      <div className="relative flex h-[4.4cqw] items-center gap-[1.4cqw] rounded-t-[0.9cqw] border border-b-0 border-line-strong bg-surface-2 px-[1.4cqw]">
        <span className="flex gap-[0.7cqw]" aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className="block size-[1cqw] rounded-full bg-line-strong" />)}
        </span>
        <span className="mono flex h-[2.7cqw] min-w-0 flex-1 items-center truncate rounded-[0.5cqw] bg-surface px-[1.2cqw] text-[1.45cqw] leading-none text-ink-2">
          {EXAMPLE.host}<span className="text-ink-3">{path === '/' ? '' : path}</span>
        </span>
      </div>
      <div className="relative border border-line-strong [transform-style:preserve-3d]">{children}</div>
    </div>
  );
}

export function PhoneFrame({ children, className, style, ...data }: { children: ReactNode; className?: string; style?: CSSProperties } & Record<`data-${string}`, string>) {
  // The outer element is the size container; the bezel inside measures itself in cqw against it.
  return (
    <div {...data} className={cn('@container relative [transform-style:preserve-3d]', className)} style={style}>
      <div className="relative rounded-[15cqw] p-[4.2cqw] [transform-style:preserve-3d]" style={{ background: 'var(--steel-2)', boxShadow: 'inset 0 0 0 1px color-mix(in oklab, var(--steel) 70%, transparent)' }}>
        <div className="relative [transform-style:preserve-3d]">{children}</div>
      </div>
    </div>
  );
}
