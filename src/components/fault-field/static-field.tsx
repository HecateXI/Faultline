/**
 * The Fault Field as a still: the same procedural sculpture and camera as the WebGL engine, drawn as SVG
 * hairlines in the canonical 1600 x 1000 frame. Server component (no JS). It is the placeholder before the
 * engine loads, and the permanent picture when WebGL is unavailable, the context is lost, the device asks to
 * save data, or the visitor prefers reduced motion. Colours come from CSS variables, so it follows the theme.
 */
import { buildStill, FRAME, type StillPath } from './geometry';

interface Group { d: string; o: number; w: number; dots: boolean }
let cache: Group[] | null = null;

/** Paths with the same opacity and weight are merged and written with relative, integer coordinates. */
function groups(): Group[] {
  if (cache) return cache;
  const paths: StillPath[] = buildStill({ rows: 30, samples: 40 });
  const map = new Map<string, Group>();
  for (const p of paths) {
    const o = Math.round(p.o * 20) / 20;
    const dots = p.kind === 'dots';
    const key = `${o}:${p.w}:${dots}`;
    const g = map.get(key) ?? { d: '', o, w: p.w, dots };
    g.d += compact(p.d);
    map.set(key, g);
  }
  cache = [...map.values()];
  return cache;
}

/** "M1.2 3.4L5.6 7.8" (absolute) -> "M1 3l4 4" (first point absolute, then integer deltas). */
function compact(d: string): string {
  const nums = d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  let out = '';
  let px = 0, py = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = Math.round(nums[i]), y = Math.round(nums[i + 1]);
    if (i === 0) out += `M${x} ${y}`;
    else {
      const dx = x - px, dy = y - py;
      if (dx === 0 && dy === 0) continue;
      out += `l${dx}${dy < 0 ? '' : ' '}${dy}`;
    }
    px = x; py = y;
  }
  return out;
}

export function StaticField({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${FRAME.width} ${FRAME.height}`} preserveAspectRatio="xMidYMid meet"
      aria-hidden="true" focusable="false" className={className} data-field-still=""
    >
      <g fill="none" stroke="var(--field-ink)" strokeLinecap="round" strokeLinejoin="round">
        {groups().map((g, i) => (
          <path key={i} d={g.d} strokeOpacity={g.o} strokeWidth={g.w * 0.75} strokeDasharray={g.dots ? '0.01 4.5' : undefined} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    </svg>
  );
}
