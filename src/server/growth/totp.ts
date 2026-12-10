/**
 * TOTP second factor (RFC 6238 over RFC 4226 HOTP, HMAC-SHA-1, 6 digits, 30-second steps: what every authenticator
 * app supports), base32 secrets (RFC 4648), and small crypto helpers for the admin second factor.
 * Implemented on node:crypto instead of a dependency; verified against the RFC 6238 Appendix B test vectors
 * (tests/growth/admin-auth.test.ts).
 *
 * Secrets are encrypted at rest with AES-256-GCM; recovery codes are stored as keyed HMACs. Both keys are derived
 * with HKDF from SESSION_SECRET (rotating SESSION_SECRET therefore requires staff to re-enrol their second factor).
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';

export const TOTP_STEP_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Accept the previous and next step too (clock drift of up to 30 s either way). */
export const TOTP_WINDOW = 1;

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('invalid base32');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/** RFC 4226 HOTP. `algorithm` other than sha1 exists only for the RFC 6238 test vectors. */
export function hotp(secret: Buffer, counter: number, digits = TOTP_DIGITS, algorithm: 'sha1' | 'sha256' | 'sha512' = 'sha1'): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac(algorithm, secret).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
export const totpStep = (atMs: number): number => Math.floor(atMs / 1000 / TOTP_STEP_SECONDS);
export function totp(secret: Buffer, atMs: number, digits = TOTP_DIGITS, algorithm: 'sha1' | 'sha256' | 'sha512' = 'sha1'): string {
  return hotp(secret, totpStep(atMs), digits, algorithm);
}

/**
 * Returns the matched step, or null. Rejects anything at or before `lastUsedStep` (no replay of a code, not even
 * within its own 30 seconds). Constant-time comparison per candidate.
 */
export function verifyTotp(secret: Buffer, code: string, atMs: number, lastUsedStep: number | null): number | null {
  const c = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const now = totpStep(atMs);
  let matched: number | null = null;
  for (let step = now - TOTP_WINDOW; step <= now + TOTP_WINDOW; step++) {
    const expected = Buffer.from(hotp(secret, step));
    if (timingSafeEqual(expected, Buffer.from(c)) && (lastUsedStep === null || step > lastUsedStep)) matched = step;
  }
  return matched;
}

export function newTotpSecret(): { secret: Buffer; base32: string } {
  const secret = randomBytes(20); // 160 bits, as RFC 4226 recommends
  return { secret, base32: base32Encode(secret) };
}

/** otpauth:// URI for authenticator apps (shown once during enrolment, as text and, if the UI wants, a QR code). */
export function otpauthUri(base32Secret: string, accountLabel: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${base32Secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
}

/* ------------------------------------------------------------------ keys derived from SESSION_SECRET */

function derivedKey(info: string): Buffer {
  const secret = process.env.SESSION_SECRET ?? '';
  if (secret.length < 16) throw new Error('SESSION_SECRET is not set (needed to protect admin second-factor secrets)');
  return Buffer.from(hkdfSync('sha256', secret, 'nullora-growth-admin', info, 32));
}

/** AES-256-GCM, output "v1.<iv>.<tag>.<ciphertext>" (base64url). */
export function encryptSecret(plain: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', derivedKey('totp-secret-v1'), iv);
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}
export function decryptSecret(box: string): Buffer {
  const [v, iv, tag, ct] = box.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('unsupported secret format');
  const decipher = createDecipheriv('aes-256-gcm', derivedKey('totp-secret-v1'), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]);
}

/** 10 random recovery codes like "k7q2m-x9wd4" (50 bits each). */
export function newRecoveryCodes(count = 10): string[] {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(10);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
    return `${chars.slice(0, 5)}-${chars.slice(5, 10)}`;
  });
}
export const normalizeRecoveryCode = (code: string): string => String(code ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function hashRecoveryCode(code: string): string {
  return createHmac('sha256', derivedKey('recovery-code-v1')).update(normalizeRecoveryCode(code)).digest('hex');
}
