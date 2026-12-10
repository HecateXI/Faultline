import { Loading } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function SettingsLoading() {
  return (
    <Loading label="Loading settings">
      {[0, 1].map((i) => (
        <div key={i} className="grid gap-10 border-t border-line pt-6 pb-10 lg:grid-cols-[15rem_minmax(0,1fr)]" aria-hidden="true">
          <div><Skeleton className="h-3.5 w-24" /><Skeleton className="mt-2 h-2.5 w-40" /></div>
          <div className="max-w-md space-y-4"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8 w-24" /></div>
        </div>
      ))}
    </Loading>
  );
}
