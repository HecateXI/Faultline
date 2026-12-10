import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, type LegalSection } from '@/components/marketing/legal';
import { SITE, historyLabel, pageMeta } from '@/components/marketing/site';
import { PLANS } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'Privacy notice (draft)',
  description: `Draft privacy notice for ${SITE.name}: what is collected when you scan a site, create an account or contact us, how long it is kept, and your rights. Pending legal review.`,
  path: '/privacy',
});

const days = Object.values(PLANS).map((p) => p.historyDays);

const SECTIONS: LegalSection[] = [
  { id: 'what', title: 'What this covers', body: <>
    <p>This notice covers the {SITE.name} website, the free scan, accounts and the scanner itself ({SITE.botName}). It explains what is stored about you and about the websites that are scanned.</p>
  </> },
  { id: 'scan', title: 'When you start a scan', body: <>
    <p>We store the address you entered and what the scanner saw on the public pages it visited: screenshots, page addresses, visible text, load times and errors. Public pages can contain personal data, for example names or photos on a team page; we keep that only as part of the report.</p>
    <p>Your IP address is not stored. A keyed hash of it is kept to apply rate limits and prevent abuse.</p>
  </> },
  { id: 'account', title: 'When you create an account', body: <>
    <p>We store your name, email address, a hash of your password (never the password itself) and the sites, scans and issues of your workspace. Sign-ins use a cookie that holds a random token; we keep only a hash of that token, with a hashed address and the browser description your browser sends.</p>
    <p>Sign-ins, failed sign-ins and important changes are recorded in an audit log with the time and a hashed address, for security.</p>
  </> },
  { id: 'contact', title: 'When you contact us or ask to opt out', body: <>
    <p>We store what you send: your name, email address, company and message, or the domain, email address and note of an opt-out request. We use it to reply and, for opt-outs, to confirm and keep the domain excluded.</p>
  </> },
  { id: 'scanned', title: 'If your website was scanned', body: <>
    <p>The scanner reads public pages only. It does not submit forms, log in or buy. You can block it with robots.txt or ask us to exclude your domain on the <Link href="/bot">scanner page</Link>.</p>
  </> },
  { id: 'retention', title: 'How long data is kept', body: <>
    <ul>
      <li>Reports from the free scan, with their screenshots: 30 days, then deleted.</li>
      <li>Scans in an account: for the plan’s history period ({historyLabel(Math.min(...days))} to {historyLabel(Math.max(...days))}); the latest scan of each site is kept while the site is in the account.</li>
      <li>Account data: until the account or workspace is deleted.</li>
      <li>Messages and opt-out requests: as long as needed to handle them, and opt-outs for as long as they apply.</li>
    </ul>
  </> },
  { id: 'cookies', title: 'Cookies and local storage', body: <>
    <p>A sign-in cookie is set only when you sign in. Your choice of light or dark theme is kept in your browser’s local storage and never sent to us. There are no advertising cookies.</p>
  </> },
  { id: 'sharing', title: 'Who else sees data', body: <>
    <p>A report can be opened by anyone who has its link; links from an account can expire and be withdrawn. Scan data is not sent to an AI provider. The hosting and storage providers that process data for us will be listed here by name; hosting in the EU is planned.</p>
  </> },
  { id: 'rights', title: 'Your rights', body: <>
    <p>You can ask for a copy of your data, for corrections or for deletion. A workspace owner can download an export of what is stored for the workspace. For anything else, <Link href="/contact">write to us</Link>; a person replies.</p>
  </> },
];

export default function PrivacyPage() {
  return <LegalPage title="Privacy notice" version="Draft · last changed December 2026" lead={<p>What {SITE.name} stores, why, and for how long, in plain words.</p>} sections={SECTIONS} />;
}
