'use client';
/**
 * Site architecture map: the pages the latest scan opened, in columns by click depth from the start page. A page
 * hangs under the page one click closer whose address is the longest prefix of its own (or the start page): it
 * shows where a page sits in the site's structure, not every link between pages (the scan does not store the link
 * graph). Each node shows the HTTP result and the problems found on that page; broken pages are drawn with a
 * dashed critical outline. Hover or focus a node to trace its path from the start page; choose it to see the
 * page's details and open its issues. Phones get the same pages as an indented list.
 */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { IconArrowRight, IconSeverity } from '@/components/icons';
import type { Severity } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { SitePage } from '@/server/queries/sites';

const SEVS: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEV_TEXT: Record<Severity, string> = { critical: 'text-critical', high: 'text-high', medium: 'text-medium', low: 'text-low' };
const SEV_BG: Record<Severity, string> = { critical: 'bg-critical', high: 'bg-high', medium: 'bg-medium', low: 'bg-low' };
const NODE_W = 208, NODE_H = 40, GAP_Y = 10, COL_W = 272, PAD = 8;

interface Node { page: SitePage; path: string; parent: number | null; col: number; row: number; broken: boolean; worst: Severity | null; total: number }

function pathOf(u: string): string {
  try { const x = new URL(u); return `${decodeURI(x.pathname).replace(/\/+$/, '') || '/'}${x.search}`; } catch { return u; }
}
const segs = (p: string) => p.split('?')[0].split('/').filter(Boolean);
const isPrefix = (a: string[], b: string[]) => a.length < b.length && a.every((s, i) => b[i] === s);

function layout(pages: SitePage[]): { nodes: Node[]; cols: number; rows: number } {
  const sorted = [...pages].sort((a, b) => a.depth - b.depth || pathOf(a.url).localeCompare(pathOf(b.url)));
  const nodes: Node[] = sorted.map((p) => {
    const worst = SEVS.find((s) => p.issues[s] > 0) ?? null;
    return { page: p, path: pathOf(p.url), parent: null, col: 0, row: 0, broken: !!p.error || (p.statusCode !== null && p.statusCode >= 400), worst, total: SEVS.reduce((n, s) => n + p.issues[s], 0) };
  });
  const depths = [...new Set(nodes.map((n) => n.page.depth))].sort((a, b) => a - b);
  const colOf = new Map(depths.map((d, i) => [d, i]));
  nodes.forEach((n, i) => {
    n.col = colOf.get(n.page.depth) ?? 0;
    if (i === 0) return;
    const mine = segs(n.path);
    let best: number | null = null, bestLen = -1;
    nodes.forEach((m, j) => {
      if (j === i || m.col !== n.col - 1) return;
      const theirs = segs(m.path);
      if ((theirs.length === 0 || isPrefix(theirs, mine)) && theirs.length > bestLen) { best = j; bestLen = theirs.length; }
    });
    n.parent = best ?? (n.col > 0 ? 0 : null);
  });
  // rows: each column ordered by its parents' rows, so children stay level with their parent
  let rows = 0;
  for (let c = 0; c < depths.length; c++) {
    const inCol = nodes.filter((n) => n.col === c).sort((a, b) => (a.parent === null ? -1 : nodes[a.parent].row) - (b.parent === null ? -1 : nodes[b.parent].row) || a.path.localeCompare(b.path));
    inCol.forEach((n, i) => { n.row = i; });
    rows = Math.max(rows, inCol.length);
  }
  return { nodes, cols: depths.length, rows };
}

function chain(nodes: Node[], i: number | null): Set<number> {
  const out = new Set<number>();
  let cur = i;
  while (cur !== null && !out.has(cur)) { out.add(cur); cur = nodes[cur].parent; }
  return out;
}

export function SiteMap({ pages, siteId, host }: { pages: SitePage[]; siteId: string; host: string }) {
  const { nodes, cols, rows } = useMemo(() => layout(pages), [pages]);
  const [hover, setHover] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const lit = useMemo(() => chain(nodes, hover ?? selected), [nodes, hover, selected]);
  const W = cols * COL_W - (COL_W - NODE_W) + PAD * 2;
  const H = rows * (NODE_H + GAP_Y) - GAP_Y + PAD * 2;
  const pos = (n: Node) => ({ x: PAD + n.col * COL_W, y: PAD + n.row * (NODE_H + GAP_Y) });
  const sel = selected !== null ? nodes[selected] : null;
  const broken = nodes.filter((n) => n.broken).length;

  return (
    <div>
      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
        <span>{nodes.length} {nodes.length === 1 ? 'page' : 'pages'} opened in {cols} {cols === 1 ? 'level' : 'levels'}</span>
        {broken > 0 && <span className="text-critical-ink">{broken} could not be opened or answered with an error</span>}
        <span>Lines show where a page sits in the address structure, not every link.</span>
      </p>

      {/* desktop map, with the chosen page's details beside it (below it on tablets) */}
      <div className="hidden md:block lg:flex lg:items-start lg:gap-8">
      <div className="app-map relative max-h-[560px] min-w-0 max-w-full overflow-auto rounded-lg border border-line lg:w-fit">
        <div className="relative" style={{ width: W, height: H }}>
          <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden="true" focusable="false">
            {nodes.map((n, i) => {
              if (n.parent === null) return null;
              const a = pos(nodes[n.parent]), b = pos(n);
              const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
              return <path key={i} d={`M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} className={cn('map-edge', lit.has(i) && lit.has(n.parent) && 'is-lit')} data-broken={n.broken || undefined} />;
            })}
          </svg>
          {nodes.map((n, i) => {
            const p = pos(n);
            return (
              <button
                key={n.page.id} type="button" onClick={() => setSelected(selected === i ? null : i)}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                aria-pressed={selected === i}
                aria-label={`${n.path}${n.page.title ? `, ${n.page.title}` : ''}: ${n.broken ? (n.page.error ? 'could not be opened' : `HTTP ${n.page.statusCode}`) : 'opened'}, ${n.total ? `${n.total} ${n.total === 1 ? 'problem' : 'problems'}` : 'no problems found'}`}
                title={n.page.title ?? n.path}
                className={cn('map-node absolute flex items-center gap-2 rounded-md border bg-surface px-2.5 text-left transition-[border-color,background-color,box-shadow,transform] duration-(--dur-quick)',
                  n.broken ? 'border-dashed border-critical' : 'border-line-strong', lit.has(i) && 'is-lit', selected === i && 'is-selected')}
                style={{ left: p.x, top: p.y, width: NODE_W, height: NODE_H }}
              >
                <span className={cn('size-2 shrink-0', n.broken ? 'border border-critical' : n.worst ? SEV_BG[n.worst] : 'bg-ink-3/50')} aria-hidden="true" />
                <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{i === 0 && n.path === '/' ? host : n.path}</span>
                {n.total > 0 && <span className="tabular shrink-0 text-2xs text-ink-2">{n.total}</span>}
                {n.broken && <span className="shrink-0 text-2xs text-critical-ink">{n.page.statusCode ?? 'err'}</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-3 min-h-[4.5rem] lg:sticky lg:top-6 lg:mt-0 lg:w-72 lg:shrink-0" aria-live="polite">
        {sel ? <PageDetail n={sel} siteId={siteId} /> : <MapLegend />}
      </div>
      </div>

      {/* phones: indented list */}
      <ul className="divide-y divide-line border-y border-line md:hidden">
        {[...nodes].sort((a, b) => a.path.localeCompare(b.path)).map((n) => (
          <li key={n.page.id}>
            <Link href={`/app/issues?site=${siteId}&page=${encodeURIComponent(n.page.url)}&status=all`} className="app-row flex min-h-11 items-center gap-2.5 py-2" style={{ paddingLeft: Math.min(n.page.depth, 4) * 12 }}>
              <span className={cn('size-2 shrink-0', n.broken ? 'border border-critical' : n.worst ? SEV_BG[n.worst] : 'bg-ink-3/50')} aria-hidden="true" />
              <span className="mono min-w-0 flex-1 truncate text-xs text-ink">{n.path}</span>
              {n.broken && <span className="shrink-0 text-2xs text-critical-ink">{n.page.error ? 'not opened' : `HTTP ${n.page.statusCode}`}</span>}
              {n.total > 0 && <span className="shrink-0 text-2xs text-ink-2">{n.total} {n.total === 1 ? 'problem' : 'problems'}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MapLegend() {
  return (
    <div className="border-t border-line pt-3 text-xs text-ink-3">
      <p className="text-ink-2">Choose a page to see its address, title, result and problems.</p>
      <ul className="mt-3 space-y-1.5">
        <li className="flex items-center gap-2"><span className="size-2 shrink-0 bg-critical" aria-hidden="true" />Colour: the most severe problem on the page</li>
        <li className="flex items-center gap-2"><span className="size-2 shrink-0 bg-ink-3/50" aria-hidden="true" />No problem found there</li>
        <li className="flex items-center gap-2"><span className="size-2 shrink-0 border border-critical" aria-hidden="true" />Dashed outline: could not be opened or answered with an error</li>
        <li className="flex items-center gap-2"><span className="tabular w-2 shrink-0 text-center text-ink-2" aria-hidden="true">3</span>Number of problems on the page</li>
      </ul>
    </div>
  );
}

function PageDetail({ n, siteId }: { n: Node; siteId: string }) {
  return (
    <div className="app-pop grid gap-x-8 gap-y-2 border-t border-line pt-3 sm:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-1">
      <div className="min-w-0">
        <p className="mono truncate text-sm text-ink">{n.path}</p>
        <p className="mt-0.5 text-xs text-ink-2 sm:truncate lg:whitespace-normal">{n.page.title ? `“${n.page.title}”` : 'No page title'}{n.page.pageType && n.page.pageType !== 'other' ? ` · ${n.page.pageType} page` : ''} · {n.page.depth === 0 ? 'start page' : `${n.page.depth} ${n.page.depth === 1 ? 'click' : 'clicks'} from the start page`}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className={n.broken ? 'text-critical-ink' : 'text-ink-2'}>{n.page.error ? 'Could not be opened' : n.page.statusCode ? `HTTP ${n.page.statusCode}` : 'No status recorded'}</span>
          {SEVS.filter((s) => n.page.issues[s] > 0).map((s) => (
            <span key={s} className="inline-flex items-center gap-1 text-ink-2"><IconSeverity severity={s} size={12} className={SEV_TEXT[s]} />{n.page.issues[s]} {s}</span>
          ))}
          {n.total === 0 && !n.broken && <span className="text-ink-3">No problems found on this page</span>}
        </p>
      </div>
      {n.total > 0 && (
        <Link href={`/app/issues?site=${siteId}&page=${encodeURIComponent(n.page.url)}&status=all`} className="link inline-flex min-h-8 items-center gap-1 self-center text-xs lg:self-start">
          Issues on this page<IconArrowRight size={12} />
        </Link>
      )}
    </div>
  );
}
