/**
 * Audit logging for the Growth Engine. Every admin action and every security-relevant system action writes one row
 * to audit_logs with org_id NULL (so no tenant can ever read it) and an action name starting with "growth.".
 *
 * Meta is scrubbed before it is written: email addresses are replaced, secret-looking keys are redacted, strings are
 * truncated. Audit rows must survive the erasure of a prospect, so they never contain an address, a name or a
 * message body: log ids and hashes instead.
 */
import { sql } from 'drizzle-orm';
import { ownerDb } from '@/db/client';
import { audit } from '@/server/audit';
import type { GrowthActor } from './types';

export type GrowthAuditAction = `growth.${string}`;

export interface GrowthAuditEntry {
  action: GrowthAuditAction;
  /** Staff user for admin actions, null for the runner. */
  userId: string | null;
  ipHash?: string | null;
  targetType?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SECRET_KEY_RE = /secret|token|password|passwd|api_?key|authorization|cookie|totp|recovery/i;
const CONTENT_KEY_RE = /^(otp|code|body|body_?text|body_?html|html|text|text_?body|subject)$/i;

/** Replace email addresses and redact secret-looking fields. Exported for tests and for notification bodies. */
export function scrubAuditMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (typeof value === 'string') return value.replace(EMAIL_RE, '[email]').slice(0, 300);
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrubAuditMeta(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 60)) {
      if (v === undefined) continue;
      out[k] = SECRET_KEY_RE.test(k) || CONTENT_KEY_RE.test(k) ? '[redacted]' : scrubAuditMeta(v, depth + 1);
    }
    return out;
  }
  return String(value).slice(0, 100);
}

export async function growthAudit(entry: GrowthAuditEntry): Promise<void> {
  if (!/^growth\.[a-z0-9_.]+$/.test(entry.action)) throw new Error(`growthAudit: action must look like "growth.area.verb", got "${entry.action}"`);
  await audit({
    orgId: null, userId: entry.userId, action: entry.action, targetType: entry.targetType, targetId: entry.targetId,
    meta: (scrubAuditMeta(entry.meta ?? {}) as Record<string, unknown>), ipHash: entry.ipHash ?? null,
  });
}

/** Convenience for code that holds a GrowthActor (job handlers). */
export function auditAs(actor: GrowthActor, action: GrowthAuditAction, rest: Omit<GrowthAuditEntry, 'action' | 'userId'> = {}): Promise<void> {
  return growthAudit({ action, userId: actor.userId, ...rest, meta: { ...(rest.meta ?? {}), initiatedBy: actor.initiatedBy, ...(actor.jobId ? { jobId: actor.jobId } : {}) } });
}

export interface GrowthAuditRow { id: number; userId: string | null; action: string; targetType: string | null; targetId: string | null; meta: Record<string, unknown>; createdAt: Date }
/** Newest growth audit rows for the admin UI (staff only: call behind requireAdmin2FA). */
export async function recentGrowthAudit(opts: { limit?: number; beforeId?: number; actionPrefix?: string } = {}): Promise<GrowthAuditRow[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const prefix = /^growth\.[a-z0-9_.]*$/.test(opts.actionPrefix ?? '') ? opts.actionPrefix! : 'growth.';
  const rows = (await ownerDb().execute(sql`
    SELECT id, user_id, action, target_type, target_id, meta, created_at FROM audit_logs
    WHERE org_id IS NULL AND action LIKE ${prefix.replace(/[%_]/g, (c) => '\\' + c) + '%'}
      AND (${opts.beforeId ?? null}::bigint IS NULL OR id < ${opts.beforeId ?? null}::bigint)
    ORDER BY id DESC LIMIT ${limit}`)) as unknown as Array<{ id: number; user_id: string | null; action: string; target_type: string | null; target_id: string | null; meta: Record<string, unknown>; created_at: Date }>;
  return rows.map((r) => ({ id: Number(r.id), userId: r.user_id, action: r.action, targetType: r.target_type, targetId: r.target_id, meta: r.meta, createdAt: new Date(r.created_at) }));
}
