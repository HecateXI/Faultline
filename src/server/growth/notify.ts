/**
 * In-app notifications for the founder (admin UI). Kinds used by the core: kill_switch, mode, budget, job_dead,
 * security, complaint, review_queue. Email delivery of notifications needs a product-email transport, which does
 * not exist yet: settings.notifications.email shows "needs configuration" until it does.
 * Bodies are plain text and are scrubbed of email addresses.
 */
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import { scrubAuditMeta } from './audit';

export type NotificationSeverity = 'info' | 'warning' | 'critical';
export interface NotifyInput {
  kind: string;
  severity?: NotificationSeverity;
  title: string;
  body: string;
  meta?: Record<string, unknown>;
  /** Same key twice = one notification (e.g. 'ai_budget:2026-12:80'). */
  dedupeKey?: string;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/** Never throws: a failed notification must not break the action that triggered it. */
export async function notify(n: NotifyInput, db: Db = ownerDb()): Promise<{ created: boolean }> {
  try {
    const rows = await db.insert(schema.growthNotifications).values({
      kind: n.kind.slice(0, 60), severity: n.severity ?? 'info', title: n.title.replace(EMAIL_RE, '[email]').slice(0, 200),
      body: n.body.replace(EMAIL_RE, '[email]').slice(0, 2000), meta: scrubAuditMeta(n.meta ?? {}) as Record<string, unknown>,
      dedupeKey: n.dedupeKey ?? null,
    }).onConflictDoNothing({ target: schema.growthNotifications.dedupeKey }).returning({ id: schema.growthNotifications.id });
    return { created: rows.length > 0 };
  } catch (e) {
    console.error('[growth] notification failed', n.kind, e instanceof Error ? e.message : e);
    return { created: false };
  }
}

export async function unreadNotifications(limit = 50, db: Db = ownerDb()) {
  return db.select().from(schema.growthNotifications).where(isNull(schema.growthNotifications.readAt))
    .orderBy(desc(schema.growthNotifications.createdAt)).limit(Math.min(Math.max(limit, 1), 200));
}

export async function markNotificationRead(id: string, userId: string, db: Db = ownerDb()): Promise<boolean> {
  const rows = await db.update(schema.growthNotifications).set({ readAt: sql`now()`, readBy: userId })
    .where(and(eq(schema.growthNotifications.id, id), isNull(schema.growthNotifications.readAt))).returning({ id: schema.growthNotifications.id });
  return rows.length > 0;
}
