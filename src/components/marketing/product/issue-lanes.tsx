import type { CSSProperties } from 'react';
import { SeverityGlyph } from '@/components/ui/badge';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import s from './product.module.css';

/**
 * Example issue history across six scans of one site, drawn as lanes. Illustrative only (labelled as such);
 * the rules it shows are the real reconciliation rules in src/server/scans/persist.ts: found, still open,
 * resolved only when re-checked and gone, reopened when it returns, ignored stays ignored.
 */

type Half = 'solid' | 'dashed';
type Mark = 'found' | 'resolved' | 'ignored' | 'reopened';
interface Cell { l?: Half; r?: Half; mark?: Mark }

const COLS: Array<{ label: string; sub: string; retest?: boolean }> = [
  { label: 'Scan 1', sub: 'weekly' },
  { label: 'Scan 2', sub: 'weekly' },
  { label: 'Re-test', sub: 'after a fix', retest: true },
  { label: 'Scan 3', sub: 'weekly' },
  { label: 'Scan 4', sub: 'weekly' },
  { label: 'Scan 5', sub: 'weekly' },
];

const S: Half = 'solid'; const D: Half = 'dashed';
const LANES: Array<{ title: string; severity: Severity; story: string; cells: Cell[] }> = [
  {
    title: 'A menu link leads to a missing page', severity: 'high',
    story: 'Found in scan 1. Resolved by the re-test after the link was fixed. Seen again in scan 5, so it was reopened.',
    cells: [{ r: S, mark: 'found' }, { l: S, r: S }, { l: S, mark: 'resolved' }, {}, {}, { r: S, mark: 'reopened' }],
  },
  {
    title: '“Book now” is covered on phones', severity: 'critical',
    story: 'Found in scan 1. Still open after the re-test. Resolved in scan 4, when the scan checked the button again and nothing covered it.',
    cells: [{ r: S, mark: 'found' }, { l: S, r: S }, { l: S, r: S }, { l: S, r: S }, { l: S, mark: 'resolved' }, {}],
  },
  {
    title: 'Saturday hours differ between pages', severity: 'medium',
    story: 'Found in scan 2. Marked as ignored after the re-test; later scans still see it, and it stays ignored.',
    cells: [{}, { r: S, mark: 'found' }, { l: S, r: D, mark: 'ignored' }, { l: D, r: D }, { l: D, r: D }, { l: D, r: D }],
  },
  {
    title: 'An image does not display', severity: 'low',
    story: 'New in scan 4 and still open.',
    cells: [{}, {}, {}, {}, { r: S, mark: 'found' }, { l: S, r: S }],
  },
];

const MARK_WORD: Record<Mark, string> = { found: 'Found', resolved: 'Resolved', ignored: 'Ignored', reopened: 'Reopened' };

export function IssueLanes() {
  return (
    <figure className={s.lanes} style={{ '--cols': COLS.length } as CSSProperties} aria-labelledby="lanes-cap">
      <figcaption id="lanes-cap" className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className="text-sm font-[560] text-ink">Issue history of one site over six scans</span>
        <span className="text-xs text-ink-3">Example · illustrative, not a real site</span>
      </figcaption>

      <div className="mt-5 grid grid-cols-1 gap-x-8 md:grid-cols-[15rem_minmax(0,1fr)]" aria-hidden="true">
        <span className="hidden md:block" />
        <div className={s.laneHead}>
          {COLS.map((c) => (
            <span key={c.label} className={cn(s.colHead, 'px-0.5 text-xs leading-4 text-ink-2')} data-retest={c.retest ? '' : undefined}>
              <span className="block font-[600]">{c.label}</span>
              <span className="block text-ink-3">{c.sub}</span>
            </span>
          ))}
        </div>
      </div>

      <ol className="mt-3 border-t border-line">
        {LANES.map((lane) => (
          <li key={lane.title} className="grid grid-cols-1 items-center gap-x-8 gap-y-2 border-b border-line py-4 md:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="flex items-start gap-2">
              <SeverityGlyph severity={lane.severity} className="mt-1 shrink-0 text-ink-2" />
              <span className="text-sm font-[560] leading-5 text-ink">{lane.title}</span>
            </div>
            <div className={cn(s.laneTrack, s.laneDraw)} aria-hidden="true">
              {lane.cells.map((c, i) => <Seg key={i} cell={c} last={i === lane.cells.length - 1} />)}
            </div>
            <p className="sr-only">{lane.story}</p>
          </li>
        ))}
      </ol>

      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-2" aria-label="Legend">
        {(Object.keys(MARK_WORD) as Mark[]).map((m) => (
          <li key={m} className="inline-flex items-center gap-2">
            <span className={cn(s.mark, 'relative! left-0! top-0! translate-0!')} data-k={m} aria-hidden="true" />
            {MARK_WORD[m]}
          </li>
        ))}
        <li className="inline-flex items-center gap-2"><span className="inline-block h-[3px] w-6 bg-ink" aria-hidden="true" />Open</li>
        <li className="inline-flex items-center gap-2"><span className="inline-block w-6 border-t-2 border-dashed border-ink-3" aria-hidden="true" />Ignored, still seen</li>
      </ul>
    </figure>
  );
}

function Seg({ cell, last }: { cell: Cell; last: boolean }) {
  return (
    <span className={s.cell}>
      {cell.l && <span className={s.half} data-side="l" data-style={cell.l} />}
      {cell.r && <span className={s.half} data-side="r" data-style={cell.r} data-open-end={last ? '' : undefined} />}
      {cell.mark && <span className={s.mark} data-k={cell.mark} />}
    </span>
  );
}
