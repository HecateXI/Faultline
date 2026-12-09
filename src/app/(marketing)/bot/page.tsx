import type { Metadata } from 'next';
import Link from 'next/link';
import { CodeBlock } from '@/components/marketing/code-block';
import { Container, Eyebrow, PageHero, Section, SectionHeader, SpecSheet } from '@/components/marketing/layout';
import { OptOutForm } from '@/components/marketing/optout-form';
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
  ['Follows links it finds on your site', 'starting from the address it was given, to a small, fixed number of pages.'],
  ['Checks that links and images answer', 'with one request per address, internal links first.'],
  ['Records what a visitor would see', 'load times, error messages, script errors and the visible text.'],
];
const NEVER = [
  ['Submits a form', 'contact, booking, newsletter, search, checkout: none of them.'],
  ['Logs in or creates an account', 'and it ignores pages behind a password.'],
  ['Clicks anything that could change something', 'no add-to-cart, no booking step, no payment.'],
  ['Probes for vulnerabilities', 'no guessed addresses such as /admin, no unusual inputs, no port scans.'],
  ['Hides what it is', 'no rotating addresses, no disguised User-Agent, no CAPTCHA solving.'],
];

export default function BotPage() {
  const token = botUserAgentToken();
  const robotsAll = `User-agent: ${SITE.botName}\nDisallow: /`;
  const robotsPart = `User-agent: ${SITE.botName}\nDisallow: /members/\nDisallow: /checkout/`;
  return (
    <>
      <PageHero
        eyebrow={SITE.botName}
        title={`The scanner behind ${SITE.name}, and how to stop it.`}
        lead={`${SITE.botName} visits public websites the way a customer would, so that the business behind them can see what is broken. It only looks. This page says exactly what it does, how to recognise it, and how to keep it out.`}
        aside={<SpecSheet title="Per scan, at most" rows={[
          { k: 'Pages visited', v: `${FREE_SCAN_LIMITS.maxPages} to ${maxPages}` },
          { k: 'Duration', v: `${FREE_SCAN_LIMITS.maxDurationMs / 1000} s to ${maxMinutes} min` },
          { k: 'Pause between requests', v: `${minDelay} s or more` },
          { k: 'Forms submitted', v: '0' },
          { k: 'Logins attempted', v: '0' },
          { k: 'robots.txt', v: 'always respected' },
        ]} />}
      />

      <Section labelledBy="why-title" tone="surface" tight>
        <SectionHeader index="01" eyebrow="Why it visited" id="why-title" title="Someone asked for a look at the site.">
          <p>{SITE.botName} does not crawl the web on its own. Every visit starts with a person: someone requested a free report for the address on our home page, the site is monitored from a {SITE.name} account, or our team looked at the public site before getting in touch with the business.</p>
          <p>Whatever the reason, the visit is the same: read-only, small, and identified.</p>
        </SectionHeader>
      </Section>

      <Section labelledBy="does-title">
        <SectionHeader index="02" eyebrow="Behaviour" id="does-title" title="What it does, and what it never does." />
        <div className="mt-12 grid overflow-hidden rounded-lg border border-line bg-line lg:mt-16">
          <div className="grid gap-px lg:grid-cols-2">
            {([['Does', DOES, 'text-pass-ink'], ['Never', NEVER, 'text-critical-ink']] as const).map(([tag, rows, tone]) => (
              <div key={tag} className="bg-surface">
                <h3 className={`mono border-b border-line px-5 py-3 text-2xs uppercase tracking-[0.08em] ${tone}`}>{tag}</h3>
                <ul className="divide-y divide-line">
                  {rows.map(([t, d]) => (
                    <li key={t} className="px-5 py-4">
                      <p className="text-[0.9375rem] font-medium text-ink">{t}</p>
                      <p className="mt-0.5 text-sm leading-6 text-ink-2">{d}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </Section>

      <Section labelledBy="identify-title" tone="surface">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Eyebrow index="03">Recognise it</Eyebrow>
            <h2 id="identify-title" className="display mt-4 max-w-[16ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">It says who it is in every request.</h2>
            <p className="mt-5 max-w-[28rem] text-md leading-7 text-ink-2">The browser&apos;s User-Agent header carries the token on the right, with a link back to this page.</p>
          </div>
          <div className="space-y-4 lg:col-span-6 lg:col-start-7 lg:pt-9">
            <CodeBlock label="User-Agent contains" code={token} />
            <p className="text-sm leading-6 text-ink-2">A User-Agent is easy to copy, so it proves little on its own. A fixed, published list of the addresses the scanner connects from is planned; until it exists, the token is the way to recognise it. If something using this name misbehaves on your site, <Link href="/contact" className="text-accent-ink underline underline-offset-4">tell us</Link>.</p>
          </div>
        </div>
      </Section>

      <Section labelledBy="block-title">
        <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Eyebrow index="04">Block it</Eyebrow>
            <h2 id="block-title" className="display mt-4 max-w-[16ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">Two lines in robots.txt.</h2>
            <p className="mt-5 max-w-[28rem] text-md leading-7 text-ink-2">The scanner reads <span className="mono text-[0.9375rem] text-ink">/robots.txt</span> at the start of every scan, so a change applies from the next scan onwards. A blocked site is reported as “not scanned”, never as broken.</p>
          </div>
          <div className="space-y-4 lg:col-span-6 lg:col-start-7 lg:pt-9">
            <CodeBlock label="robots.txt · keep it out of the whole site" code={robotsAll} />
            <CodeBlock label="robots.txt · keep it out of some sections" code={robotsPart} />
            <p className="text-sm leading-6 text-ink-2">Rules written for all crawlers (<span className="mono text-[0.8125rem] text-ink">User-agent: *</span>) apply to it as well.</p>
          </div>
        </div>
      </Section>

      <section id="opt-out" aria-labelledby="optout-title" className="scroll-mt-14 border-t border-line bg-surface">
        <Container className="py-20 lg:py-28">
          <div className="grid gap-x-6 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Eyebrow index="05">Opt out</Eyebrow>
              <h2 id="optout-title" className="display mt-4 max-w-[16ch] text-[1.75rem] leading-[1.1] text-ink sm:text-2xl lg:text-[2.5rem] lg:leading-[1.06]">Or ask us to leave your domain alone.</h2>
              <p className="mt-5 max-w-[28rem] text-md leading-7 text-ink-2">If you cannot edit robots.txt, send a request here. We check it by hand and confirm by email. From then on nobody can scan the domain or its subdomains with {SITE.name}, including our own team.</p>
              <p className="mt-4 max-w-[28rem] text-sm leading-6 text-ink-3">Anyone could type any domain into a form, so requests are reviewed before they take effect. robots.txt applies from the next scan and needs no review.</p>
            </div>
            <div className="lg:col-span-6 lg:col-start-7 lg:pt-9"><OptOutForm /></div>
          </div>
        </Container>
      </section>
    </>
  );
}
