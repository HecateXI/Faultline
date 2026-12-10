'use client';

import { ErrorView } from '@/components/marketing/fault/error-view';

/* Marketing error boundary: renders inside the marketing layout, so the header, <main> and footer stay. */
export default function MarketingError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  return <ErrorView error={error} retry={retry ?? reset ?? (() => window.location.reload())} />;
}
