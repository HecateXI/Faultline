import { Loading, RowsSkeleton, TitleSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/panel';

export default function OverviewLoading() {
  return (
    <Loading label="Loading the overview">
      <TitleSkeleton actions />
      <div className="grid grid-cols-2 gap-px border-y border-line-strong sm:grid-cols-3 lg:grid-cols-5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="px-3 py-3 sm:px-4"><Skeleton className="h-2.5 w-20" /><Skeleton className="mt-2 h-6 w-12" /></div>)}
      </div>
      <ul className="mt-6 divide-y divide-line" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 py-3 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_150px]">
            <div><Skeleton className="h-3.5 w-32" /><Skeleton className="mt-2 h-2.5 w-24" /></div>
            <Skeleton className="col-span-2 row-start-2 h-10 md:col-span-1 md:row-start-auto" />
            <Skeleton className="col-start-2 row-start-1 ml-auto h-6 w-16 md:col-start-auto md:row-start-auto" />
          </li>
        ))}
      </ul>
      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div><Skeleton className="mb-4 h-5 w-24" /><RowsSkeleton rows={5} tall /></div>
        <div><Skeleton className="mb-4 h-5 w-32" /><RowsSkeleton rows={4} /></div>
      </div>
    </Loading>
  );
}
