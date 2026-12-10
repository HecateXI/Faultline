'use client';
/**
 * The pages of a running scan as a growing map: one node per page the scanner reported opening (from the
 * engine's own page events, never guessed), in columns by depth under the page whose address is the longest
 * prefix of its own. The page being opened right now carries the beam; pages that failed or answered with an
 * error are drawn dashed in the critical colour. New nodes arrive with a short clip reveal (none under reduced
 * motion). Decorative duplicate of the accessible list beside it: aria-hidden.
 */
import { useMemo } from 'react';
import type { PageNode } from '@/components/report/live/structure';
import { cn } from '@/lib/cn';

const NODE_W = 184, NODE_H = 32, GAP_Y = 8, COL_W = 232, PAD = 8;
const segs = (p: string) => p.split('?')[0].split('/').filter(Boolean);

interface Placed { n: PageNode; col: number; row: number; parent: number | null }

function place(nodes: PageNode[]): { placed: Placed[]; cols: number; rows: number } {
  const sorted = [...nodes].sort((a, b) => a.depth - b.depth || a.order - b.order);
  const placed: Placed[] = sorted.map((n) => ({ n, col: n.depth, row: 0, parent: null }));
  placed.forEach((p, i) => {
    if (p.col === 0) return;
    const mine = segs(p.n.path);
    let best = -1, bestLen = -1;
    placed.forEach((q, j) => {
      if (j === i || q.col !== p.col - 1) return;
      const theirs = segs(q.n.path);
      if (theirs.length < mine.length && theirs.every((s, k) => mine[k] === s) && theirs.length > bestLen) { best = j; bestLen = theirs.length; }
    });
    p.parent = best >= 0 ? best : placed.findIndex((q) => q.col === 0);
    if (p.parent < 0) p.parent = null;
  });
  // Columns: stable order of arrival within each column, so a node never jumps once it has appeared.
  let rows = 0;
  const cols = Math.max(1, ...placed.map((p) => p.col + 1));
  for (let c = 0; c < cols; c++) {
    const inCol = placed.filter((p) => p.col === c).sort((a, b) => a.n.order - b.n.order);
    inCol.forEach((p, i) => { p.row = i; });
    rows = Math.max(rows, inCol.length);
  }
  return { placed, cols, rows };
}

export function LiveMap({ nodes, current, host }: { nodes: PageNode[]; current: string | null; host: string }) {
  const { placed, cols, rows } = useMemo(() => place(nodes), [nodes]);
  const W = cols * COL_W - (COL_W - NODE_W) + PAD * 2;
  const H = Math.max(1, rows) * (NODE_H + GAP_Y) - GAP_Y + PAD * 2;
  const pos = (p: Placed) => ({ x: PAD + p.col * COL_W, y: PAD + p.row * (NODE_H + GAP_Y) });
  return (
    <div className="app-map relative max-h-[420px] overflow-auto rounded-lg border border-line" aria-hidden="true">
      <div className="relative" style={{ width: W, height: H }}>
        <svg className="pointer-events-none absolute inset-0" width={W} height={H} focusable="false">
          {placed.map((p, i) => {
            if (p.parent === null) return null;
            const a = pos(placed[p.parent]), b = pos(p);
            const x1 = a.x + NODE_W, y1 = a.y + NODE_H / 2, x2 = b.x, y2 = b.y + NODE_H / 2, mx = (x1 + x2) / 2;
            const bad = p.n.failed || (p.n.errorStatus !== null && p.n.errorStatus >= 400);
            return <path key={p.n.path} d={`M${x1} ${y1}C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} className={cn('map-edge live-edge-in', p.n.path === current && 'is-lit')} data-broken={bad || undefined} style={{ ['--i' as string]: i }} />;
          })}
        </svg>
        {placed.map((p) => {
          const { x, y } = pos(p);
          const bad = p.n.failed || (p.n.errorStatus !== null && p.n.errorStatus >= 400);
          const now = p.n.path === current;
          return (
            <div key={p.n.path}
              className={cn('live-node-in absolute flex items-center gap-2 rounded-md border bg-surface px-2.5', bad ? 'border-dashed border-critical' : now ? 'live-node-now border-accent' : 'border-line-strong')}
              style={{ left: x, top: y, width: NODE_W, height: NODE_H }}>
              <span className={cn('size-1.5 shrink-0', bad ? 'border border-critical' : now ? 'bg-accent' : 'bg-ink-3')} />
              <span className="mono min-w-0 flex-1 truncate text-2xs text-ink">{p.col === 0 && p.n.path === '/' ? host : p.n.path}</span>
              {bad && <span className="shrink-0 text-2xs text-critical-ink">{p.n.errorStatus ?? 'err'}</span>}
              {!bad && (p.n.desktop || p.n.mobile) && (
                <span className="flex shrink-0 gap-0.5" title={[p.n.desktop && 'desktop', p.n.mobile && 'phone'].filter(Boolean).join(' and ')}>
                  <span className={cn('h-2 w-3 rounded-[1px] border', p.n.desktop ? 'border-ink-2 bg-ink-2/40' : 'border-line-strong')} />
                  <span className={cn('h-2 w-1.5 rounded-[1px] border', p.n.mobile ? 'border-ink-2 bg-ink-2/40' : 'border-line-strong')} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
