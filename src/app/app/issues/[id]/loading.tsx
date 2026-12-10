import { Loading, TitleSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function IssueLoading() {
  return (
    <Loading label="Loading the issue">
      <TitleSkeleton badges />
      <Skeleton className="mb-10 h-14 rounded-xl" />
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" aria-hidden="true">
        <div className="space-y-6">{[0, 1, 2].map((i) => <div key={i}><Skeleton className="h-2.5 w-32" /><Skeleton className="mt-2.5 h-3.5" /><Skeleton className="mt-1.5 h-3.5 w-4/5" /></div>)}</div>
        <Skeleton className="aspect-[16/10]" />
      </div>
    </Loading>
  );
}
