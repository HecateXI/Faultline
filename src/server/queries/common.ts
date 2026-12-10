import 'server-only';
/**
 * Shared helpers for the dashboard read models (src/server/queries/*).
 *
 * Every query runs through withOrg(orgId, userId) (role faultline_app, row-level security enforced) and also
 * filters by org_id explicitly. Results are plain serialisable data (ISO strings, no Date objects) so they can
 * be passed to client components. Text that came from scanned websites (titles, URLs, quotes) is untrusted:
 * render it as text only.
 */
import { withOrg } from '@/db/tenant';
import type { Tx } from '@/db/client';
import type { Severity } from '@/engine/types';

export interface Ctx { orgId: string; userId: string }

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

export function inOrg<T>(ctx: Ctx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withOrg(ctx.orgId, ctx.userId, fn);
}

/** Raw rows from tx.execute(sql``): postgres timestamps arrive as text ("2026-12-10 16:59:49.18+00"). */
export function iso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  const s = String(v).trim().replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00');
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export const isoReq = (v: unknown): string => iso(v) ?? new Date(0).toISOString();
export const int = (v: unknown): number => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? Math.trunc(n) : 0; };
export const intOrNull = (v: unknown): number | null => (v == null ? null : int(v));

export const SEVERITY_RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };
export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];
export type SeverityCounts = Record<Severity, number>;
export const emptyCounts = (): SeverityCounts => ({ critical: 0, high: 0, medium: 0, low: 0 });

/** Rows of tx.execute come back as an array-like result; this narrows them for mapping. */
export const rows = <T>(r: unknown): T[] => r as T[];
