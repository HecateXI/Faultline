import type { Metadata } from 'next';
import Link from 'next/link';
import { Frame } from '@/components/marketing/layout';
import { Gate } from '@/components/marketing/security/gate';
import s from '@/components/marketing/security/security.module.css';
import { SITE, historyLabel, pageMeta } from '@/components/marketing/site';
import { cn } from '@/lib/cn';
import { FREE_SCAN_LIMITS, FREE_SCAN_RATE, PLANS } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'Security',
  description: `How ${SITE.name} fences in its scanner, keeps each customer's data separate, and handles the data a scan produces. What is in place today, and what is planned.`,
  path: '/security',
});

type Status = 'In place' | 'Planned';
interface Item { status: Status; title: string; body: string }

const historyDays = Object.values(PLANS).map((p) => p.historyDays);

const GROUPS: Array<{ id: string; title: string; intro: string; items: Item[] }> = [
  {
    id: 'scanner', title: 'The scanner is fenced in',
    intro: 'Anyone can type an address into the scan field, so the scanner must never be usable to reach something it should not.',
    items: [
      { status: 'In place', title: 'Separate worker process', body: 'Scans run in a worker process apart from the website and the dashboard, which only ever read the results.' },
      { status: 'In place', title: 'Public addresses only', body: 'Every connection the scanning browser makes is checked first. Private and internal network ranges, loopback, link-local and cloud metadata addresses, single-label and reserved host names are refused.' },
      { status: 'In place', title: 'No DNS tricks', body: 'Each host name is resolved and checked once per scan, and connections go to exactly the addresses that were checked. A name cannot be switched to an internal address halfway through.' },
      { status: 'In place', title: 'One way out', body: 'The browser can only reach the network through a per-scan proxy that applies these checks to every request, including redirects, frames, workers and WebSockets.' },
      { status: 'In place', title: 'Web ports only', body: 'Connections are limited to the ports websites use: 80, 443, 8080 and 8443.' },
      { status: 'In place', title: 'Read-only by design', body: 'Public scans navigate and observe. They never submit forms, log in or press controls that change something, and they do not test for vulnerabilities.' },
    ],
  },
  {
    id: 'limits', title: 'Every scan is small and rate-limited',
    intro: 'Limits protect the sites being scanned as much as they protect us.',
    items: [
      { status: 'In place', title: 'Hard caps per scan', body: `A free scan visits at most ${FREE_SCAN_LIMITS.maxPages} pages and stops after ${FREE_SCAN_LIMITS.maxDurationMs / 1000} seconds. The largest plan allows ${Math.max(...Object.values(PLANS).map((p) => p.scan.maxPages))} pages and ${Math.max(...Object.values(PLANS).map((p) => p.scan.maxDurationMs)) / 60000} minutes. Link checks are capped too.` },
      { status: 'In place', title: 'Free scan limits', body: `Without an account: ${FREE_SCAN_RATE.perIpPerHour} new scans per hour and ${FREE_SCAN_RATE.perIpPerDay} per day from one connection, ${FREE_SCAN_RATE.perHostPerDay} per website per day, and a global ceiling per hour. A site scanned in the last day is not scanned again: the existing report is reused.` },
      { status: 'In place', title: 'Opt-outs are enforced', body: 'Domains whose owners opted out are refused before a scan is queued, including for our own team. robots.txt is honoured on every scan.' },
    ],
  },
  {
    id: 'tenancy', title: 'Customers are kept apart by the database',
    intro: 'Isolation does not depend on every query remembering a filter.',
    items: [
      { status: 'In place', title: 'Row-level security', body: 'Every table that holds customer data has PostgreSQL row-level security. The web application connects with a database role that cannot bypass it, and each request is scoped to one organisation.' },
      { status: 'In place', title: 'Roles inside a workspace', body: 'Owner, admin, member and viewer. Actions such as revoking a shared link or exporting data are limited to the roles that need them.' },
      { status: 'In place', title: 'Audit log', body: 'Sign-ins, failed sign-ins, changes to sites, shared links and data exports are recorded with the account and the time.' },
    ],
  },
  {
    id: 'accounts', title: 'Accounts and sessions',
    intro: 'Plain, well-understood mechanisms.',
    items: [
      { status: 'In place', title: 'Passwords', body: 'Hashed with argon2id at the OWASP-recommended settings. Minimum length of 10 characters. Sign-in is rate-limited per address and per account, and responds the same way whether or not an account exists.' },
      { status: 'In place', title: 'Sessions', body: 'A random token in an httpOnly, SameSite cookie. Only a hash of the token is stored, so a copy of the database cannot be used to sign in.' },
      { status: 'In place', title: 'Cross-site requests', body: 'Requests that change something are refused unless they come from this site.' },
    ],
  },
  {
    id: 'data', title: 'Data a scan produces',
    intro: 'Screenshots and text from public pages can contain personal data, so we keep as little as we can, for as short as we can.',
    items: [
      { status: 'In place', title: 'Free scans expire', body: 'A report from the home page scan is reachable for 30 days through its link and is then deleted with its screenshots.' },
      { status: 'In place', title: 'History has a limit', body: `On a plan, scans older than its history window (${historyLabel(Math.min(...historyDays))} to ${historyLabel(Math.max(...historyDays))}) are deleted automatically, except each site’s latest scan.` },
      { status: 'In place', title: 'Private report links', body: 'A report link contains a long random token. Links from an account can be given an expiry date and switched off. There is no public list of scanned sites.' },
      { status: 'In place', title: 'Scanned content is treated as untrusted', body: 'Text taken from a website is shown as text, never run as code or rendered as HTML.' },
      { status: 'In place', title: 'No raw IP addresses', body: 'Addresses are stored only as keyed hashes, for rate limiting and abuse prevention.' },
      { status: 'In place', title: 'Export and delete', body: 'A workspace owner can export everything stored for the workspace. When a workspace is deleted on request, its sites, scans, screenshots and history are removed with it.' },
      { status: 'In place', title: 'AI is off', body: 'No scan data is sent to an AI provider. Optional AI-written explanations may come later, off by default and clearly labelled.' },
      { status: 'Planned', title: 'Hosting in the EU', body: 'Production database and screenshot storage with an EU provider, with the providers listed by name.' },
      { status: 'Planned', title: 'Data processing agreement', body: 'A standard agreement for customers, with the list of sub-processors.' },
      { status: 'Planned', title: 'Published scanner addresses', body: 'A fixed list of the IP addresses the scanner connects from.' },
    ],
  },
];

export default function SecurityPage() {
  const all = GROUPS.flatMap((g) => g.items);
  const inPlace = all.filter((i) => i.status === 'In place').length;
  const planned = all.length - inPlace;
  return (
    <>
      <Frame as="header" className="pb-14 pt-16 md:pt-24 lg:pb-20">
        <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="display-l max-w-[13ch] text-ink">What is in place, and what is not yet.</h1>
            <p className="lede mt-7 max-w-[36rem]">
              {SITE.name} visits other people’s websites and stores what it finds, so it has to be careful in two directions. This page lists the measures that exist in the product today and marks the ones that are planned. It is a description, not a certification.
            </p>
          </div>
          <dl className="grid grid-cols-2 self-end border-t border-line-strong lg:col-span-4 lg:col-start-9">
            <div className="py-4 pr-4"><dt className="text-sm text-ink-2">In place</dt><dd className="numeral mt-1 text-4xl text-ink">{inPlace}</dd></div>
            <div className="border-l border-line py-4 pl-5"><dt className="text-sm text-ink-2">Planned</dt><dd className="numeral mt-1 text-4xl text-ink-3">{planned}</dd></div>
            <div className="col-span-2 border-t border-line py-3 text-sm text-ink-2"><dt className="inline">Certifications claimed: </dt><dd className="inline">none.</dd></div>
          </dl>
        </div>
      </Frame>

      <section aria-labelledby="gate-title" className="border-y border-line bg-surface">
        <Frame className="py-16 md:py-24">
          <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-12">
            <h2 id="gate-title" className="display-m max-w-[14ch] text-ink lg:col-span-6">The scanner only goes where the public goes.</h2>
            <p className="body-lg max-w-[32rem] lg:col-span-5 lg:col-start-8 lg:pt-2">
              Anyone can type an address into the scan field, so every address is checked before the browser may connect, and again for every request it makes. These are real verdicts from that check.
            </p>
          </div>
          <div className="mt-12"><Gate /></div>
        </Frame>
      </section>

      <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 py-section lg:grid-cols-12">
        <nav aria-label="Security sections" className="lg:col-span-3">
          <ol className="border-t border-line-strong lg:sticky lg:top-24">
            {GROUPS.map((g, i) => (
              <li key={g.id} className="border-b border-line">
                <a href={`#${g.id}`} className="group grid min-h-12 grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2 py-2 text-md text-ink-2 hover:text-ink">
                  <span className="numeral text-sm text-ink-3" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span className="font-[560] transition-transform duration-(--dur-base) ease-settle group-hover:translate-x-1">{g.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="min-w-0 space-y-20 lg:col-span-8 lg:col-start-5">
          {GROUPS.map((g, i) => (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="scroll-mt-24">
              <h2 id={`${g.id}-title`} className="display-s flex items-baseline gap-4 text-ink">
                <span className="numeral text-xl text-ink-3" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{g.title}
              </h2>
              <p className="mt-3 max-w-[38rem] text-md leading-7 text-ink-2">{g.intro}</p>
              <ul className="mt-6 border-t border-line-strong">
                {g.items.map((it) => (
                  <li key={it.title} className="grid grid-cols-1 gap-x-6 gap-y-2 border-b border-line py-5 sm:grid-cols-[7rem_minmax(0,1fr)]">
                    <div className="sm:pt-0.5"><span className={s.tag} data-s={it.status === 'In place' ? 'in' : 'planned'}>{it.status}</span></div>
                    <div>
                      <h3 className={cn('text-md font-[600]', it.status === 'Planned' ? 'text-ink-2' : 'text-ink')}>{it.title}</h3>
                      <p className="mt-1 max-w-[40rem] text-sm leading-6 text-ink-2">{it.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section aria-labelledby="disclose-title" className="border-l-2 border-ink pl-5">
            <h2 id="disclose-title" className="title text-xl text-ink">Found a vulnerability in {SITE.name}?</h2>
            <p className="mt-2 max-w-[40rem] text-md leading-7 text-ink-2">
              Tell us through the <Link href="/contact" className="link">contact form</Link> and say so in the first line. Describe the problem without exploit details; we reply to arrange a safe way to share them. Please do not test against other customers’ data or degrade the service.
            </p>
          </section>
        </div>
      </Frame>
    </>
  );
}
