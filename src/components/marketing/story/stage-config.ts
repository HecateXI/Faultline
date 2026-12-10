import type { Viewport } from '@/engine/types';
import type { ProblemId } from '@/components/marketing/demo/example';

/**
 * Shared, dependency-free constants for the story stage (used by the server markup and the client director).
 * Scene units (su): the stage scene is 1000 x 720 su and scales with its container.
 */

/** Must match the stage media query in story.module.css. */
export const STAGE_QUERY = '(min-width: 1024px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)';

export type StageDevice = 'desktop' | 'phone' | 'prices' | 'contact' | 'notfound';

/** Where each problem is shown in the stage (one device per problem). */
export const STAGE_SPOT: Record<ProblemId, { dev: StageDevice; viewport: Viewport }> = {
  link: { dev: 'desktop', viewport: 'desktop' },
  cookie: { dev: 'phone', viewport: 'mobile' },
  overflow: { dev: 'phone', viewport: 'mobile' },
  price: { dev: 'desktop', viewport: 'desktop' },
  map: { dev: 'contact', viewport: 'desktop' },
};

/** Act 1 layout in su. The phone frame's screen is 91.6 % of its width (4.2 % bezel each side). */
export const LAYOUT = {
  desktop: { x: 78, y: 86, w: 680, chrome: 29.9 },
  phone: { x: 708, y: 196, w: 214, bezel: 8.99 },
} as const;

/** Timeline length in viewport heights of scroll. The track is (TOTAL + 1) x 100svh tall (see CSS). */
export const STAGE_TOTAL = 6.0;
