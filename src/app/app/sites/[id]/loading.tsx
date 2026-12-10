import { Loading, TitleSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function SiteLoading() {
  return (
    <Loading label="Loading the site">
      <TitleSkeleton badges actions />
      <div className="mb-8 flex gap-4 border-b border-line pb-3" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-4 w-16" />)}</div>
      <div className="grid gap-12 lg:grid-cols-[13rem_minmax(0,1fr)]" aria-hidden="true">
        <Skeleton className="size-[152px] rounded-full" />
        <div><Skeleton className="h-5 w-40" /><Skeleton className="mt-4 h-56 md:h-64" /></div>
      </div>
    </Loading>
  );
}
