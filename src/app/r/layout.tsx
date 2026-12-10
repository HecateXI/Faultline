import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/*
 * Shared reports (/r/<token>). The token is the only key to a report, so these pages are never indexed, never
 * followed, and send no Referer (a link the reader clicks must not carry the token to the scanned site).
 * The page renders its own header/footer and the <main id="main"> landmark (it differs for white-label reports).
 */
export const metadata: Metadata = {
  title: 'Website report',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'no-referrer',
};

export default function ReportLayout({ children }: { children: ReactNode }) {
  return children;
}
