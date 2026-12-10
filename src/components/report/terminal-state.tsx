/**
 * A scan that ended without a report: blocked (robots.txt, bot protection, unreachable, not scannable,
 * opted out), failed on our side, or canceled. It says plainly that nothing was tested and what the visitor
 * can do next. No score, no findings, no placeholders. Server component.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconUntested } from '@/components/icons';
import { FractureDivider } from '@/components/ui/fracture-divider';
import { BRAND } from '@/lib/brand';
import { blockedMessage } from '@/server/scans/persist';
import type { ReportScan } from '@/server/report/types';
import { RescanButton } from './actions';
import { formatDateTime } from './format';

type Reason = 'unreachable' | 'robots_disallowed' | 'forbidden_target' | 'opted_out' | 'bot_protection';
const REASONS: Reason[] = ['unreachable', 'robots_disallowed', 'forbidden_target', 'opted_out', 'bot_protection'];

type Kind = Reason | 'failed' | 'canceled' | 'blocked';

/** The stored error is the visitor-facing message the worker wrote; map it back to its reason. */
export function terminalKind(scan: Pick<ReportScan, 'status' | 'error'>): Kind {
  if (scan.status === 'failed') return 'failed';
  if (scan.status === 'canceled') return 'canceled';
  return REASONS.find((r) => scan.error !== null && blockedMessage(r) === scan.error) ?? 'blocked';
}

interface Copy { title: string; lede: string; next: ReactNode; rescan: boolean }

function copyFor(kind: Kind, host: string, product: boolean): Copy {
  const bot = product ? <Link href="/bot" className="link">how our scanner identifies itself</Link> : 'how the scanner identifies itself';
  switch (kind) {
    case 'robots_disallowed': return {
      title: 'This website asked us not to look.',
      lede: 'Its robots.txt file tells automated visitors to stay away, and we follow it. We did not open a single page.',
      next: <>If <span className="mono">{host}</span> is your website and you want it checked, allow our scanner in robots.txt. See {bot}.</>,
      rescan: false,
    };
    case 'bot_protection': return {
      title: 'This website turned our scanner away.',
      lede: 'A firewall or bot protection answered instead of the website, so there was nothing we could honestly check.',
      next: <>If it is your website, you can let our scanner through in your protection settings. See {bot}.</>,
      rescan: false,
    };
    case 'unreachable': return {
      title: 'We could not reach this website.',
      lede: 'The address did not answer, or did not answer in time. That can be a typo, a site that is down, or a site that is not public yet.',
      next: <>Check that <span className="mono">{host}</span> opens in your browser, then try again.</>,
      rescan: true,
    };
    case 'forbidden_target': return {
      title: 'This address cannot be scanned.',
      lede: 'We only visit public websites. Private network addresses and addresses that point inside a network are refused before any request is made.',
      next: <>Use the public address of the website, for example <span className="mono">www.example.com</span>.</>,
      rescan: false,
    };
    case 'opted_out': return {
      title: 'The owner asked us not to scan this website.',
      lede: 'We keep a list of websites whose owners have opted out, and we respect it without exceptions.',
      next: product ? <>If you own this website and want to allow scans again, <Link href="/bot#opt-out" className="link">contact us from the opt-out page</Link>.</> : 'If you own this website, contact the sender of this report.',
      rescan: false,
    };
    case 'failed': return {
      title: 'Something went wrong on our side.',
      lede: 'The scan stopped before it could finish. This says nothing about the website: the fault is ours, and no partial results are shown.',
      next: 'Try again in a minute. If it keeps happening, the site may be too slow to finish within the time limit.',
      rescan: true,
    };
    case 'canceled': return {
      title: 'This scan was stopped.',
      lede: 'It was canceled before it finished, so there is no report.',
      next: 'You can start a new scan at any time.',
      rescan: true,
    };
    default: return {
      title: 'This website could not be scanned.',
      lede: 'The scan ended before any page could be checked.',
      next: 'You can try again later.',
      rescan: true,
    };
  }
}

export function TerminalState({ scan, product }: { scan: ReportScan; product: boolean }) {
  const kind = terminalKind(scan);
  const c = copyFor(kind, scan.hostname, product);
  const when = formatDateTime(scan.finishedAt ?? scan.startedAt ?? scan.queuedAt);
  return (
    <section aria-labelledby="report-title" className="mx-auto max-w-content px-gutter pb-20 pt-14 md:pb-28 md:pt-24">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-3">
        <IconUntested size={15} className="text-untested" />
        <span>{kind === 'failed' ? 'Scan failed' : kind === 'canceled' ? 'Scan canceled' : 'Not scanned'}</span>
        <span aria-hidden="true">·</span>
        <span className="mono break-all text-ink-2">{scan.hostname}</span>
      </p>
      <h1 id="report-title" tabIndex={-1} className="display-l mt-4 max-w-[18ch] text-balance text-ink outline-none">{c.title}</h1>
      <FractureDivider at={0.38} slip={6} tone="strong" className="mt-10 max-w-[44rem]" />
      <div className="mt-10 grid grid-cols-12 gap-x-4 md:gap-x-8 gap-y-10">
        <div className="col-span-12 md:col-span-7">
          <p className="lede max-w-[46ch]">{c.lede}</p>
          {scan.error && kind === 'blocked' && (
            <p className="mt-5 max-w-[56ch] border-l-2 border-line-strong pl-4 text-sm text-ink-2">{scan.error}</p>
          )}
          <p className="mt-6 max-w-[56ch] text-md text-ink">{c.next}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {c.rescan && product && <RescanButton url={scan.targetUrl} label="Try again" />}
            {product && <Link href="/#scan" className="link inline-flex min-h-11 items-center text-sm">Scan a different website</Link>}
          </div>
        </div>
        <div className="col-span-12 md:col-span-4 md:col-start-9">
          <h2 className="text-sm font-semibold text-ink">What this means</h2>
          <dl className="mt-3 border-t border-line text-sm">
            <Row term="Pages opened" value="None" />
            <Row term="Checks run" value="None" />
            <Row term="Score" value="No score" />
            <Row term="Problems listed" value="None, because nothing was tested" />
            <Row term="When" value={when} />
          </dl>
          <p className="mt-4 text-xs text-ink-3">
            {product ? BRAND.name : 'The scanner'} never guesses: a site that could not be checked is never shown as healthy or as broken.
          </p>
        </div>
      </div>
    </section>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-x-3 border-b border-line py-2.5">
      <dt className="text-ink-3">{term}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}
