import { Loading, RowsSkeleton, TitleSkeleton } from '@/components/app/skeletons';

export default function SitesLoading() {
  return <Loading label="Loading sites"><TitleSkeleton actions /><RowsSkeleton rows={6} tall /></Loading>;
}
