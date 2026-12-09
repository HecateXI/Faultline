import postgres from 'postgres';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from './schema';

export type Db = PostgresJsDatabase<typeof schema>;
/** A transaction handle; structurally compatible with Db for queries. */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const isTest = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';
function url(kind: 'app' | 'owner'): string {
  const name = `${isTest ? 'TEST_' : ''}DATABASE_${kind === 'owner' ? 'OWNER_' : ''}URL`;
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

const g = globalThis as unknown as { __flApp?: Db; __flOwner?: Db };

/**
 * Tenant-scoped connection (role faultline_app, row-level security enforced).
 * Do not query tenant tables on this directly: use withOrg / withUser / withAnon from ./tenant.
 */
export function appDb(): Db {
  return (g.__flApp ??= drizzle(postgres(url('app'), { max: 10, onnotice: () => {} }), { schema }));
}

/**
 * Privileged connection (role faultline_owner, bypasses RLS).
 * Only for: the scan worker, auth/session lookups, staff tools, rate limiting, seeds and tests.
 * Never use it to serve tenant data to a tenant request.
 */
export function ownerDb(): Db {
  return (g.__flOwner ??= drizzle(postgres(url('owner'), { max: 5, onnotice: () => {} }), { schema }));
}

export { schema };
