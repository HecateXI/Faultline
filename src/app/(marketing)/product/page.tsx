import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { ClosingCta } from '@/components/marketing/closing-cta';
import { Frame, JsonLd } from '@/components/marketing/layout';
import { softwareApplicationLd } from '@/components/marketing/structured-data';
import { Anatomy } from '@/components/marketing/product/anatomy';
import { CategoryMap } from '@/components/marketing/product/category-map';
import { CATEGORY_COUNT, CHECK_COUNT, categoryMap, SCORE_RULES, scoreExample } from '@/components/marketing/product/data';
import { IssueLanes } from '@/components/marketing/product/issue-lanes';
import { ScoreLedger } from '@/components/marketing/product/score-ledger';
import { ROADMAP, SITE, historyLabel, pageMeta } from '@/components/marketing/site';
import { VIEWPORTS } from '@/engine/types';
import { PLAN_ORDER, PLANS } from '@/lib/plans';

export const metadata: Metadata = pageMeta({
  title: 'How the report works',
  description: `What ${SITE.name} tests, how certain each finding is, how the health score is calculated, and how issues are tracked across re-scans. ${CHECK_COUNT} checks in ${CATEGORY_COUNT} categories, each with its method and limits.`,
  path: '/product',
});

const names = (ids: string[]) => ids.map((id) => PLANS[id as keyof typeof PLANS].name).join(' and ');
const weeklyOnly = PLAN_ORDER.filter((id) => PLANS[id].schedules.includes('weekly') && !PLANS[id].schedules.includes('daily'));
const daily = PLAN_ORDER.filter((id) => PLANS[id].schedules.includes('daily'));
const manualOnly = PLAN_ORDER.filter((id) => PLANS[id].schedules.length === 1);
const shortest = PLAN_ORDER.reduce((a, id) => (PLANS[id].historyDays < PLANS[a].historyDays ? id : a), PLAN_ORDER[0]);
const longest = PLAN_ORDER.reduce((a, id) => (PLANS[id].historyDays > PLANS[a].historyDays ? id : a), PLAN_ORDER[0]);

const MONITORING: Array<{ k: string; v: string }> = [
  { k: 'Scheduled re-scans', v: `Weekly on ${names(weeklyOnly)}; daily or weekly on ${names(daily)}. ${manualOnly.length ? `On ${names(manualOnly)} you start each scan yourself.` : ''}` },
  { k: 'One issue per problem', v: 'The same problem keeps one issue across scans, with when it was first and last seen. It is only marked resolved when a later scan ran that check again and the problem was gone: a page that could not be checked does not count as fixed.' },
  { k: 'Re-test after a fix', v: 'From an issue, start a new scan of the site straight away instead of waiting for the schedule. It counts as one of the month’s scans.' },
  { k: 'Reopened when it returns', v: 'A resolved problem that shows up again is reopened, and the issue counts how often it came back.' },
  { k: 'Ignore on purpose', v: 'Mark an issue as ignored when you have decided to live with it. It stays ignored, even when later scans still see it.' },
  { k: 'Private report links', v: 'Share a report with someone who has no account, such as your web builder. Links expire, after 30 days unless set otherwise, and can be withdrawn at any time.' },
  { k: 'History', v: `Kept for ${historyLabel(PLANS[shortest].historyDays)} on ${PLANS[shortest].name} up to ${historyLabel(PLANS[longest].historyDays)} on ${PLANS[longest].name}. The latest scan of each site is always kept.` },
];

const CERTAINTY = [
  { kind: 'confirmed', word: 'Confirmed.', body: 'The scan saw it happen: the page answered with an error, the button was covered at every point tested, the link led nowhere. Confirmed problems count in full.' },
  { kind: 'suspected', word: 'Suspected.', body: 'A strong signal that a person should look at: two prices that may describe different things, a script error that may not affect visitors. Labelled as suspected and counted for half.' },
  { kind: 'untested', word: 'Not tested.', body: 'What the scan could not judge is listed by name, with the reason. Forms, for example, are never submitted. Nothing untested is quietly counted as a pass, and it never moves the score.' },
] as const;

export default function ProductPage() {
  const map = categoryMap();
  const ledger = scoreExample();
  const D = VIEWPORTS.desktop; const M = VIEWPORTS.mobile;
  return (
    <>
      <JsonLd data={softwareApplicationLd()} />
      <noscript>
        <style>{'[data-catmap]{display:block!important}[data-catpanel][hidden]{display:block!important;position:static!important;padding:1.5rem 0 2rem!important}'}</style>
      </noscript>

      {/* ------------------------------------------------ intro */}
      <Frame as="header" className="pb-14 pt-16 md:pt-24 lg:pb-20">
        <div className="grid grid-cols-1 gap-x-10 gap-y-8 lg:grid-cols-12">
          <h1 className="display-l max-w-[14ch] text-ink lg:col-span-8">A report you can check, line by line.</h1>
          <p className="lede max-w-[30rem] lg:col-span-4 lg:self-end">
            {SITE.name} opens your website in a real browser, at phone and desktop size, follows the links and looks at the buttons your customers use. It writes down what it saw, with evidence, and lists what it could not test.
          </p>
        </div>
        <dl className="mt-14 grid grid-cols-2 gap-x-6 border-t border-line-strong md:grid-cols-4 md:gap-x-0">
          {[
            [`${CHECK_COUNT} checks`, `in ${CATEGORY_COUNT} categories, each with its method and limits`],
            ['2 screen sizes', `${M.width} × ${M.height} and ${D.width} × ${D.height}, on every page`],
            ['Passive', 'reads pages like a visitor; never submits a form or logs in'],
            ['Evidence', 'for every problem: a screenshot, a record, or both'],
          ].map(([k, v], i) => (
            <div key={k} className={`border-line py-5 md:border-l md:px-5 md:first:border-l-0 md:first:pl-0 ${i >= 2 ? 'border-t md:border-t-0' : ''}`}>
              <dt className="title text-xl text-ink">{k}</dt>
              <dd className="mt-1 text-sm leading-6 text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </Frame>

      {/* ------------------------------------------------ anatomy */}
      <section aria-labelledby="anatomy-title" className="border-y border-line bg-surface">
        <Frame className="py-16 md:py-24">
          <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-12">
            <h2 id="anatomy-title" className="display-m max-w-[14ch] text-ink lg:col-span-7">One problem, taken apart.</h2>
            <p className="body-lg max-w-[30rem] lg:col-span-5 lg:pt-2">
              Every problem in a report is written the same way, in the order you need it: how bad, where, what it means for a customer, the proof, and what to do about it.
            </p>
          </div>
          <div className="mt-12 md:mt-16"><Anatomy /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ certainty */}
      <section aria-labelledby="cert-title" className="py-section">
        <Frame>
          <h2 id="cert-title" className="display-l text-ink">
            <span className="sr-only">How certain each finding is: </span>
            {CERTAINTY.map((c) => <span key={c.kind} className="mr-[0.3em] inline-block">{c.word}</span>)}
          </h2>
          <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-10 md:grid-cols-3">
            {CERTAINTY.map((c) => (
              <div key={c.kind}>
                <div className={`h-0 ${c.kind === 'confirmed' ? 'border-t-2 border-ink' : c.kind === 'suspected' ? 'border-t-2 border-dashed border-ink-2' : 'border-t-2 border-dotted border-ink-3'}`} aria-hidden="true" />
                <h3 className="title mt-5 text-xl text-ink">{c.word.replace('.', '')}</h3>
                <p className="mt-2 max-w-[26rem] text-md leading-7 text-ink-2">{c.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 max-w-[40rem] text-sm leading-6 text-ink-3">
            Checks that do not apply to a site, such as a secure-connection check on a local test address, are marked not applicable and left out in the same way.
          </p>
        </Frame>
      </section>

      {/* ------------------------------------------------ category map */}
      <section id="categories" aria-labelledby="map-title" className="scroll-mt-20 border-t border-line py-section">
        <Frame>
          <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-12">
            <h2 id="map-title" className="display-m max-w-[16ch] text-ink lg:col-span-7">Eight ways a website lets a customer down.</h2>
            <p className="body-lg max-w-[30rem] lg:col-span-5 lg:pt-2">
              Thicker bands weigh more in the overall score; every tick is one check. Open a band to see what each check looks at, how it is tested and where it stops.
            </p>
          </div>
          <div className="mt-12 md:mt-16"><CategoryMap categories={map} /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ score */}
      <section id="score" aria-labelledby="score-title" className="scroll-mt-20 border-y border-line" data-theme="dark">
        <Frame className="py-section">
          <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-12">
            <h2 id="score-title" className="display-m max-w-[12ch] text-ink lg:col-span-6">A score you can recompute.</h2>
            <p className="body-lg max-w-[32rem] lg:col-span-6 lg:pt-2">
              Below, the scanner’s own scoring code runs on a made-up site with six problems. Every point taken off traces back to one check, and the same breakdown comes with every real report.
            </p>
          </div>
          <p className="mt-6 text-xs text-ink-3">Example · fictional site, scored with the real method</p>
          <div className="mt-8 md:mt-10"><ScoreLedger ledger={ledger} rules={SCORE_RULES} /></div>
        </Frame>
      </section>

      {/* ------------------------------------------------ monitoring */}
      <section aria-labelledby="mon-title" className="py-section">
        <Frame>
          <h2 id="mon-title" className="display-m max-w-[18ch] text-ink">After the first scan, it keeps watching.</h2>
          <p className="body-lg mt-5 max-w-[36rem]">
            With an account, each site keeps a list of issues that carries over from scan to scan, so you can see what is new, what is fixed and what came back.
          </p>
          <div className="mt-12 md:mt-16"><IssueLanes /></div>
          <dl className="mt-16 grid grid-cols-1 gap-x-12 border-t border-line-strong md:grid-cols-2">
            {MONITORING.map((m) => (
              <div key={m.k} className="grid grid-cols-1 gap-y-1 border-b border-line py-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-x-6">
                <dt className="text-md font-[600] text-ink">{m.k}</dt>
                <dd className="text-sm leading-6 text-ink-2">{m.v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-ink-3">Scan counts, schedules and history per plan are on the <Link href="/pricing#compare" className="link">pricing page</Link>.</p>
        </Frame>
      </section>

      {/* ------------------------------------------------ planned */}
      <section aria-labelledby="planned-title" className="border-t border-line bg-surface py-section">
        <Frame>
          <h2 id="planned-title" className="display-m max-w-[16ch] text-ink">Planned, and not in the product yet.</h2>
          <p className="body-lg mt-5 max-w-[34rem]">Listed so you know the direction. None of it is part of a plan today, and it is not promised by a date.</p>
          <ol className="mt-12 grid grid-cols-1 gap-x-12 md:grid-cols-2">
            {ROADMAP.map((r, i) => (
              <li key={r.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-t border-line py-6">
                <span className="numeral text-xl leading-7 text-ink-3" aria-hidden="true">{i + 1}</span>
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <h3 className="title text-lg text-ink">{r.title}</h3>
                    <Badge tone="untested">Planned</Badge>
                  </div>
                  <p className="mt-2 max-w-[30rem] text-sm leading-6 text-ink-2">{r.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </Frame>
      </section>

      <ClosingCta title="See it on your own site.">
        <p>The free scan visits a few pages of your site and gives you this report, evidence included. No account needed.</p>
      </ClosingCta>
    </>
  );
}
