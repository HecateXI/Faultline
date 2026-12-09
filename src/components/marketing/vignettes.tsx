import { SeverityGlyph } from '@/components/ui/badge';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';

const frame = 'relative h-[232px] overflow-hidden border-b border-line bg-surface-2 p-4';

/** Step 1: the same pages, visited at phone and desktop size. */
export function VisitVignette() {
  const rows = [['/', '200', '1.2 s'], ['/services', '200', '0.9 s'], ['/contact', '200', '1.4 s'], ['/book', '200', '2.0 s']];
  return (
    <div className={frame} role="img" aria-label="A desktop and a phone outline next to a log of four pages visited, each answering 200">
      <div className="flex h-full gap-3">
        <div className="flex w-[124px] shrink-0 flex-col justify-between">
          <div>
            <div className="h-[58px] rounded-[4px] border border-line-strong bg-surface p-1.5">
              <span className="block h-1 w-8 rounded-[1px] bg-ink-3" />
              <span className="mt-1.5 block h-1 w-full rounded-[1px] bg-surface-3" /><span className="mt-1 block h-1 w-3/4 rounded-[1px] bg-surface-3" />
              <span className="mt-1.5 block h-2 w-7 rounded-[1px] bg-ink" />
            </div>
            <p className="mono mt-1.5 text-2xs text-ink-3">1366 × 800</p>
          </div>
          <div className="flex items-end gap-2">
            <div className="h-[92px] w-[46px] rounded-[7px] border border-line-strong bg-surface p-1.5">
              <span className="block h-1 w-5 rounded-[1px] bg-ink-3" />
              <span className="mt-1.5 block h-1 w-full rounded-[1px] bg-surface-3" /><span className="mt-1 block h-1 w-full rounded-[1px] bg-surface-3" /><span className="mt-1 block h-1 w-2/3 rounded-[1px] bg-surface-3" />
              <span className="mt-1.5 block h-2 w-full rounded-[1px] bg-ink" />
            </div>
            <p className="mono whitespace-nowrap pb-0.5 text-2xs text-ink-3">390 × 844</p>
          </div>
        </div>
        <div className="min-w-0 flex-1 rounded-sm border border-line bg-surface">
          <p className="mono border-b border-line px-2.5 py-1.5 text-2xs text-ink-3">Pages visited</p>
          <ul className="mono divide-y divide-line text-2xs">
            {rows.map(([p, s, t]) => (
              <li key={p} className="flex items-center gap-2 px-2.5 py-[5px]">
                <span className="min-w-0 flex-1 truncate text-ink">{p}</span>
                <span className="text-pass-ink">{s}</span>
                <span className="tabular w-9 text-right text-ink-3">{t}</span>
              </li>
            ))}
            <li className="flex items-center gap-2 px-2.5 py-[5px] text-ink-3"><span className="flex-1">robots.txt</span><span>respected</span></li>
            <li className="flex items-center gap-2 px-2.5 py-[5px] text-ink-3"><span className="flex-1">forms sent</span><span>0</span></li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Step 2: an evidence card, with the caption row and the highlight rectangle. */
export function EvidenceVignette() {
  return (
    <div className={frame} role="img" aria-label="An evidence card: a screenshot with one area outlined in red, with its page address, screen size and time">
      <div className="h-full rounded-sm border border-line bg-surface">
        <p className="mono flex gap-2 border-b border-line px-2.5 py-1.5 text-2xs text-ink-3"><span className="uppercase tracking-[0.06em] text-ink-2">Screenshot</span><span>·</span><span>phone</span><span>·</span><span className="truncate">/contact</span></p>
        <div className="grid grid-cols-[1fr_auto] gap-3 p-2.5">
          <div className="relative h-[112px] rounded-[3px] border border-line bg-surface-2 p-2">
            <span className="block h-1.5 w-12 rounded-[1px] bg-ink-3" />
            <span className="mt-2 block h-1 w-full rounded-[1px] bg-surface-3" /><span className="mt-1 block h-1 w-5/6 rounded-[1px] bg-surface-3" />
            <span className="mt-2.5 block h-5 w-20 rounded-[2px] bg-ink" />
            <span className="absolute inset-x-0 bottom-0 h-[52px] border-t border-line-strong bg-surface" />
            <span className="absolute left-1 top-[42px] h-[28px] w-[90px] rounded-[2px] border-2 border-critical" />
          </div>
          <dl className="mono w-[104px] space-y-2 text-2xs leading-4">
            <div><dt className="text-ink-3">element</dt><dd className="truncate text-ink">a.btn-book</dd></div>
            <div><dt className="text-ink-3">covered by</dt><dd className="truncate text-ink">#cookie-banner</dd></div>
            <div><dt className="text-ink-3">captured</dt><dd className="text-ink">14:02:11</dd></div>
          </dl>
        </div>
        <p className="mono border-t border-line px-2.5 py-1.5 text-2xs text-ink-3">+ 2 more: element, tap test</p>
      </div>
    </div>
  );
}

/** Step 3: a ranked list. */
export function RankVignette() {
  const rows: Array<{ s: Severity; t: string; e: string }> = [
    { s: 'critical', t: '"Book now" cannot be tapped on a phone', e: 'Easy' },
    { s: 'high', t: 'Menu link leads to a missing page', e: 'Easy' },
    { s: 'high', t: 'Two different prices for one service', e: 'Easy' },
    { s: 'medium', t: 'Home page slow to appear on a phone', e: 'Moderate' },
    { s: 'low', t: 'Footer link goes nowhere', e: 'Easy' },
  ];
  return (
    <div className={frame} role="img" aria-label="A ranked list of five issues, most severe first, each with an effort estimate">
      <div className="h-full rounded-sm border border-line bg-surface">
        <p className="mono flex justify-between border-b border-line px-2.5 py-1.5 text-2xs text-ink-3"><span>Fix first</span><span>effort</span></p>
        <ol className="divide-y divide-line">
          {rows.map((r, i) => (
            <li key={r.t} className={cn('flex items-center gap-2.5 px-2.5 py-[7px]', i === 0 && 'bg-surface-2')}>
              <span className="mono tabular text-2xs text-ink-3">{i + 1}</span>
              <span className={cn('flex h-3 items-end', { critical: 'text-critical-ink', high: 'text-high-ink', medium: 'text-medium-ink', low: 'text-low-ink' }[r.s])}><SeverityGlyph severity={r.s} /></span>
              <span className={cn('min-w-0 flex-1 truncate text-xs', i === 0 ? 'font-medium text-ink' : 'text-ink-2')}>{r.t}</span>
              <span className="mono text-2xs text-ink-3">{r.e}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
