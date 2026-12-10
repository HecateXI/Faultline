import { cn } from '@/lib/cn';

/**
 * A hairline fracture drawn across a problem region: a jagged, mostly diagonal break with two short branches,
 * a critical-colour core and a faint spectral edge (spectral colour is allowed here: this is a diagnostic mark).
 * Stretched to its box (preserveAspectRatio none, non-scaling strokes), so it stays a hairline at any size.
 */
const MAIN = [[0, 30], [7, 33], [11, 31], [18, 38], [24, 37], [29, 44], [36, 43], [41, 49], [47, 47], [53, 54], [60, 52], [66, 58], [71, 57], [78, 63], [85, 61], [91, 67], [100, 66]] as const;
const BRANCHES = [[[29, 44], [32, 38], [31, 34], [35, 29]], [[66, 58], [64, 64], [67, 69]]] as const;

function d(points: ReadonlyArray<readonly [number, number]>, flip: boolean) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${flip ? 80 - y : y}`).join(' ');
}

export function Crack({ seed = 0, className, ...data }: { seed?: number; className?: string } & Record<`data-${string}`, string>) {
  const flip = seed % 2 === 1;
  const path = [d(MAIN, flip), ...BRANCHES.map((b) => d(b, flip))].join(' ');
  return (
    <svg {...data} viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={cn('pointer-events-none absolute inset-0 size-full overflow-visible', className)}>
      <path d={path} fill="none" stroke="var(--spectral-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" opacity="0.42" transform="translate(0.6 0.9)" />
      <path d={path} fill="none" stroke="var(--spectral-4)" strokeWidth="2" vectorEffect="non-scaling-stroke" opacity="0.5" transform="translate(-0.6 -0.7)" />
      <path d={path} fill="none" stroke="var(--critical)" strokeWidth="1.3" strokeLinejoin="miter" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
