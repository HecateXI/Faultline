import type { Metadata } from 'next';
import Link from 'next/link';
import { ServerLog } from '@/components/marketing/bot/server-log';
import s from '@/components/marketing/bot/bot.module.css';
import { CodeBlock } from '@/components/marketing/forms/code-block';
import { OptOutForm } from '@/components/marketing/forms/optout-form';
import { Frame } from '@/components/marketing/layout';
import { SITE, botUserAgentToken, pageMeta } from '@/components/marketing/site';
import { VIEWPORTS } from '@/engine/types';
import { FREE_SCAN_LIMITS, PLANS } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: `${SITE.botName}: what it does and how to block it`,
  description: `${SITE.botName} is the read-only scanner behind ${SITE.name}. What it does on your site, what it never does, the User-Agent it sends, the robots.txt lines that block it, and an opt-out form.`,
  path: '/bot',
});

const all = Object.values(PLANS);
const maxPages = Math.max(...all.map((p) => p.scan.maxPages));
const maxMinutes = Math.max(...all.map((p) => p.scan.maxDurationMs)) / 60000;
const minDelay = Math.min(...all.map((p) => p.scan.perHostDelayMs), FREE_SCAN_LIMITS.perHostDelayMs) / 1000;

const DOES = [
  ['Reads robots.txt first', 'and stays out of anything it disallows for its name or for all crawlers.'],
  ['Opens public pages in a real browser', `at phone size (${VIEWPORTS.mobile.width} × ${VIEWPORTS.mobile.height}) and desktop size (${VIEWPORTS.desktop.width} × ${VIEWPORTS.desktop.height}), and takes screenshots.`],
  ['Follows links on your own site', 'from the address it was given, to a small, fixed number of pages.'],
  ['Checks that links and images answer', 'with one request per address, internal links first.'],
  ['Records what a visitor would see', 'load times, error messages, script errors and the visible text.'],
];
const NEVER = [
  ['Submits a form', 'contact, booking, newsletter, search, checkout: none of them.'],
  ['Logs in or creates an account', 'and it leaves pages behind a password alone.'],
  ['Clicks anything that could change something', 'no add-to-cart, no booking step, no payment.'],
  ['Probes for weaknesses', 'no guessed addresses such as /admin, no unusual inputs, no port scans.'],
  ['Hides what it is', 'no rotating addresses, no disguised User-Agent, no CAPTCHA solving.'],
];

export default function BotPage() {
  const token = botUserAgentToken();
  const robotsAll = `User-agent: ${SITE.botName}\nDisallow: /`;
  const robotsPart = `User-agent: ${SITE.botName}\nDisallow: /members/\nDisallow: /checkout/`;
  return (
    <>
      {/* ------------------------------------------------ intro */}
      <Frame as="header" className="pb-14 pt-16 md:pt-24 lg:pb-20">
        <p className="title text-lg text-ink-2">{SITE.botName}</p>
        <div className="mt-4 grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h1 className="display-l max-w-[13ch] text-ink">It looks. It never touches.</h1>
            <p className="lede mt-7 max-w-[34rem]">
              {SITE.botName} is the scanner behind {SITE.name}. It visits public websites the way a customer would, so the business behind them can see what is broken. This page says exactly what it does, how to recognise it and how to keep it out.
            </p>
          </div>
          <div className="self-end lg:col-span-4 lg:col-start-9">
          <p id="bot-limits" className="border-t border-line-strong py-3 text-sm font-[600] text-ink">Per scan, at most</p>
          <dl aria-labelledby="bot-limits">
            {[
              ['Pages visited', `${FREE_SCAN_LIMITS.maxPages} to ${maxPages}`],
              ['Duration', `${FREE_SCAN_LIMITS.maxDurationMs / 1000} s to ${maxMinutes} min`],
              ['Pause between requests', `${minDelay} s or more`],
              ['Forms submitted', '0'],
              ['Logins attempted', '0'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-line py-2.5">
                <dt className="text-sm text-ink-2">{k}</dt><dd className="text-sm font-[600] tabular text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          </div>
        </div>
      </Frame>

      {/* ------------------------------------------------ the log */}
      <section aria-labelledby="log-title" className="border-y border-line bg-surface">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 py-16 md:py-24 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 id="log-title" className="display-s max-w-[14ch] text-ink">A visit, as your server sees it.</h2>
            <p className="mt-5 max-w-[26rem] text-md leading-7 text-ink-2">
              robots.txt first, then a few pages at a polite pace, then one quick check per link. Switch the example’s robots.txt to see where it stops.
            </p>
            <p className="mt-4 max-w-[26rem] text-sm leading-6 text-ink-3">
              It does not crawl the web on its own. Every visit starts with a person: someone asked for a free report on the address, the site is monitored from an account, or our team looked at the public site before getting in touch.
            </p>
          </div>
          <div className="min-w-0 lg:col-span-7 lg:col-start-6"><ServerLog userAgent={token} /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ does / never */}
      <section aria-labelledby="does-title" className="py-section">
        <Frame>
          <h2 id="does-title" className="display-m max-w-[18ch] text-ink">What it does, and what it never does.</h2>
          <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-12 md:grid-cols-2">
            <div>
              <h3 className="title border-b-2 border-ink pb-3 text-xl text-ink">Does</h3>
              <ul>
                {DOES.map(([t, d]) => (
                  <li key={t} className="border-b border-line py-4">
                    <p className="text-md font-[600] text-ink">{t}</p>
                    <p className="mt-0.5 text-sm leading-6 text-ink-2">{d}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="title border-b-2 border-dashed border-ink pb-3 text-xl text-ink">Never</h3>
              <ul>
                {NEVER.map(([t, d]) => (
                  <li key={t} className={`${s.neverRow} border-b border-line py-4`}>
                    <p className="text-md font-[600] text-ink"><span className={s.never}>{t}</span></p>
                    <p className="mt-0.5 text-sm leading-6 text-ink-2">{d}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Frame>
      </section>

      {/* ------------------------------------------------ recognise + block */}
      <section aria-labelledby="ua-title" className="border-t border-line py-section">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-16 lg:grid-cols-2">
          <div className="min-w-0">
            <h2 id="ua-title" className="display-s max-w-[16ch] text-ink">It says who it is in every request.</h2>
            <p className="mt-5 max-w-[30rem] text-md leading-7 text-ink-2">The User-Agent header carries this token, with a link back to this page.</p>
            <CodeBlock className="mt-6" label="User-Agent contains" code={token} />
            <p className="mt-4 max-w-[30rem] text-sm leading-6 text-ink-3">
              A User-Agent is easy to copy, so it proves little on its own. A published list of the addresses the scanner connects from is planned. If something using this name misbehaves on your site, <Link href="/contact" className="link">tell us</Link>.
            </p>
          </div>
          <div className="min-w-0">
            <h2 className="display-s max-w-[16ch] text-ink">Two lines in robots.txt keep it out.</h2>
            <p className="mt-5 max-w-[30rem] text-md leading-7 text-ink-2">
              It reads <span className="mono text-[0.9375rem] text-ink">/robots.txt</span> at the start of every scan, so a change applies from the next one. A blocked site is reported as not scanned, never as broken.
            </p>
            <CodeBlock className="mt-6" label="Keep it out of the whole site" code={robotsAll} />
            <CodeBlock className="mt-3" label="Keep it out of some sections" code={robotsPart} />
            <p className="mt-4 text-sm leading-6 text-ink-3">Rules for all crawlers (<span className="mono text-[0.8125rem] text-ink">User-agent: *</span>) apply to it as well.</p>
          </div>
        </Frame>
      </section>

      {/* ------------------------------------------------ opt out */}
      <section id="opt-out" aria-labelledby="optout-title" className="scroll-mt-20 border-t border-line bg-surface">
        <Frame className="grid grid-cols-1 gap-x-10 gap-y-10 py-16 md:py-24 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 id="optout-title" className="display-s max-w-[16ch] text-ink">Or ask us to leave your domain alone.</h2>
            <p className="mt-5 max-w-[28rem] text-md leading-7 text-ink-2">
              If you cannot edit robots.txt, send a request here. We check it by hand and confirm by email. From then on nobody can scan the domain or its subdomains with {SITE.name}, including our own team.
            </p>
            <p className="mt-4 max-w-[28rem] text-sm leading-6 text-ink-3">Anyone could type any domain into a form, so requests are reviewed before they take effect. robots.txt needs no review.</p>
          </div>
          <div className="min-w-0 lg:col-span-6 lg:col-start-7"><OptOutForm /></div>
        </Frame>
      </section>
    </>
  );
}
