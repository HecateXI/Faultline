import Link from 'next/link';
import { IconUntested } from '@/components/icons';
import { buttonClass } from '@/components/ui/button';

/** Unknown ids and ids that belong to another organization look the same: not found (existence is never revealed). */
export default function AppNotFound() {
  return (
    <div className="max-w-xl py-10">
      <IconUntested size={20} className="text-untested" />
      <h1 className="title mt-4 text-2xl text-ink">Not found in this organization</h1>
      <p className="mt-2 text-base text-ink-2">The link may be wrong, the item may have been deleted, or it belongs to another organization. If you are a member of several, switch organization and try again.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/app" className={buttonClass('primary')}>Go to the overview</Link>
        <Link href="/app/sites" className={buttonClass('secondary')}>Sites</Link>
      </div>
    </div>
  );
}
