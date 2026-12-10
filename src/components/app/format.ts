/**
 * Formatting for the signed-in app. Pure and isomorphic. Dates are UTC so server and client agree; relative
 * times take an explicit `now` (server render time) so they never differ between server and client.
 */
import type { MemberRole } from '@/db/schema';
export { categoryLabel, DIFFICULTY_HINT, DIFFICULTY_LABEL, formatDate, formatDateTime, formatDuration, formatInt, pageLabel, safeHref, shortUrl, truncateMiddle, viewportWords } from '@/components/report/format';
import { formatDate } from '@/components/report/format';

export function timeAgo(iso: string | null | undefined, now: number): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.round((now - t) / 1000);
  if (s < 0) {
    const f = -s;
    if (f < 3600) return `in ${Math.max(1, Math.round(f / 60))} min`;
    if (f < 86400) return `in ${Math.round(f / 3600)} h`;
    const d = Math.round(f / 86400);
    return d === 1 ? 'tomorrow' : `in ${d} days`;
  }
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  return formatDate(iso);
}

/** "10 Dec" (UTC), for axes. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]}`;
}

export const ORIGIN_LABEL: Record<string, string> = { dashboard: 'Manual', scheduled: 'Scheduled', retest: 'Retest', free: 'Free scan', lead: 'Prospect' };
export const SCHEDULE_LABEL: Record<'manual' | 'weekly' | 'daily', string> = { manual: 'Manual only', weekly: 'Every week', daily: 'Every day' };
export const SCAN_STATUS_LABEL: Record<string, string> = {
  queued: 'Waiting for a scanner', running: 'Scanning', completed: 'Completed', failed: 'Failed', blocked: 'Could not scan', canceled: 'Canceled',
};
export const ROLE_LABEL: Record<MemberRole, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' };
export const ROLE_HINT: Record<MemberRole, string> = {
  owner: 'Everything, including plan, members and deleting the organization.',
  admin: 'Manages sites, schedules, verification and share links.',
  member: 'Runs scans and retests, resolves and ignores issues.',
  viewer: 'Reads sites, issues and reports. Changes nothing.',
};

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Path of a URL for compact display ("/contact"); the host when it is the root. */
export function pathOf(url: string | null | undefined): string {
  if (!url) return '';
  try { const u = new URL(url); return `${decodeURI(u.pathname)}${u.search}` || '/'; } catch { return url; }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** The time a server render runs at (pages pass it down so every relative time on a page agrees). */
export const requestTime = (): number => Date.now();
