/**
 * Typed mirror of the App area's own migrations (0040-0049). Kept here rather than in src/db/schema.ts while
 * other teams edit that file concurrently; the lead may move these definitions into schema.ts unchanged.
 */
import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { memberRole } from '@/db/schema';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/* migrations/0040_invitations.sql */
export const invitations = pgTable('invitations', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: uuid('org_id').notNull(),
  role: memberRole('role').notNull().default('member'),
  tokenHash: text('token_hash').notNull().unique(),
  note: text('note'),
  createdBy: uuid('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
  expiresAt: ts('expires_at').notNull(),
  acceptedAt: ts('accepted_at'),
  acceptedBy: uuid('accepted_by'),
  revokedAt: ts('revoked_at'),
});
export type Invitation = typeof invitations.$inferSelect;
