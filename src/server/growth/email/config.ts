/**
 * Communications configuration read from the environment (names in .env.example; values in .env locally and the
 * host's secret manager in production). Nothing here is ever logged or sent to a client.
 *
 *   GROWTH_PUBLIC_URL            public https base URL for links in emails (falls back to APP_URL)
 *   GROWTH_UNSUBSCRIBE_SECRET    HMAC key (>= 32 chars) that signs one-click unsubscribe tokens
 *   GROWTH_UNSUBSCRIBE_MAILTO    address for the mailto: List-Unsubscribe URI (falls back to the sender's reply-to)
 *   GROWTH_OUTBOX_DIR            where the sandbox transport writes .eml copies (default <STORAGE_DIR>/growth-outbox)
 */
import path from 'node:path';

export class CommsConfigError extends Error {
  constructor(public missing: string[], message: string) { super(message); this.name = 'CommsConfigError'; }
}

/** Base URL for links placed in emails, without a trailing slash. */
export function publicBaseUrl(): string {
  const raw = (process.env.GROWTH_PUBLIC_URL || process.env.APP_URL || 'http://localhost:3000').trim();
  return raw.replace(/\/+$/, '');
}
/** RFC 8058 requires an HTTPS one-click URI; real transports refuse to run without one. */
export function publicUrlIsHttps(): boolean {
  return /^https:\/\//i.test(publicBaseUrl());
}

export function unsubscribeSecret(): string {
  const s = process.env.GROWTH_UNSUBSCRIBE_SECRET ?? '';
  if (s.length < 32) throw new CommsConfigError(['GROWTH_UNSUBSCRIBE_SECRET'], 'GROWTH_UNSUBSCRIBE_SECRET is not set (at least 32 characters): no message can carry a working unsubscribe link, so none can be drafted or sent.');
  return s;
}
export function unsubscribeConfigured(): boolean {
  try { unsubscribeSecret(); return true; } catch { return false; }
}

export function outboxDir(): string {
  return path.resolve(process.env.GROWTH_OUTBOX_DIR || path.join(process.env.STORAGE_DIR || './storage', 'growth-outbox'));
}
