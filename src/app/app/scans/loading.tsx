import { Loading, RowsSkeleton, TitleSkeleton } from '@/components/app/skeletons';

export default function ScansLoading() {
  return <Loading label="Loading scans"><TitleSkeleton /><RowsSkeleton rows={8} /></Loading>;
}
