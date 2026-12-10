import type { Viewport } from '@/engine/types';
import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';
import { MiniSite } from '@/components/marketing/demo/mini-site';
import { NATIVE, PROBLEM_BY_ID, type ProblemId } from '@/components/marketing/demo/example';

/**
 * A magnified crop of the miniature site around one problem: the "evidence screenshot" with the region
 * outlined. The site inside is re-laid out at the larger size (not scaled up), so text stays sharp.
 */
export function cropWindow(id: ProblemId, viewport: Viewport, aspect: number, pad = 1.5) {
  const spot = PROBLEM_BY_ID[id].spots[viewport]!;
  const n = NATIVE[viewport];
  const r = spot.rect;
  const allowBeyond = id === 'overflow'; // show the part of the table that sticks out past the screen
  const maxW = allowBeyond ? n.w + 140 : n.w;
  let w = Math.max(r.w * pad, r.h * pad * 2.2 * aspect, viewport === 'mobile' ? 260 : 420);
  w = Math.min(w, maxW);
  const h = w / aspect;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  const x = Math.max(0, Math.min(cx - w / 2, maxW - w));
  const y = Math.max(0, Math.min(cy - h / 2, n.h - h));
  return { x, y, w, h, n, spot };
}

export function Crop({ id, viewport, aspect = 16 / 10, pad, fixed = false, className, spotClassName, spotChildren }: { id: ProblemId; viewport: Viewport; aspect?: number; pad?: number; fixed?: boolean; className?: string; spotClassName?: string; spotChildren?: (id: ProblemId) => ReactNode }) {
  const { x, y, w, h, n, spot } = cropWindow(id, viewport, aspect, pad);
  return (
    <div aria-hidden="true" className={cn('relative overflow-hidden bg-surface-2', className)} style={{ aspectRatio: String(aspect) }}>
      <MiniSite
        viewport={viewport} page={spot.page} visitor menuOpen={spot.menuOpen} spots={[id]} spotClassName={spotClassName} spotChildren={spotChildren}
        fixed={fixed ? [id] : []} ghost={id === 'overflow'}
        style={{ position: 'absolute', width: `${(n.w / w) * 100}%`, left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%` }}
      />
    </div>
  );
}
