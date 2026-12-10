/** A settings section: title and one line of context on the left, the controls on the right. */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function SettingsSection({ id, title, children, note, tone = 'default', className }: { id: string; title: string; note?: ReactNode; children: ReactNode; tone?: 'default' | 'danger'; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn('grid gap-x-10 gap-y-4 border-t pt-6 pb-10 lg:grid-cols-[15rem_minmax(0,1fr)]', tone === 'danger' ? 'border-critical/50' : 'border-line', className)}>
      <div>
        <h2 id={id} className={cn('text-sm font-[600]', tone === 'danger' ? 'text-critical-ink' : 'text-ink')}>{title}</h2>
        {note && <div className="mt-1 max-w-[34ch] text-xs text-ink-3">{note}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
