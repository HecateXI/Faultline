/**
 * One-click unsubscribe (RFC 8058) and visible unsubscribe link.
 *
 * Token = <id>.<sig>: id is 16 random bytes (base64url), sig = HMAC-SHA-256(GROWTH_UNSUBSCRIBE_SECRET, "unsub:v1:"+id)
 * truncated to 16 bytes (base64url). A forged or altered token fails the constant-time signature check before any
 * database lookup. Only SHA-256(token) is stored, with the SUPPRESSION HASHES of the recipient and its domain (never
 * the address), so the link keeps working forever, even after the prospect's records are erased.
 *
 * applyUnsubscribe() is idempotent, needs no session (the token is the authorisation; unsubscribing is the safe
 * direction, so CSRF cannot hurt anyone), runs even under the kill switch, and writes the suppression FIRST, then
 * cancels everything queued for the business, then records the event, audit entry and notification.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { ownerDb, schema, type Db } from '@/db/client';
import { sha256 } from '@/server/crypto';
import { growthAudit } from '../audit';
import { notify } from '../notify';
import { canPerform } from '../settings';
import { addSuppression, domainHash, emailDomain, normalizeEmail, recipientHash, suppressionKeys } from '../suppression';
import { SYSTEM_ACTOR, type Language } from '../types';
import { stopOutreachForBusiness } from '../outreach/stop';
import { publicBaseUrl, unsubscribeSecret } from './config';

const TOKEN_RE = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/;

function sign(id: string, secret = unsubscribeSecret()): string {
  return createHmac('sha256', secret).update(`unsub:v1:${id}`, 'utf8').digest().subarray(0, 16).toString('base64url');
}

/** Constant-time check of the token's signature. Returns false for anything malformed or forged. */
export function verifyUnsubscribeToken(token: string): boolean {
  const m = TOKEN_RE.exec(String(token ?? ''));
  if (!m) return false;
  let expected: Buffer;
  try { expected = Buffer.from(sign(m[1]), 'base64url'); } catch { return false; }
  const given = Buffer.from(m[2], 'base64url');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const unsubscribePageUrl = (token: string): string => `${publicBaseUrl()}/unsubscribe/${token}`;
export const unsubscribeOneClickUrl = (token: string): string => `${publicBaseUrl()}/api/growth/unsubscribe/${token}`;
export function unsubscribeMailto(token: string, mailbox: string | null | undefined): string | null {
  const box = (process.env.GROWTH_UNSUBSCRIBE_MAILTO || mailbox || '').trim();
  if (!normalizeEmail(box)) return null;
  return `mailto:${box}?subject=${encodeURIComponent(`unsubscribe ${token}`)}`;
}
/** Token from a mailto unsubscribe request ("unsubscribe <token>" in the subject). */
export function tokenFromSubject(subject: string): string | null {
  const m = /\bunsubscribe\s+([A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22})\b/i.exec(subject ?? '');
  return m && verifyUnsubscribeToken(m[1]) ? m[1] : null;
}

/** Create (and store the hash of) a token for one message. Requires the unsubscribe secret and suppression key. */
export async function createUnsubscribeToken(input: { messageId: string; businessId: string; email: string; language: Language }, db: Db = ownerDb()): Promise<{ token: string; tokenHash: string }> {
  const email = normalizeEmail(input.email);
  if (!email) throw new Error('createUnsubscribeToken: not an email address');
  const id = randomBytes(16).toString('base64url');
  const token = `${id}.${sign(id)}`;
  const tokenHash = sha256(token);
  const r = recipientHash(email);
  const dh = domainHash(emailDomain(email));
  if (!dh) throw new Error('createUnsubscribeToken: the recipient domain could not be determined');
  await db.insert(schema.growthUnsubscribeTokens).values({
    tokenHash, messageId: input.messageId, businessId: input.businessId, recipientHash: r.hash, domainHash: dh, keyVersion: r.keyVersion, language: input.language,
  });
  return { token, tokenHash };
}

export type UnsubscribeVia = 'one_click' | 'page' | 'mailto';
export type UnsubscribeResult =
  | { ok: true; language: Language; alreadyUnsubscribed: boolean; businessId: string | null }
  | { ok: false; reason: 'invalid' | 'unknown' };

export async function tokenLanguage(token: string, db: Db = ownerDb()): Promise<Language | null> {
  if (!verifyUnsubscribeToken(token)) return null;
  const [row] = await db.select({ language: schema.growthUnsubscribeTokens.language }).from(schema.growthUnsubscribeTokens).where(eq(schema.growthUnsubscribeTokens.tokenHash, sha256(token))).limit(1);
  return row?.language ?? null;
}

export async function applyUnsubscribe(token: string, opts: { via: UnsubscribeVia; db?: Db } = { via: 'one_click' }): Promise<UnsubscribeResult> {
  const db = opts.db ?? ownerDb();
  if (!verifyUnsubscribeToken(token)) return { ok: false, reason: 'invalid' };
  const tokenHash = sha256(token);
  const [row] = await db.select().from(schema.growthUnsubscribeTokens).where(eq(schema.growthUnsubscribeTokens.tokenHash, tokenHash)).limit(1);
  if (!row) return { ok: false, reason: 'unknown' };
  await canPerform('apply_suppression', { actor: SYSTEM_ACTOR }); // always allowed (documented gate order)

  // 1. Suppression first: the stored hashes (address and whole domain), so it works even after erasure.
  const source = opts.via === 'mailto' ? 'inbox' : 'unsubscribe_link';
  const inserted = await db.insert(schema.growthSuppressions).values([
    { kind: 'email', hash: row.recipientHash, keyVersion: row.keyVersion, reason: 'unsubscribe_link', source },
    { kind: 'domain', hash: row.domainHash, keyVersion: row.keyVersion, reason: 'unsubscribe_link', source },
  ]).onConflictDoNothing().returning({ id: schema.growthSuppressions.id });
  // While the message still exists, also suppress the address under the current key (+tag variant, key rotation).
  let msg: { id: string; businessId: string; contactId: string | null; toEmail: string | null } | undefined;
  if (row.messageId) {
    [msg] = await db.select({ id: schema.growthMessages.id, businessId: schema.growthMessages.businessId, contactId: schema.growthMessages.contactId, toEmail: schema.growthMessages.toEmail })
      .from(schema.growthMessages).where(eq(schema.growthMessages.id, row.messageId)).limit(1);
    if (msg?.toEmail && suppressionKeys()[0].version !== row.keyVersion) await addSuppression({ email: msg.toEmail, reason: 'unsubscribe_link', source, scope: 'address_and_domain' }, db);
  }
  const already = inserted.length === 0;
  await db.update(schema.growthUnsubscribeTokens).set({ useCount: sql`${schema.growthUnsubscribeTokens.useCount} + 1`, firstUsedAt: sql`coalesce(${schema.growthUnsubscribeTokens.firstUsedAt}, now())`, lastUsedAt: sql`now()` })
    .where(eq(schema.growthUnsubscribeTokens.tokenHash, tokenHash));

  // 2. Stop everything queued for the business; 3. record the event (once per token).
  let stop = null;
  if (msg) {
    stop = await stopOutreachForBusiness({ businessId: msg.businessId, contactId: msg.contactId, reason: 'unsubscribed', markDoNotContact: true }, db);
    await db.insert(schema.growthMessageEvents).values({ messageId: msg.id, businessId: msg.businessId, type: 'unsubscribed', source: opts.via === 'mailto' ? 'inbox' : 'unsubscribe_link', externalId: `unsub:${tokenHash}`, detail: { via: opts.via } })
      .onConflictDoNothing();
  }
  await growthAudit({ action: 'growth.unsubscribe.apply', userId: null, targetType: 'growth_message', targetId: row.messageId ?? undefined, meta: { via: opts.via, already, suppressionsAdded: inserted.length, ...(stop ?? {}) } });
  if (!already) {
    await notify({ kind: 'unsubscribe', severity: 'info', title: 'A recipient unsubscribed', body: `Someone used the unsubscribe ${opts.via === 'mailto' ? 'email' : 'link'}. Their address and domain are now permanently suppressed${stop ? `; ${stop.cancelledMessages} queued message(s) were cancelled` : ''}.`, meta: { messageId: row.messageId } }, db);
  }
  return { ok: true, language: row.language, alreadyUnsubscribed: already, businessId: msg?.businessId ?? row.businessId ?? null };
}

/** For the admin UI and tests: has this message's recipient used its link? */
export async function tokenUsed(messageId: string, db: Db = ownerDb()): Promise<boolean> {
  const rows = await db.select({ n: schema.growthUnsubscribeTokens.useCount }).from(schema.growthUnsubscribeTokens)
    .where(and(eq(schema.growthUnsubscribeTokens.messageId, messageId), sql`${schema.growthUnsubscribeTokens.useCount} > 0`)).limit(1);
  return rows.length > 0;
}
