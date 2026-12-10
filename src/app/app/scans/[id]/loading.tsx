import { Loading, TitleSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function ScanLoading() {
  return (
    <Loading label="Loading the scan">
      <TitleSkeleton badges />
      <div className="grid gap-8 border-t border-line-strong pt-8 md:grid-cols-[14rem_minmax(0,1fr)]" aria-hidden="true">
        <Skeleton className="size-[196px] rounded-full" />
        <div><Skeleton className="h-7 w-3/4" /><Skeleton className="mt-4 h-3.5" /><Skeleton className="mt-2 h-3.5 w-5/6" /><Skeleton className="mt-2 h-3.5 w-2/3" /></div>
      </div>
    </Loading>
  );
}
