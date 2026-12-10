import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, type LegalSection } from '@/components/marketing/legal';
import { SITE, pageMeta } from '@/components/marketing/site';

export const metadata: Metadata = pageMeta({
  title: 'Terms of use (draft)',
  description: `Draft terms of use for ${SITE.name}: which sites you may scan, what the report is and is not, early-access plans and billing. Pending legal review.`,
  path: '/terms',
});

const SECTIONS: LegalSection[] = [
  { id: 'service', title: 'The service', body: <>
    <p>{SITE.name} scans public websites the way a visitor would and reports problems it can observe, with evidence. It is in early access: features and prices may change.</p>
  </> },
  { id: 'which', title: 'Which websites you may scan', body: <>
    <p>Scan websites you own, look after, or have a legitimate reason to review, such as an agency preparing a first conversation with a business. Do not use the service to harass a business or to put load on a site. Site owners can block the scanner or opt out at any time, and we respect that.</p>
  </> },
  { id: 'report', title: 'What a report is, and is not', body: <>
    <p>A report describes what one automated visit observed at one moment. Findings marked suspected need a person to confirm them, and some things cannot be tested from outside; the report lists them. A report is not a security audit, an accessibility certification or a guarantee that a site works.</p>
  </> },
  { id: 'plans', title: 'Plans and billing during early access', body: <>
    <p>Online checkout is not live. Paid plans are switched on by hand after we reply to your request and are billed monthly by invoice. Prices are introductory and exclude VAT. Limits per plan are listed on the <Link href="/pricing">pricing page</Link> and enforced by the product.</p>
  </> },
  { id: 'fixes', title: 'Fix-it service', body: <>
    <p>Fixes are not part of a plan. On request we may quote individually for fixing issues; that work needs your separate written agreement and access you choose to give.</p>
  </> },
  { id: 'accounts', title: 'Accounts', body: <>
    <p>Keep your sign-in details to yourself. You are responsible for who you invite to a workspace and for the report links you share.</p>
  </> },
  { id: 'ending', title: 'Ending the service', body: <>
    <p>You can stop at any time and ask us to delete your workspace. We may suspend accounts that misuse the scanner.</p>
  </> },
  { id: 'contact', title: 'Questions', body: <>
    <p>Write to us through the <Link href="/contact">contact page</Link>.</p>
  </> },
];

export default function TermsPage() {
  return <LegalPage title="Terms of use" version="Draft · last changed December 2026" lead={<p>The rules for using {SITE.name}, in plain words.</p>} sections={SECTIONS} />;
}
