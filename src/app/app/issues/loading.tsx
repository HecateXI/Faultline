import { Loading, RowsSkeleton, TitleSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function IssuesLoading() {
  return (
    <Loading label="Loading issues">
      <TitleSkeleton />
      <div className="mb-5 space-y-4" aria-hidden="true">
        <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8 w-20" />)}</div>
        <div className="flex flex-wrap gap-2"><Skeleton className="h-8 w-64" /><Skeleton className="h-8 w-32" /><Skeleton className="h-8 w-32" /><Skeleton className="h-8 w-32" /></div>
      </div>
      <RowsSkeleton rows={8} tall />
    </Loading>
  );
}
