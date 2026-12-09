import { LogoMark } from '@/components/brand/logo';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';

/** Mark + name. The name comes from BRAND (a codename until the brand check is done). */
export function Wordmark({ className, size = 20 }: { className?: string; size?: number }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-ink', className)}>
      <LogoMark size={size} />
      <span className="text-[15px] font-semibold tracking-[-0.02em]">{BRAND.name}</span>
    </span>
  );
}
