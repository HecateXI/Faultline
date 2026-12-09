import { sql } from 'drizzle-orm';
import { appDb, type Tx } from './client';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Run tenant queries for one organization. RLS restricts every statement to that org. */
export async function withOrg<T>(orgId: string, userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(orgId)) throw new Error('withOrg: invalid org id');
  if (userId !== null && !UUID.test(userId)) throw new Error('withOrg: invalid user id');
  return appDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${orgId}, true), set_config('app.user_id', ${userId ?? ''}, true), set_config('app.anon', '', true)`);
    return fn(tx);
  });
}

/** Run queries as a signed-in user with no organization selected (membership bootstrap, org creation). */
export async function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID.test(userId)) throw new Error('withUser: invalid user id');
  return appDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', '', true), set_config('app.user_id', ${userId}, true), set_config('app.anon', '', true)`);
    return fn(tx);
  });
}

/** Anonymous scope: can only see/create scans that belong to no organization (free public scans). */
export async function withAnon<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return appDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', '', true), set_config('app.user_id', '', true), set_config('app.anon', 'on', true)`);
    return fn(tx);
  });
}

/** Resolve a report share token to its scan and owning org (org may be null for free scans). */
export async function resolveShareToken(token: string): Promise<{ scanId: string; orgId: string | null } | null> {
  if (typeof token !== 'string' || token.length < 24 || token.length > 128) return null;
  const rows = await appDb().execute(sql`select scan_id, org_id from resolve_share_token(${token})`);
  const r = (rows as unknown as Array<{ scan_id: string; org_id: string | null }>)[0];
  return r ? { scanId: r.scan_id, orgId: r.org_id } : null;
}

/** Run fn in the right scope for a scan that may or may not belong to an org. */
export function withScanScope<T>(orgId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return orgId ? withOrg(orgId, null, fn) : withAnon(fn);
}
