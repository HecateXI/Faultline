import { VIEWPORTS, type Category, type Confidence, type Difficulty, type Severity, type Viewport } from '@/engine/types';

/**
 * The fictional business used by the homepage story and the interactive demo. Everything here is made up and
 * must always be shown with EXAMPLE.label (or an equivalent "Example · fictional business" note). The
 * problems are kinds the scanner really detects (see capabilities.ts); the wording follows the product's
 * evidence rules: quote what the page says, say what a customer experiences, never invent money or numbers.
 */
export const EXAMPLE = {
  name: 'Northquay Physio',
  host: 'northquay-physio.example',
  label: 'Example · fictional business, not a real scan',
  short: 'Example · fictional business',
  /** Illustrative score for the example report (matches its findings: 1 critical, 2 high, 2 medium). */
  score: 58,
} as const;

export type PageId = 'home' | 'prices' | 'contact' | 'notfound';
export type ProblemId = 'cookie' | 'link' | 'price' | 'map' | 'overflow';
export interface Rect { x: number; y: number; w: number; h: number }

/** Native viewport sizes, identical to the scanner's (src/engine/types.ts VIEWPORTS). */
export const NATIVE: Record<Viewport, { w: number; h: number }> = {
  desktop: { w: VIEWPORTS.desktop.width, h: VIEWPORTS.desktop.height },
  mobile: { w: VIEWPORTS.mobile.width, h: VIEWPORTS.mobile.height },
};

export const PAGE_PATH: Record<PageId, string> = { home: '/', prices: '/prices', contact: '/contact', notfound: '/treatments' };

/** Layer of the miniature site an element lives on (the story separates them in depth). */
export type LayerId = 'page' | 'embed' | 'controls' | 'overlay';

export interface ProblemSpot {
  page: PageId;
  /** Region in native CSS px of that viewport (what the highlight outlines). */
  rect: Rect;
  layer: LayerId;
  /** The phone menu must be open to see this spot. */
  menuOpen?: boolean;
}

/** Where the same check was made on a viewport the problem does not affect, and passed (the demo outlines it). */
export interface PassSpot { page: PageId; rect: Rect; note: string }

export type EvidenceLine =
  | { kind: 'screenshot'; caption: string }
  | { kind: 'element'; rows: Array<[string, string]> }
  | { kind: 'http'; method: 'GET'; url: string; status: number; statusText: string; foundOn: string; linkText?: string }
  | { kind: 'comparison'; label: string; values: Array<{ value: string; path: string; context: string }> }
  | { kind: 'console'; level: 'error'; message: string; source: string }
  | { kind: 'metric'; label: string; value: string };

export interface ExampleProblem {
  id: ProblemId;
  /** Position in the ranked report (1 = fix first). */
  rank: number;
  /** Order in which the story's scan comes across it (crawl order). */
  found: number;
  severity: Severity;
  confidence: Confidence;
  category: Category;
  difficulty: Difficulty;
  title: string;
  /** Two to four words for pins and tight spaces. */
  short: string;
  /** Viewports on which the problem happens. */
  viewports: Viewport[];
  spots: Partial<Record<Viewport, ProblemSpot>>;
  /** Viewports where the problem does not happen: what the scan saw there instead. */
  passes?: Partial<Record<Viewport, PassSpot>>;
  evidence: Partial<Record<Viewport, EvidenceLine[]>>;
  impact: string;
  recommendation: string;
  /** What the "Preview the fix" state shows. */
  fixPreview: string;
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Quick fix', moderate: 'Some work', hard: 'Needs a developer' };

const shot = (v: Viewport, path: string) => ({ kind: 'screenshot' as const, caption: `${v === 'mobile' ? 'phone' : 'desktop'} ${NATIVE[v].w}×${NATIVE[v].h} · ${path}` });

export const PROBLEMS: ExampleProblem[] = [
  {
    id: 'cookie', rank: 1, found: 2, severity: 'critical', confidence: 'confirmed', category: 'mobile', difficulty: 'easy',
    title: '“Book now” cannot be tapped on a phone',
    short: 'Book now covered',
    viewports: ['mobile'],
    spots: { mobile: { page: 'home', rect: { x: 12, y: 772, w: 366, h: 56 }, layer: 'controls' } },
    passes: { desktop: { page: 'home', rect: { x: 24, y: 540, w: 470, h: 248 }, note: 'At desktop size the banner sits in a corner and “Book now” can still be clicked.' } },
    evidence: {
      mobile: [
        shot('mobile', '/'),
        { kind: 'element', rows: [['element', 'a.book-bar “Book now”'], ['covered by', 'div#cookie-consent'], ['tap test', '0 of 5 points reach the button']] },
      ],
    },
    impact: 'A first-time visitor on a phone taps “Book now” and nothing happens: the cookie banner sits on top of it.',
    recommendation: 'Make the banner shorter on small screens, or move it clear of the booking bar.',
    fixPreview: 'The banner is shorter and sits above the booking bar, so “Book now” can be tapped.',
  },
  {
    id: 'link', rank: 2, found: 1, severity: 'high', confidence: 'confirmed', category: 'navigation', difficulty: 'easy',
    title: '“Treatments & prices” in the menu leads to a missing page',
    short: 'Menu link: 404',
    viewports: ['desktop', 'mobile'],
    spots: {
      desktop: { page: 'home', rect: { x: 610, y: 24, w: 214, h: 36 }, layer: 'controls' },
      mobile: { page: 'home', rect: { x: 12, y: 84, w: 366, h: 56 }, layer: 'overlay', menuOpen: true },
    },
    evidence: {
      desktop: [shot('desktop', '/'), { kind: 'http', method: 'GET', url: '/treatments', status: 404, statusText: 'Not Found', foundOn: '/ (main menu)', linkText: 'Treatments & prices' }],
      mobile: [shot('mobile', '/ (menu open)'), { kind: 'http', method: 'GET', url: '/treatments', status: 404, statusText: 'Not Found', foundOn: '/ (main menu)', linkText: 'Treatments & prices' }],
    },
    impact: 'Someone looking for your treatments and prices lands on an error page instead.',
    recommendation: 'Point the menu link at /prices, or put the old page back.',
    fixPreview: 'The menu link now opens /prices, which loads.',
  },
  {
    id: 'price', rank: 3, found: 4, severity: 'high', confidence: 'suspected', category: 'consistency', difficulty: 'easy',
    title: 'Two different prices for a first appointment',
    short: '€55 or €65?',
    viewports: ['desktop', 'mobile'],
    spots: {
      desktop: { page: 'home', rect: { x: 56, y: 480, w: 420, h: 40 }, layer: 'page' },
      mobile: { page: 'home', rect: { x: 12, y: 314, w: 366, h: 36 }, layer: 'page' },
    },
    evidence: {
      desktop: [{ kind: 'comparison', label: 'Price of a first appointment', values: [
        { value: '€55', path: '/', context: 'First appointment from €55' },
        { value: '€65', path: '/prices', context: 'Initial assessment (45 min) · €65' },
      ] }, shot('desktop', '/')],
      mobile: [{ kind: 'comparison', label: 'Price of a first appointment', values: [
        { value: '€55', path: '/', context: 'First appointment from €55' },
        { value: '€65', path: '/prices', context: 'Initial assessment (45 min) · €65' },
      ] }, shot('mobile', '/')],
    },
    impact: 'A new patient may expect to pay €55 and be asked for €65 at the desk.',
    recommendation: 'Check which price is right and update the other page. Only you know which one is correct.',
    fixPreview: 'The home page and /prices now quote the same price.',
  },
  {
    id: 'map', rank: 4, found: 5, severity: 'medium', confidence: 'confirmed', category: 'errors', difficulty: 'moderate',
    title: 'The map on the contact page does not load',
    short: 'Map fails to load',
    viewports: ['desktop', 'mobile'],
    spots: {
      desktop: { page: 'contact', rect: { x: 700, y: 150, w: 602, h: 440 }, layer: 'embed' },
      mobile: { page: 'contact', rect: { x: 20, y: 404, w: 350, h: 250 }, layer: 'embed' },
    },
    evidence: {
      desktop: [shot('desktop', '/contact'), { kind: 'console', level: 'error', message: 'Failed to load resource: the server responded with a status of 404 (Not Found)', source: '/assets/js/map-embed.js' }],
      mobile: [shot('mobile', '/contact'), { kind: 'console', level: 'error', message: 'Failed to load resource: the server responded with a status of 404 (Not Found)', source: '/assets/js/map-embed.js' }],
    },
    impact: 'Visitors looking for directions see an empty box where the map should be.',
    recommendation: 'Re-add the map embed, or replace it with the address and a link to directions.',
    fixPreview: 'The map loads again on the contact page.',
  },
  {
    id: 'overflow', rank: 5, found: 3, severity: 'medium', confidence: 'confirmed', category: 'mobile', difficulty: 'moderate',
    title: 'The opening-hours table is wider than a phone screen',
    short: 'Page slides sideways',
    viewports: ['mobile'],
    spots: { mobile: { page: 'home', rect: { x: 20, y: 372, w: 470, h: 176 }, layer: 'page' } },
    passes: { desktop: { page: 'home', rect: { x: 52, y: 664, w: 1262, h: 66 }, note: 'At desktop size the opening hours fit on the screen.' } },
    evidence: {
      mobile: [shot('mobile', '/'), { kind: 'metric', label: 'page width on a 390 px screen', value: '490 px' }, { kind: 'element', rows: [['element', 'table.hours'], ['right edge', '490 px (screen ends at 390 px)']] }],
    },
    impact: 'On a phone, part of the opening hours is cut off and the whole page slides sideways.',
    recommendation: 'Let the table wrap, or stack its columns on small screens.',
    fixPreview: 'The table stacks on small screens and fits the phone.',
  },
];

export const PROBLEM_BY_ID = Object.fromEntries(PROBLEMS.map((p) => [p.id, p])) as Record<ProblemId, ExampleProblem>;
export const RANKED = [...PROBLEMS].sort((a, b) => a.rank - b.rank);
export const FOUND_ORDER = [...PROBLEMS].sort((a, b) => a.found - b.found);

export const viewportName = (v: Viewport) => (v === 'mobile' ? 'Phone' : 'Desktop');

/** The single most telling piece of evidence, as one diagnostic line (rendered in mono, as text). */
export function keyEvidence(p: ExampleProblem, viewport: Viewport): string {
  const ev = p.evidence[viewport] ?? [];
  const find = <K extends EvidenceLine['kind']>(k: K) => ev.find((e): e is Extract<EvidenceLine, { kind: K }> => e.kind === k);
  const c = find('comparison');
  if (c) return c.values.map((v) => `${v.path} “${v.value}”`).join(' · ');
  const h = find('http');
  if (h) return `${h.method} ${h.url} · ${h.status} ${h.statusText}`;
  const k = find('console');
  if (k) return `console: 404 · ${k.source}`;
  const m = find('metric');
  if (m) return `${m.value} wide on a ${NATIVE[viewport].w} px screen`;
  const e = find('element');
  if (e) return e.rows.slice(0, 2).map(([a, b]) => `${a} ${b}`).join(' · ');
  return '';
}
