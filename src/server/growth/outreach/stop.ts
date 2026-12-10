/**
 * Stopping outreach to a business: used by unsubscribe, objections, complaints, bounces and replies.
 * Suppression itself is written FIRST by the caller (addSuppression); this cancels everything still queued.
 * Only rows that have not started sending are touched ('sending' is never interrupted mid-transmission; the send
 * gate re-checks suppression immediately before the transport is called).
 */
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import { revokeReportLinks } from './facts';

const CANCELLABLE = ['draft', 'needs_review', 'approved', 'scheduled', 'failed'] as const;

export interface StopResult { cancelledMessages: number; cancelledJobs: number; revokedLinks: number; businessMarked: boolean }

async function cancelQueuedJobs(messageIds: string[], businessId: string | null, reason: string, db: Db): Promise<number> {
  const rows = (await db.execute(sql`
    UPDATE growth_jobs SET status = 'cancelled', finished_at = now(), last_error = ${`cancelled: ${reason}`.slice(0, 300)}
    WHERE status = 'queued' AND (
      (type = 'send_message' AND payload->>'messageId' = ANY(${sql.param(messageIds.length ? messageIds : ['00000000-0000-0000-0000-000000000000'])}::text[]))
      OR (${businessId}::uuid IS NOT NULL AND type IN ('draft_message') AND payload->>'businessId' = ${businessId}::text))
    RETURNING id`)) as unknown as unknown[];
  return rows.length;
}

/**
 * Objection-level stop: cancel every unsent message and queued send/draft job of the business, revoke its report
 * links, mark the contact suppressed and the business do-not-contact.
 */
export async function stopOutreachForBusiness(input: { businessId: string; contactId?: string | null; reason: string; markDoNotContact?: boolean; revokeReports?: boolean }, db: Db = ownerDb()): Promise<StopResult> {
  const reason = input.reason.slice(0, 200);
  const msgs = await db.update(schema.growthMessages).set({ status: 'cancelled', cancelledReason: reason, updatedAt: sql`now()` })
    .where(and(eq(schema.growthMessages.businessId, input.businessId), inArray(schema.growthMessages.status, [...CANCELLABLE])))
    .returning({ id: schema.growthMessages.id });
  const cancelledJobs = await cancelQueuedJobs(msgs.map((m) => m.id), input.businessId, reason, db);
  const revokedLinks = input.revokeReports === false ? 0 : await revokeReportLinks(input.businessId, reason, db);
  if (input.contactId) {
    await db.update(schema.growthContacts).set({ status: 'suppressed', updatedAt: sql`now()` })
      .where(and(eq(schema.growthContacts.id, input.contactId), sql`${schema.growthContacts.status} <> 'suppressed'`));
  }
  let businessMarked = false;
  if (input.markDoNotContact !== false) {
    const rows = await db.update(schema.growthBusinesses).set({ status: 'do_not_contact', statusReason: reason, updatedAt: sql`now()` })
      .where(and(eq(schema.growthBusinesses.id, input.businessId), notInArray(schema.growthBusinesses.status, ['do_not_contact', 'archived', 'won'])))
      .returning({ id: schema.growthBusinesses.id });
    businessMarked = rows.length > 0;
  }
  return { cancelledMessages: msgs.length, cancelledJobs, revokedLinks, businessMarked };
}

/** A reply (any kind) or a bounce: cancel pending FOLLOW-UPS only (the conversation continues by hand). */
export async function cancelPendingFollowups(input: { businessId: string; contactId?: string | null; reason: string }, db: Db = ownerDb()): Promise<{ cancelledMessages: number; cancelledJobs: number }> {
  const conds = [eq(schema.growthMessages.businessId, input.businessId), eq(schema.growthMessages.kind, 'followup'), inArray(schema.growthMessages.status, [...CANCELLABLE])];
  if (input.contactId) conds.push(eq(schema.growthMessages.contactId, input.contactId));
  const msgs = await db.update(schema.growthMessages).set({ status: 'cancelled', cancelledReason: input.reason.slice(0, 200), updatedAt: sql`now()` })
    .where(and(...conds)).returning({ id: schema.growthMessages.id });
  const cancelledJobs = await cancelQueuedJobs(msgs.map((m) => m.id), null, input.reason, db);
  return { cancelledMessages: msgs.length, cancelledJobs };
}
