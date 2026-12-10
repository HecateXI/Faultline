import type { Severity } from '@/engine/types';

/**
 * Fictional client sites for the agency workspace illustration. Every name and host is invented (.example);
 * scores follow the real method's shape (a confirmed critical problem caps a site at 59), but nothing here
 * comes from a real scan.
 */

export const DAYS = 56;

export interface WsIssue { title: string; severity: Severity; from: number; to?: number }
export interface WsSite {
  id: string; host: string; kind: string; schedule: 'weekly' | 'daily';
  /** Score changes: the score from `day` on (first entry is day 0). */
  scores: Array<{ day: number; score: number }>;
  issues: WsIssue[];
  /** Day of a re-test scan outside the schedule. */
  retests?: number[];
}

export const SITES: WsSite[] = [
  {
    id: 'harbourside', host: 'harbourside-bakery.example', kind: 'Bakery', schedule: 'weekly', retests: [32],
    scores: [{ day: 0, score: 84 }, { day: 28, score: 59 }, { day: 32, score: 84 }, { day: 49, score: 88 }],
    issues: [
      { title: '“Order online” leads to a missing page', severity: 'critical', from: 28, to: 32 },
      { title: 'Opening hours differ between two pages', severity: 'medium', from: 0 },
      { title: 'Footer text has too little contrast', severity: 'low', from: 0, to: 49 },
    ],
  },
  {
    id: 'kestrel', host: 'kestrel-joinery.example', kind: 'Joinery', schedule: 'weekly',
    scores: [{ day: 0, score: 74 }, { day: 21, score: 81 }],
    issues: [
      { title: 'Two gallery images do not display', severity: 'medium', from: 0, to: 21 },
      { title: 'The quote form has no visible send button on phones', severity: 'high', from: 0 },
    ],
  },
  {
    id: 'fenwick', host: 'fenwick-dental.example', kind: 'Dental practice', schedule: 'daily',
    scores: [{ day: 0, score: 92 }, { day: 40, score: 90 }],
    issues: [{ title: 'A jump link does not find its section', severity: 'low', from: 40 }],
  },
  {
    id: 'olive', host: 'olive-and-ash.example', kind: 'Restaurant', schedule: 'weekly',
    scores: [{ day: 0, score: 68 }, { day: 35, score: 73 }],
    issues: [
      { title: 'The menu page is slow to show on a phone', severity: 'medium', from: 0 },
      { title: 'The phone number differs between pages', severity: 'high', from: 0, to: 35 },
    ],
  },
  {
    id: 'northgate', host: 'northgate-gym.example', kind: 'Gym', schedule: 'daily',
    scores: [{ day: 0, score: 81 }, { day: 44, score: 76 }],
    issues: [
      { title: 'The timetable page scrolls sideways on phones', severity: 'medium', from: 44 },
      { title: 'Some menu links are small to tap', severity: 'low', from: 0 },
    ],
  },
  {
    id: 'brightwater', host: 'brightwater-hotel.example', kind: 'Hotel', schedule: 'daily',
    scores: [{ day: 0, score: 59 }, { day: 52, score: 83 }],
    issues: [
      { title: '“Check availability” is covered by the chat widget on phones', severity: 'critical', from: 0, to: 52 },
      { title: 'A room page shows a server error', severity: 'high', from: 0 },
    ],
  },
  {
    id: 'millane', host: 'mill-lane-florist.example', kind: 'Florist', schedule: 'weekly',
    scores: [{ day: 0, score: 95 }],
    issues: [{ title: 'The copyright year is out of date', severity: 'low', from: 0 }],
  },
  {
    id: 'copperfield', host: 'copperfield-plumbing.example', kind: 'Plumbing', schedule: 'weekly',
    scores: [{ day: 0, score: 77 }, { day: 14, score: 84 }],
    issues: [
      { title: 'The call link has an invalid number', severity: 'high', from: 0, to: 14 },
      { title: 'Two pages answer slowly', severity: 'medium', from: 0 },
    ],
  },
];

export const scanDays = (s: WsSite): number[] => {
  const step = s.schedule === 'daily' ? 1 : 7;
  const days: number[] = [];
  for (let d = 0; d <= DAYS; d += step) days.push(d);
  return [...days, ...(s.retests ?? [])].sort((a, b) => a - b);
};

/** The last scan on or before `day` (scores and issues only change when a scan happens). */
export const lastScan = (s: WsSite, day: number): number => scanDays(s).filter((d) => d <= day).pop() ?? 0;

export const scoreAt = (s: WsSite, day: number): number => {
  const at = lastScan(s, day);
  return s.scores.filter((x) => x.day <= at).pop()!.score;
};

export const openAt = (s: WsSite, day: number): WsIssue[] => {
  const at = lastScan(s, day);
  return s.issues.filter((i) => i.from <= at && (i.to === undefined || i.to > at));
};

const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const worstAt = (s: WsSite, day: number): Severity | null =>
  openAt(s, day).map((i) => i.severity).sort((a, b) => SEV_RANK[a] - SEV_RANK[b])[0] ?? null;

/** What changed at the last scan on or before `day`, in a few words. */
export function lastEvent(s: WsSite, day: number): string {
  const at = lastScan(s, day);
  const isRetest = s.retests?.includes(at);
  const opened = s.issues.filter((i) => i.from === at && at > 0);
  const closed = s.issues.filter((i) => i.to === at);
  const when = at === 0 ? 'First scan' : `${isRetest ? 'Re-test' : 'Scan'} on day ${at}`;
  if (opened.length) return `${when}: ${opened.length} new ${opened.length === 1 ? 'issue' : 'issues'}.`;
  if (closed.length) return `${when}: ${closed.length} ${closed.length === 1 ? 'issue' : 'issues'} resolved.`;
  return `${when}: nothing new.`;
}
