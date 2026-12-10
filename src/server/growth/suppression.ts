/**
 * Hash-only, permanent suppression list (docs/growth/COMPLIANCE_MATRIX.md 6.6).
 *
 *   hash = HMAC-SHA-256(key, normalised value), hex. Key from GROWTH_SUPPRESSION_KEY (versioned by
 *   GROWTH_SUPPRESSION_KEY_VERSION, default 1). During a key rotation the previous key stays readable via
 *   GROWTH_SUPPRESSION_PREVIOUS_KEY (version - 1), so nothing suppressed before the rotation becomes sendable.
 *   Losing the key loses the list: back it up in the host's secret manager. Never log it.
 *
 * Normalisation: trim, lower case, IDN domain to punycode. Every address is stored twice (as given and with any
 * "+tag" removed; over-suppression is the safe direction). Objections also suppress the registrable domain
 * (eTLD+1), so a different address at the same business is suppressed too.
 *
 * isSuppressed() also treats scan opt-outs (scan_optouts, shared with the scanner) as outreach suppression.
 * Checked at draft time, at send time (canPerform), and before every growth lead scan.
 */
import { createHmac } from 'node:crypto';
import { domainToASCII } from 'node:url';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { getDomain } from 'tldts';
import { ownerDb, schema, type Db } from '@/db/client';
import { isOptedOut } from '@/server/scans/service';
import type { SuppressionReason, SuppressionSource } from './types';

export class SuppressionKeyMissingError extends Error {
  constructor() { super('GROWTH_SUPPRESSION_KEY is not set: the suppression list cannot be read or written, so nothing may be sent or scanned.'); this.name = 'SuppressionKeyMissingError'; }
}

interface SuppressionKey { version: number; key: string }

/** Current key first, then the previous one (read-only during rotation). Throws when no key is configured. */
export function suppressionKeys(): SuppressionKey[] {
  const key = process.env.GROWTH_SUPPRESSION_KEY ?? '';
  if (key.length < 32) throw new SuppressionKeyMissingError();
  const version = Math.max(1, Number.parseInt(process.env.GROWTH_SUPPRESSION_KEY_VERSION ?? '1', 10) || 1);
  const keys: SuppressionKey[] = [{ version, key }];
  const prev = process.env.GROWTH_SUPPRESSION_PREVIOUS_KEY ?? '';
  if (prev.length >= 32 && version > 1) keys.push({ version: version - 1, key: prev });
  return keys;
}
export function suppressionConfigured(): boolean {
  try { suppressionKeys(); return true; } catch { return false; }
}

const hmac = (key: string, value: string): string => createHmac('sha256', key).update(value, 'utf8').digest('hex');

/** Lower-cased address with an ASCII (punycode) domain, or null when it is not an address. */
export function normalizeEmail(raw: string): string | null {
  const v = String(raw ?? '').trim().toLowerCase().replace(/^mailto:/, '').split('?')[0];
  const at = v.lastIndexOf('@');
  if (at < 1 || at === v.length - 1 || v.length > 254) return null;
  const local = v.slice(0, at);
  const domain = domainToASCII(v.slice(at + 1).replace(/\.$/, ''));
  if (!domain || !domain.includes('.') || /\s/.test(local) || local.length > 64) return null;
  return `${local}@${domain}`;
}
export function stripPlusTag(email: string): string {
  const at = email.lastIndexOf('@');
  const local = email.slice(0, at);
  const plus = local.indexOf('+');
  return plus > 0 ? `${local.slice(0, plus)}${email.slice(at)}` : email;
}
/** eTLD+1 of a hostname or email domain (www.shop.example.co.uk -> example.co.uk). */
export function registrableDomain(hostOrDomain: string): string | null {
  const host = domainToASCII(String(hostOrDomain ?? '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, ''));
  if (!host) return null;
  return getDomain(host, { allowPrivateDomains: false }) ?? (host.includes('.') ? host : null);
}
export function emailDomain(email: string): string {
  return email.slice(email.lastIndexOf('@') + 1);
}

/** Hashes for an address: as given and +tag-stripped (deduplicated), for one key. */
export function emailHashes(email: string, key: SuppressionKey = suppressionKeys()[0]): string[] {
  const n = normalizeEmail(email);
  if (!n) return [];
  return [...new Set([hmac(key.key, n), hmac(key.key, stripPlusTag(n))])];
}
export function domainHash(domain: string, key: SuppressionKey = suppressionKeys()[0]): string | null {
  const d = registrableDomain(domain);
  return d ? hmac(key.key, d) : null;
}
/** Hash of one address for the send log (current key, as given). */
export function recipientHash(email: string): { hash: string; keyVersion: number } {
  const key = suppressionKeys()[0];
  const n = normalizeEmail(email);
  if (!n) throw new Error('recipientHash: not an email address');
  return { hash: hmac(key.key, n), keyVersion: key.version };
}

export interface SuppressionCheck {
  suppressed: boolean;
  matched: Array<'email' | 'domain' | 'scan_optout'>;
}

/**
 * Is this address, its domain, or the business hostname suppressed (or opted out of scanning)?
 * Throws SuppressionKeyMissingError when the key is not configured (callers must fail closed).
 */
export async function isSuppressed(input: { email?: string | null; domain?: string | null; hostname?: string | null }, db: Db = ownerDb()): Promise<SuppressionCheck> {
  const keys = suppressionKeys();
  const emailHs: string[] = [];
  const domainHs: string[] = [];
  const domains = new Set<string>();
  if (input.email) { const n = normalizeEmail(input.email); if (n) domains.add(emailDomain(n)); }
  if (input.domain) domains.add(input.domain);
  if (input.hostname) domains.add(input.hostname);
  for (const k of keys) {
    if (input.email) emailHs.push(...emailHashes(input.email, k));
    for (const d of domains) { const h = domainHash(d, k); if (h) domainHs.push(h); }
  }
  const matched = new Set<SuppressionCheck['matched'][number]>();
  if (emailHs.length || domainHs.length) {
    const conds = [];
    if (emailHs.length) conds.push(and(eq(schema.growthSuppressions.kind, 'email'), inArray(schema.growthSuppressions.hash, emailHs)));
    if (domainHs.length) conds.push(and(eq(schema.growthSuppressions.kind, 'domain'), inArray(schema.growthSuppressions.hash, domainHs)));
    const rows = await db.select({ kind: schema.growthSuppressions.kind }).from(schema.growthSuppressions).where(or(...conds)).limit(2);
    for (const r of rows) matched.add(r.kind);
  }
  for (const h of [input.hostname, ...domains]) {
    if (h && !matched.has('scan_optout') && (await isOptedOut(h))) matched.add('scan_optout');
  }
  return { suppressed: matched.size > 0, matched: [...matched] };
}

/**
 * Add a permanent suppression. Objection-type reasons suppress the address AND its registrable domain; a hard
 * bounce suppresses only the address. Idempotent. Allowed under the kill switch (it is the safe direction).
 * The caller writes its own audit entry (growth.suppression.add) with ids, never the address.
 */
export async function addSuppression(input: {
  email?: string | null; domain?: string | null; reason: SuppressionReason; source: SuppressionSource;
  scope?: 'address' | 'address_and_domain';
}, db: Db = ownerDb()): Promise<{ added: number }> {
  const key = suppressionKeys()[0];
  const scope = input.scope ?? (input.reason === 'hard_bounce' ? 'address' : 'address_and_domain');
  const rows: Array<{ kind: 'email' | 'domain'; hash: string }> = [];
  const n = input.email ? normalizeEmail(input.email) : null;
  if (input.email && !n) throw new Error('addSuppression: not an email address');
  if (n) for (const h of emailHashes(n, key)) rows.push({ kind: 'email', hash: h });
  const domains = new Set<string>();
  if (input.domain) domains.add(input.domain);
  if (n && scope === 'address_and_domain') domains.add(emailDomain(n));
  for (const d of domains) { const h = domainHash(d, key); if (h) rows.push({ kind: 'domain', hash: h }); }
  if (!rows.length) throw new Error('addSuppression: nothing to suppress');
  const inserted = await db.insert(schema.growthSuppressions)
    .values(rows.map((r) => ({ ...r, keyVersion: key.version, reason: input.reason, source: input.source })))
    .onConflictDoNothing().returning({ id: schema.growthSuppressions.id });
  return { added: inserted.length };
}

/** Counts for the admin UI (no hashes leave the server). */
export async function suppressionStats(db: Db = ownerDb()): Promise<Array<{ kind: string; reason: string; count: number }>> {
  const rows = (await db.execute(sql`SELECT kind::text, reason::text, count(*)::int AS count FROM growth_suppressions GROUP BY 1, 2 ORDER BY 1, 2`)) as unknown as Array<{ kind: string; reason: string; count: number }>;
  return rows;
}
