'use client';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ConfidenceBadge, SeverityBadge, SeverityGlyph } from '@/components/ui/badge';
import { ScoreDial, scoreTone, scoreWord } from '@/components/ui/score';
import { CATEGORY_LABELS, type Category, type Confidence, type Severity } from '@/engine/types';
import { BRAND } from '@/lib/brand';
import { cn } from '@/lib/cn';

/* Everything in this file is an illustration for a business that does not exist. */
const DEMO = { host: 'northquay-physio.example', name: 'Northquay Physio', score: 61, pages: 5 };

const CATEGORY_SCORES: Array<{ category: Category; score: number | null }> = [
  { category: 'availability', score: 100 },
  { category: 'navigation', score: 68 },
  { category: 'journeys', score: 40 },
  { category: 'mobile', score: 52 },
  { category: 'performance', score: 55 },
  { category: 'consistency', score: 70 },
  { category: 'accessibility', score: null },
  { category: 'errors', score: 74 },
];

interface DemoIssue {
  id: string; severity: Severity; confidence: Confidence; category: Category; title: string; path: string;
  kind: string; viewport: string; experience: string; fix: string; effort: string; evidence: ReactNode;
}

const ISSUES: DemoIssue[] = [
  {
    id: 'covered-cta', severity: 'critical', confidence: 'confirmed', category: 'journeys', path: '/contact',
    title: '"Book now" cannot be tapped on a phone',
    kind: 'Screenshot', viewport: 'Phone 390 × 844',
    experience: 'A visitor on a phone opens the contact page and taps "Book now". The cookie banner sits on top of it, so nothing happens.',
    fix: 'Move the banner clear of the button, or make it shorter on small screens.', effort: 'Easy fix',
    evidence: <PhoneEvidence />,
  },
  {
    id: 'broken-link', severity: 'high', confidence: 'confirmed', category: 'navigation', path: '/',
    title: '"Treatments & prices" leads to a missing page',
    kind: 'HTTP check', viewport: 'Phone and desktop',
    experience: 'The main menu link to treatments and prices opens an error page instead of the price list.',
    fix: 'Point the menu link at the current price page, or redirect the old address.', effort: 'Easy fix',
    evidence: <HttpEvidence />,
  },
  {
    id: 'price-mismatch', severity: 'high', confidence: 'suspected', category: 'consistency', path: '/prices',
    title: 'Two different prices for a first appointment',
    kind: 'Comparison', viewport: 'Text on two pages',
    experience: 'The home page and the price list state different amounts for what reads like the same appointment.',
    fix: 'Check which price is current and correct the other page.', effort: 'Easy fix',
    evidence: <ComparisonEvidence />,
  },
  {
    id: 'slow-home', severity: 'medium', confidence: 'confirmed', category: 'performance', path: '/',
    title: 'The home page takes 6.8 seconds to show on a phone',
    kind: 'Measurement', viewport: 'Phone 390 × 844',
    experience: 'On a phone the main photo and headline appear after almost seven seconds in this test.',
    fix: 'Compress the 3.1 MB header photo and load the map only when it is scrolled to.', effort: 'Moderate',
    evidence: <MetricEvidence />,
  },
  {
    id: 'script-error', severity: 'medium', confidence: 'confirmed', category: 'errors', path: '/contact',
    title: 'A script error leaves the opening hours empty',
    kind: 'Console', viewport: 'Phone and desktop',
    experience: 'The "Opening hours" box on the contact page stays blank because the script that fills it stops with an error.',
    fix: 'Send the excerpt to whoever maintains the site. The failing file and line are named.', effort: 'Moderate',
    evidence: <ConsoleEvidence />,
  },
  {
    id: 'dead-social', severity: 'low', confidence: 'confirmed', category: 'navigation', path: '/ (footer)',
    title: 'The footer "Instagram" link goes nowhere',
    kind: 'Element', viewport: 'Phone and desktop',
    experience: 'Tapping "Instagram" in the footer jumps back to the top of the same page.',
    fix: 'Add the profile address to the link, or remove it.', effort: 'Easy fix',
    evidence: <ElementEvidence />,
  },
];

const UNTESTED = [
  { title: 'Accessibility', count: 5, why: 'the scan reached its time limit before these ran' },
  { title: 'Forms deliver messages', count: 1, why: 'a public scan never submits a form' },
];

const BAR_TONE = { pass: 'bg-pass', medium: 'bg-medium', high: 'bg-high', critical: 'bg-critical', untested: '' } as const;

export function ReportDemo({ className }: { className?: string }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const issue = ISSUES[active];

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    let next = active;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (active + 1) % ISSUES.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (active - 1 + ISSUES.length) % ISSUES.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = ISSUES.length - 1;
    else return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <figure className={cn('overflow-hidden rounded-lg border border-line-strong bg-surface', className)} aria-label={`Example ${BRAND.name} report for a fictional business`}>
      {/* Report chrome */}
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-2.5">
        <div className="flex min-w-0 items-baseline gap-3">
          <span className="truncate text-sm font-semibold text-ink">{DEMO.name}</span>
          <span className="mono hidden truncate text-xs text-ink-3 sm:inline">{DEMO.host}</span>
        </div>
        <span className="mono inline-flex items-center gap-2 rounded-xs border border-dashed border-line-strong px-2 py-1 text-2xs uppercase tracking-[0.06em] text-ink-2">
          Example report — fictional business
        </span>
      </figcaption>

      <div className="grid lg:grid-cols-[264px_minmax(0,1fr)_minmax(0,1.08fr)] lg:divide-x lg:divide-line">
        {/* Score + categories */}
        <div className="border-b border-line p-4 lg:border-b-0 lg:p-5">
          <div className="flex items-center gap-4 lg:flex-col lg:items-start lg:gap-3">
            <ScoreDial score={DEMO.score} size={112} className="shrink-0 lg:-ml-1" />
            <div>
              <p className="text-base font-semibold text-ink">{scoreWord(DEMO.score)}</p>
              <p className="mt-0.5 text-xs leading-[1.125rem] text-ink-2">{ISSUES.length} issues across {DEMO.pages} pages, tested on a phone and a desktop.</p>
            </div>
          </div>
          <div className="mt-5 hidden sm:block lg:mt-6" role="img" aria-label={`Category scores: ${CATEGORY_SCORES.map((c) => `${CATEGORY_LABELS[c.category]} ${c.score === null ? 'not tested' : c.score}`).join(', ')}`}>
            <p className="eyebrow mb-2.5">By category</p>
            <ul className="space-y-2" aria-hidden="true">
              {CATEGORY_SCORES.map((c) => (
                <li key={c.category} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                  <span className="truncate text-xs text-ink-2">{CATEGORY_LABELS[c.category]}</span>
                  <span className={cn('mono tabular text-2xs', c.score === null ? 'text-ink-3' : 'text-ink')}>{c.score === null ? 'not tested' : c.score}</span>
                  {c.score === null
                    ? <span className="col-span-2 h-1 rounded-[1px] border border-dashed border-line-strong" />
                    : <span className="col-span-2 h-1 overflow-hidden rounded-[1px] bg-surface-3"><span className={cn('block h-full', BAR_TONE[scoreTone(c.score)])} style={{ width: `${c.score}%` }} /></span>}
                </li>
              ))}
            </ul>
            <dl className="mono mt-5 hidden space-y-1.5 border-t border-line pt-4 text-2xs lg:block">
              <div className="flex justify-between gap-3"><dt className="text-ink-3">pages scanned</dt><dd className="tabular text-ink">{DEMO.pages}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-3">links checked</dt><dd className="tabular text-ink">64</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-3">checks not tested</dt><dd className="tabular text-ink">{UNTESTED.reduce((n, u) => n + u.count, 0)}</dd></div>
            </dl>
          </div>
        </div>

        {/* Issue list */}
        <div className="min-w-0">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <p id="demo-issues-label" className="eyebrow">Fix first</p>
            <p className="mono hidden text-2xs text-ink-3 lg:block" aria-hidden="true">↑ ↓ to browse</p>
            <p className="mono text-2xs text-ink-3 lg:hidden" aria-hidden="true">{String(active + 1).padStart(2, '0')} / {String(ISSUES.length).padStart(2, '0')}</p>
          </div>
          <div role="tablist" aria-labelledby="demo-issues-label" onKeyDown={onKeyDown} className="grid grid-cols-6 border-b border-line lg:block lg:border-b-0">
            {ISSUES.map((it, i) => {
              const selected = i === active;
              return (
                <button
                  key={it.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`demo-tab-${it.id}`}
                  aria-selected={selected} aria-controls="demo-panel" tabIndex={selected ? 0 : -1} onClick={() => setActive(i)}
                  className={cn(
                    'group relative flex h-12 items-center justify-center gap-1.5 border-line text-left transition-colors duration-150 focus-visible:z-10 focus-visible:outline-offset-[-2px]',
                    'lg:h-auto lg:w-full lg:items-start lg:justify-start lg:gap-3 lg:border-b lg:px-4 lg:py-3 lg:last:border-b-0',
                    i > 0 && 'border-l lg:border-l-0',
                    selected ? 'bg-surface-2' : 'hover:bg-surface-2/60',
                  )}
                >
                  <span aria-hidden="true" className={cn('absolute bg-ink transition-opacity duration-150 max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-0.5 lg:inset-y-0 lg:left-0 lg:w-0.5', selected ? 'opacity-100' : 'opacity-0')} />
                  <span className={cn('mono tabular text-2xs lg:pt-0.5', selected ? 'text-ink' : 'text-ink-3')} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <SeverityGlyph severity={it.severity} className="lg:hidden" />
                  <span className="sr-only lg:not-sr-only lg:min-w-0 lg:flex-1">
                    <span className={cn('block text-sm leading-5', selected ? 'font-medium text-ink' : 'text-ink-2 group-hover:text-ink')}>{it.title}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <SeverityBadge severity={it.severity} />
                      <ConfidenceBadge confidence={it.confidence} />
                      <span className="mono truncate text-2xs text-ink-3">{it.path}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="hidden border-t border-line px-4 py-3.5 lg:block">
            <p className="eyebrow flex items-center gap-2"><span aria-hidden="true" className="size-2 rounded-full border border-dashed border-ink-3" />Not tested · {UNTESTED.reduce((n, u) => n + u.count, 0)} checks</p>
            <ul className="mt-2 space-y-1.5">
              {UNTESTED.map((u) => (
                <li key={u.title} className="text-xs leading-[1.125rem] text-ink-2"><span className="text-ink">{u.title}</span> · {u.why}</li>
              ))}
            </ul>
            <p className="mt-2 text-2xs leading-4 text-ink-3">Left out of the score. Never counted as a pass or a fail.</p>
          </div>
        </div>

        {/* Evidence */}
        <div id="demo-panel" role="tabpanel" aria-labelledby={`demo-tab-${issue.id}`} tabIndex={0} className="min-w-0 focus-visible:outline-offset-[-2px] lg:min-h-[548px]">
          <div key={issue.id} className="animate-rise p-4 lg:p-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <SeverityBadge severity={issue.severity} />
              <ConfidenceBadge confidence={issue.confidence} />
              <span className="text-2xs text-ink-3">{CATEGORY_LABELS[issue.category]}</span>
            </div>
            <h3 className="mt-2.5 text-md font-semibold leading-6 tracking-[-0.015em] text-ink">{issue.title}</h3>

            <div className="mt-4 overflow-hidden rounded-md border border-line">
              <div className="mono flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-b border-line px-3 py-1.5 text-2xs text-ink-3">
                <span className="uppercase tracking-[0.06em] text-ink-2">{issue.kind}</span>
                <span aria-hidden="true">·</span><span>{issue.viewport}</span>
                <span aria-hidden="true">·</span><span className="truncate">{issue.path}</span>
              </div>
              <div className="bg-surface-2 p-3 sm:p-4">{issue.evidence}</div>
            </div>

            <dl className="mt-4 grid gap-x-5 gap-y-3 text-sm leading-5 sm:grid-cols-2">
              <div>
                <dt className="eyebrow">What a customer experiences</dt>
                <dd className="mt-1.5 text-ink-2">{issue.experience}</dd>
              </div>
              <div>
                <dt className="eyebrow flex items-center justify-between gap-2">What to do <span className="normal-case tracking-normal text-ink-2">{issue.effort}</span></dt>
                <dd className="mt-1.5 text-ink-2">{issue.fix}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </figure>
  );
}

/* ------------------------------------------------------------------ evidence artefacts (drawn, not screenshots) */

function Bar({ w, className }: { w: string; className?: string }) {
  return <span className={cn('block h-1.5 rounded-[1px] bg-surface-3', className)} style={{ width: w }} />;
}

function Facts({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="mono grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-2xs leading-4">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="whitespace-nowrap text-ink-3">{k}</dt>
          <dd className="min-w-0 break-words text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function PhoneEvidence() {
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
      <div className="w-[176px] shrink-0 rounded-[20px] border border-line-strong bg-surface p-[5px]" role="img" aria-label="Drawing of a phone screen: a cookie banner covers the lower half of the contact page. A red rectangle marks where the Book now button sits underneath it.">
        <div className="relative h-[268px] overflow-hidden rounded-[15px] border border-line bg-bg">
          <div className="flex h-8 items-center justify-between border-b border-line px-2.5">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ink" /><Bar w="44px" className="bg-ink-3" /></span>
            <span className="flex flex-col gap-[3px]"><span className="h-px w-3 bg-ink-2" /><span className="h-px w-3 bg-ink-2" /><span className="h-px w-3 bg-ink-2" /></span>
          </div>
          <div className="px-2.5 pt-3">
            <span className="block text-[11px] font-semibold leading-none tracking-[-0.02em] text-ink">Contact us</span>
            <div className="mt-2.5 space-y-1.5"><Bar w="100%" /><Bar w="92%" /><Bar w="64%" /></div>
            <div className="mt-3 h-9 rounded-[3px] border border-line bg-surface-2" />
          </div>
          {/* The cookie banner, drawn on top of the "Book now" button */}
          <div className="absolute inset-x-0 bottom-0 top-[136px] border-t border-line-strong bg-surface px-2.5 pt-2.5">
            <span className="block text-[9px] font-semibold leading-none text-ink">We value your privacy</span>
            <div className="mt-2 space-y-1"><Bar w="100%" className="h-1" /><Bar w="78%" className="h-1" /></div>
            <div className="absolute inset-x-2.5 bottom-2.5 flex gap-1.5">
              <span className="flex h-5 flex-1 items-center justify-center rounded-[3px] border border-line-strong text-[8px] text-ink-2">Settings</span>
              <span className="flex h-5 flex-1 items-center justify-center rounded-[3px] bg-ink-2 text-[8px] text-bg">Accept all</span>
            </div>
          </div>
          {/* Highlight: where "Book now" is, underneath the banner */}
          <span className="absolute inset-x-2 top-[182px] h-10 rounded-[3px] border-2 border-critical" />
          <span className="mono absolute right-2 top-[167px] rounded-[2px] bg-critical px-1 text-[8px] leading-[13px] text-white">1</span>
        </div>
      </div>
      <div className="w-full min-w-0 sm:pt-1">
        <Facts rows={[
          ['1 element', 'a.btn-book "Book now"'],
          ['covered by', 'div#cookie-banner'],
          ['tap test', '5 of 5 points blocked'],
          ['desktop', 'not affected'],
        ]} />
        <p className="mt-3 border-t border-line pt-3 text-xs leading-[1.125rem] text-ink-2">The scanner checks whether the centre and corners of each main button can be reached, the way a finger would. Here every point lands on the banner.</p>
      </div>
    </div>
  );
}

function HttpEvidence() {
  return (
    <div className="space-y-3">
      <div className="mono flex items-center gap-2.5 rounded-sm border border-line bg-surface px-3 py-2 text-xs">
        <span className="text-ink-3">GET</span>
        <span className="min-w-0 flex-1 truncate text-ink">/treatments-2023</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xs bg-critical-soft px-1.5 py-0.5 text-2xs font-medium text-critical-ink"><span className="size-1.5 rounded-[1px] bg-critical" aria-hidden="true" />404 Not Found</span>
      </div>
      <div className="rounded-sm border border-line bg-surface" role="img" aria-label="Drawing of the site menu with the Treatments and prices link outlined in red">
        <p className="mono border-b border-line px-3 py-1.5 text-2xs text-ink-3">Where the link is · main menu on /</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 text-xs text-ink-2">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-ink" /><span className="font-semibold text-ink">Northquay</span></span>
          <span>Home</span>
          <span className="rounded-[3px] border-2 border-critical px-1.5 py-0.5 text-ink">Treatments &amp; prices</span>
          <span>Team</span>
          <span>Contact</span>
        </div>
      </div>
      <Facts rows={[
        ['link text', '"Treatments & prices"'],
        ['found on', '/, /team, /contact'],
        ['kind', 'link to a page on the same site'],
      ]} />
    </div>
  );
}

function ComparisonEvidence() {
  const cols = [
    { value: '€65', quote: 'First appointment (45 min) — €65', source: '/prices', where: 'Price list, row 1' },
    { value: '€58', quote: 'Book your first appointment for €58', source: '/', where: 'Home page banner' },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 overflow-hidden rounded-sm border border-line bg-surface">
        {cols.map((c, i) => (
          <div key={c.source} className={cn('min-w-0 p-3', i > 0 && 'border-l border-dashed border-line-strong')}>
            <p className="mono truncate text-2xs text-ink-3">{c.source}</p>
            <p className="tabular mt-2 text-xl font-semibold tracking-[-0.03em] text-ink">{c.value}</p>
            <p className="mt-2 text-xs leading-[1.125rem] text-ink-2">“{c.quote}”</p>
            <p className="mt-2 text-2xs text-ink-3">{c.where}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 flex gap-2 text-xs leading-[1.125rem] text-ink-2">
        <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full border border-ink-3" />
        Suspected, not confirmed: {BRAND.name} cannot know which price is right, or whether one is a deliberate offer. It reports that they differ and shows where.
      </p>
    </div>
  );
}

function MetricEvidence() {
  const max = 8, value = 6.8, ref = 2.5;
  return (
    <div className="rounded-sm border border-line bg-surface p-3" role="img" aria-label="Main content visible after 6.8 seconds on a phone. Reference: 2.5 seconds.">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs text-ink-2">Main content visible after</p>
        <p className="tabular text-lg font-semibold tracking-[-0.02em] text-ink">6.8 <span className="text-xs font-normal text-ink-3">s</span></p>
      </div>
      <div className="relative mt-3 h-2.5 rounded-[1px] bg-surface-3">
        <span className="absolute inset-y-0 left-0 rounded-[1px] bg-medium" style={{ width: `${(value / max) * 100}%` }} />
        <span className="absolute -inset-y-1.5 w-px bg-ink" style={{ left: `${(ref / max) * 100}%` }} />
      </div>
      <div className="mono relative mt-2 h-4 text-2xs text-ink-3">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2 text-ink-2" style={{ left: `${(ref / max) * 100}%` }}>2.5 s</span>
        <span className="absolute right-0">8 s</span>
      </div>
      <div className="mt-3 border-t border-line pt-3">
        <Facts rows={[
          ['reference', '2.5 s, the usual "good" mark'],
          ['page weight', '4.2 MB, 96 requests'],
          ['largest file', 'hero-clinic.jpg, 3.1 MB'],
          ['desktop', '2.1 s'],
        ]} />
      </div>
    </div>
  );
}

function ConsoleEvidence() {
  return (
    <div className="space-y-3">
      <pre className="mono overflow-x-auto rounded-sm border border-line bg-surface p-3 text-2xs leading-[1.125rem] text-ink"><span className="text-critical-ink">error</span>  Uncaught TypeError: Cannot read{'\n'}       properties of null (reading &apos;dataset&apos;){'\n'}<span className="text-ink-3">       at renderHours (opening-hours.js:14:22){'\n'}       at opening-hours.js:41:3</span></pre>
      <div className="rounded-sm border border-line bg-surface" role="img" aria-label="Drawing of the empty Opening hours box on the contact page, outlined in red">
        <p className="mono border-b border-line px-3 py-1.5 text-2xs text-ink-3">What the page shows</p>
        <div className="p-3">
          <div className="rounded-[3px] border-2 border-critical p-2.5">
            <span className="block text-xs font-semibold text-ink">Opening hours</span>
            <span className="mt-2 block h-10 rounded-[2px] border border-dashed border-line-strong" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ElementEvidence() {
  return (
    <div className="space-y-3">
      <pre className="mono overflow-x-auto rounded-sm border border-line bg-surface p-3 text-2xs leading-[1.125rem] text-ink">&lt;a <span className="text-critical-ink">href=&quot;#&quot;</span> class=&quot;social&quot;&gt;Instagram&lt;/a&gt;</pre>
      <Facts rows={[
        ['selector', 'footer .social a:nth-child(2)'],
        ['destination', 'none (href is "#")'],
        ['found on', 'all 5 pages scanned'],
      ]} />
      <p className="border-t border-line pt-3 text-xs leading-[1.125rem] text-ink-2">Low severity: it does not stop anyone booking, but it is the kind of loose end customers notice.</p>
    </div>
  );
}
