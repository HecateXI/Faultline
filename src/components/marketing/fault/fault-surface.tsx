import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import s from './fault.module.css';

/*
 * A page surface split along two fault lines into three slabs. Each slab renders the same face and is
 * clipped to its own polygon, so when the slabs return to zero offset the face is whole again.
 * Mending is pure CSS: hover on the surface, hover or keyboard focus on any link in the surrounding
 * `.zone` (see faultZone), or `mended` from the caller (e.g. while a retry runs). Decorative only.
 */

type P = readonly [number, number];
const F1: P[] = [[34, 0], [37, 18], [33, 36], [39, 55], [38.2, 60], [36, 74], [41, 100]];
const F2: P[] = [[38.2, 60], [48, 62], [58, 57], [69, 64], [82, 58], [100, 54]];
const at = (pts: readonly P[]) => pts.map(([x, y]) => `${x}% ${y}%`).join(', ');
const line = (pts: readonly P[]) => pts.map(([x, y]) => `${x},${y}`).join(' ');

const SLABS: Array<{ clip: string; tx: number; ty: number; r: number }> = [
  { clip: `polygon(0% 0%, ${at(F1)}, 0% 100%)`, tx: -10, ty: 4, r: -0.9 },
  { clip: `polygon(${at(F1.slice(0, 5))}, ${at(F2.slice(1))}, 100% 0%)`, tx: 7, ty: -9, r: 0.5 },
  { clip: `polygon(${at(F2)}, 100% 100%, ${at(F1.slice(4).reverse())})`, tx: 16, ty: 20, r: 1.5 },
];

export function FaultSurface({ face, caption, mended = false, className }: { face: string; caption?: string; mended?: boolean; className?: string }) {
  return (
    <div className={cn(s.surface, className)} data-mended={mended || undefined} aria-hidden="true">
      <svg className={s.cracks} viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points={line(F1)} vectorEffect="non-scaling-stroke" />
        <polyline points={line(F2)} vectorEffect="non-scaling-stroke" />
      </svg>
      {SLABS.map((slab, i) => (
        <div key={i} className={s.slab} style={{ clipPath: slab.clip, '--tx': `${slab.tx}px`, '--ty': `${slab.ty}px`, '--r': `${slab.r}deg`, '--i': i } as CSSProperties}>
          <div className={s.face}>
            <div className={s.chrome}><span className={s.dot} /><span /><span /><span /></div>
            <p className={s.numeral}>{face}</p>
            <div className={s.lines}><span /><span /><span /></div>
            {caption ? <p className={s.caption}>{caption}</p> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Class for the element whose links and buttons mend the surface on hover or keyboard focus. */
export const faultZone = s.zone;
