import { ownerDb, schema } from '@/db/client';

export async function audit(entry: { orgId?: string | null; userId?: string | null; action: string; targetType?: string; targetId?: string; meta?: Record<string, unknown>; ipHash?: string | null }): Promise<void> {
  try {
    await ownerDb().insert(schema.auditLogs).values({
      orgId: entry.orgId ?? null, userId: entry.userId ?? null, action: entry.action,
      targetType: entry.targetType, targetId: entry.targetId, meta: entry.meta ?? {}, ipHash: entry.ipHash ?? null,
    });
  } catch (e) {
    console.error('[audit] failed to write audit log', entry.action, e);
  }
}
