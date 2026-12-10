'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { IconMobile } from '@/components/icons';
import { ConfidenceBadge, SeverityBadge } from '@/components/ui/badge';
import { useReducedMotion } from '@/components/ui/motion';
import { VIEWPORTS } from '@/engine/types';
import { cn } from '@/lib/cn';
import s from './product.module.css';

/**
 * One finding from the fictional example business, taken apart. The specimen mirrors the real report entry
 * (src/components/report/finding.tsx): same parts, same order, same wording rules. Pointing at a part in the
 * list outlines it in the specimen; everything is readable without JavaScript.
 */

type PartId = 'verdict' | 'where' | 'impact' | 'found' | 'evidence' | 'fix' | 'repro';

const PARTS: Array<{ id: PartId; name: string; body: string }> = [
  { id: 'verdict', name: 'Severity and certainty', body: 'Critical to low, by what the problem does to a customer. Confirmed when the scan saw it happen; suspected when the signal is strong but a person should look.' },
  { id: 'where', name: 'Where it happens', body: `The page, and whether it happens on a phone (${VIEWPORTS.mobile.width} × ${VIEWPORTS.mobile.height}), on desktop (${VIEWPORTS.desktop.width} × ${VIEWPORTS.desktop.height}) or on both. Every page is opened at both sizes.` },
  { id: 'impact', name: 'What a customer experiences', body: 'One or two sentences in plain words. No guessed losses and no invented numbers.' },
  { id: 'found', name: 'What we found', body: 'The observation itself, precise enough to hand to whoever builds your site.' },
  { id: 'evidence', name: 'The evidence', body: 'A screenshot with the spot outlined, and the records behind it: the element, the response, the measurement.' },
  { id: 'fix', name: 'What to do', body: 'A concrete next step, and whether it is an easy fix, a moderate one or a job for a developer.' },
  { id: 'repro', name: 'Check it yourself', body: 'Steps to see the problem with your own eyes, so you never have to take our word for it.' },
];

const HOST = 'northquay-physio.example';
const M = VIEWPORTS.mobile;

export function Anatomy() {
  const [hover, setHover] = useState<PartId | null>(null);
  const [pinned, setPinned] = useState<PartId | null>(null);
  const on = hover ?? pinned;
  const reduced = useReducedMotion();
  const sheetRef = useRef<HTMLDivElement>(null);

  const choose = useCallback((id: PartId) => {
    setPinned((p) => (p === id ? null : id));
    // On narrow screens the specimen is above the list: bring the part into view.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
      const el = sheetRef.current?.querySelector(`[data-part="${id}"]`);
      el?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    }
  }, [reduced]);

  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-12">
      <figure className="min-w-0 lg:col-span-8" aria-labelledby="anatomy-caption">
        <figcaption id="anatomy-caption" className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-sm font-[560] text-ink">A finding as it appears in a report</span>
          <span className="text-xs text-ink-3">Example · fictional business, not a real scan</span>
        </figcaption>

        <div ref={sheetRef} className={s.sheet} data-active={on ? '' : undefined}>
          <Region on={on} id="verdict" as="header" className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 md:grid-cols-[3.25rem_minmax(0,1fr)] md:gap-x-5">
            <span className="numeral pt-0.5 text-2xl leading-none text-ink-3 md:text-3xl" aria-hidden="true">01</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <SeverityBadge severity="critical" />
                <ConfidenceBadge confidence="confirmed" />
                <span className="inline-flex items-center gap-1.5 text-xs text-ink-2"><IconMobile size={14} className="text-ink-3" />Mobile experience</span>
              </div>
              <h3 className="title mt-3 max-w-[30ch] text-lg leading-snug text-ink md:text-xl md:leading-tight">“Book now” cannot be tapped on a phone</h3>
            </div>
          </Region>
          <Region on={on} id="where" as="p" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3 md:ml-[4.5rem]">
            <span>On <span className="text-ink-2">{HOST}/</span></span>
            <span aria-hidden="true">·</span><span>Phone</span>
            <span aria-hidden="true">·</span><span>Easy fix</span>
          </Region>

          <div className="mt-7 grid grid-cols-1 gap-x-8 gap-y-6 md:ml-[4.5rem] md:grid-cols-[minmax(0,6fr)_minmax(0,4fr)]">
            <div className="min-w-0 space-y-5">
              <Region on={on} id="impact">
                <h4 className="label">What a customer experiences</h4>
                <p className="mt-1 text-md leading-relaxed text-ink">A first-time visitor on a phone taps “Book now” and nothing happens: the cookie banner sits on top of it.</p>
              </Region>
              <Region on={on} id="found">
                <h4 className="label">What we found</h4>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">
                  On a phone screen ({M.width} × {M.height}) we scrolled “Book now” into view on the home page and asked the browser what sits on top of it: the cookie banner covers all tested points of the button. This was tested as the page looks right after loading, before any banner is dismissed.
                </p>
              </Region>
              <Region on={on} id="fix">
                <h4 className="label">What to do</h4>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">Make the banner shorter on small screens, or move it clear of the booking bar.</p>
                <p className="mt-1 text-xs text-ink-3">Easy fix: usually a change in the site editor.</p>
              </Region>
              <Region on={on} id="repro">
                <h4 className="label">Check it yourself</h4>
                <ol className="mt-1 space-y-1">
                  {[
                    `Open ${HOST} on a phone, or in a browser window ${M.width} px wide, in a private window.`,
                    'Scroll until “Book now” is on screen. Do not dismiss any banner.',
                    'Try to tap the middle of it: the cookie banner is in the way.',
                  ].map((t, i) => (
                    <li key={i} className="grid grid-cols-[1.25rem_minmax(0,1fr)] text-sm leading-relaxed text-ink-2">
                      <span className="tabular text-ink-3">{i + 1}.</span><span>{t}</span>
                    </li>
                  ))}
                </ol>
              </Region>
            </div>

            <Region on={on} id="evidence" className="min-w-0">
              <h4 className="label">Evidence</h4>
              <PhoneShot />
              <p className="diag mt-2 text-ink-3">phone {M.width}×{M.height} · /</p>
              <dl className="mt-3 border-t border-line">
                {[
                  ['element', 'a.book-bar “Book now”'],
                  ['covered by', 'div#cookie-consent'],
                  ['tap test', '0 of 5 points reach the button'],
                  ['desktop', 'passed: the banner sits in a corner'],
                ].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 border-b border-line py-1.5">
                    <dt className="diag text-ink-3">{k}</dt>
                    <dd className="diag break-words text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </Region>
          </div>
        </div>
      </figure>

      <div className="min-w-0 lg:col-span-4">
        <p className="text-sm font-[560] text-ink">Seven parts, every time</p>
        <p className="mt-1 text-sm leading-6 text-ink-2">Point at a part to find it in the example.</p>
        <ol className="mt-5 border-t border-line-strong" onMouseLeave={() => setHover(null)}>
          {PARTS.map((p, i) => (
            <li key={p.id} className="border-b border-line">
              <button
                type="button"
                className={s.part}
                aria-pressed={pinned === p.id}
                data-on={on === p.id ? '' : undefined}
                onMouseEnter={() => setHover(p.id)}
                onFocus={() => setHover(p.id)}
                onBlur={() => setHover(null)}
                onClick={() => choose(p.id)}
              >
                <span className={s.partNum} aria-hidden="true">{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-md font-[600] text-ink">{p.name}</span>
                  <span className="mt-1 block text-sm leading-6 text-ink-2">{p.body}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Region({ id, on, children, className, as: Tag = 'div' }: { id: PartId; on: PartId | null; children: ReactNode; className?: string; as?: 'div' | 'header' | 'p' }) {
  const n = PARTS.findIndex((p) => p.id === id) + 1;
  return (
    <Tag data-part={id} data-on={on === id ? '' : undefined} data-dim={on && on !== id ? '' : undefined} className={cn(s.region, className)}>
      <span className={s.tag} aria-hidden="true">{n}</span>
      {children}
    </Tag>
  );
}

/** A drawn screenshot of the example home page at phone size: the cookie banner sits over the booking bar. */
function PhoneShot() {
  // The covered control, in native CSS px of the phone viewport (same rect as the homepage demo).
  const rect = { x: 12, y: 772, w: 366, h: 56 };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const points = [[0.5, 0.5], [0.18, 0.3], [0.82, 0.3], [0.18, 0.72], [0.82, 0.72]];
  return (
    <div className={s.shot} role="img" aria-label="Screenshot of the example home page on a phone. The cookie banner covers the Book now bar at the bottom of the screen; the bar is outlined.">
      <div className={s.shotNav}><span className={s.shotLogo}>Northquay Physio</span><span className={s.shotBurger} /></div>
      <div className={s.shotHero}>
        <span className={s.shotH}>Back to moving freely.</span>
        <span className={s.shotLine} style={{ width: '86%' }} />
        <span className={s.shotLine} style={{ width: '72%' }} />
        <span className={s.shotImg} />
        <span className={s.shotLine} style={{ width: '64%' }} />
        <span className={s.shotLine} style={{ width: '80%' }} />
      </div>
      <div className={s.shotBar}><span>Book now</span></div>
      <div className={s.shotBanner}>
        <span className={s.shotBannerText}>We use cookies to improve your visit.</span>
        <span className={s.shotBannerBtns}><span>Settings</span><span data-primary="">Accept all</span></span>
      </div>
      <span className={s.shotHit} style={{ left: pct(rect.x, M.width), top: pct(rect.y, M.height), width: pct(rect.w, M.width), height: pct(rect.h, M.height) }}>
        <span className={s.shotHitLabel} aria-hidden="true">“Book now” is under here</span>
        {points.map(([px, py], i) => <span key={i} className={s.shotPoint} style={{ left: `${px * 100}%`, top: `${py * 100}%` }} />)}
      </span>
    </div>
  );
}
