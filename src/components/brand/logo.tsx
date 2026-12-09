import { cn } from '@/lib/cn';

/**
 * Faultline mark: a level trace that slips at a fault. Two strokes on one grid, offset by one unit.
 * Monochrome (currentColor) so it works on any surface; no gradients or effects.
 */
export function LogoMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M2 9.5h8.5l3 5H22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" strokeLinejoin="miter" />
      <path d="M2 14.5h4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" opacity="0.32" />
      <path d="M17.5 9.5H22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" opacity="0.32" />
    </svg>
  );
}

export function Logo({ className, size = 20 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark size={size} />
      <span className="text-[15px] font-semibold tracking-[-0.02em]">Faultline</span>
    </span>
  );
}
