import { beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { schema } from '@/db/client';
import {
  assertElevated, assertRecentStepUp, beginTotpEnrollment, confirmTotpEnrollment, getElevation, getTotpState, MAX_FAILED_ATTEMPTS,
  regenerateRecoveryCodes, resetTotp, verifySecondFactor,
} from '@/server/growth/admin-session';
import { safeAdminNext } from '@/server/growth/admin-auth';
import {
  base32Decode, base32Encode, decryptSecret, encryptSecret, hashRecoveryCode, hotp, otpauthUri, totp, totpStep, verifyTotp,
} from '@/server/growth/totp';
import { db, makeSession, makeUser, resetGrowth } from './helpers';

beforeEach(async () => { await resetGrowth(); });

describe('TOTP primitives', () => {
  it('match the RFC 6238 Appendix B test vectors (SHA-1, SHA-256, SHA-512, 8 digits)', () => {
    const k1 = Buffer.from('12345678901234567890');
    const k256 = Buffer.from('12345678901234567890123456789012');
    const k512 = Buffer.from('1234567890123456789012345678901234567890123456789012345678901234');
    const vectors: Array<[number, string, string, string]> = [
      [59, '94287082', '46119246', '90693936'],
      [1111111109, '07081804', '68084774', '25091201'],
      [1111111111, '14050471', '67062674', '99943326'],
      [1234567890, '89005924', '91819424', '93441116'],
      [2000000000, '69279037', '90698825', '38618901'],
      [20000000000, '65353130', '77737706', '47863826'],
    ];
    for (const [t, s1, s256, s512] of vectors) {
      expect(totp(k1, t * 1000, 8, 'sha1')).toBe(s1);
      expect(totp(k256, t * 1000, 8, 'sha256')).toBe(s256);
      expect(totp(k512, t * 1000, 8, 'sha512')).toBe(s512);
    }
    expect(hotp(k1, 0)).toBe('755224'); // RFC 4226 Appendix D
    expect(hotp(k1, 9)).toBe('520489');
  });

  it('base32 round-trips and matches the RFC 4648 alphabet', () => {
    expect(base32Encode(Buffer.from('12345678901234567890'))).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode('gezd gnbv-gy3t qojq gezd gnbv gy3t qojq').toString()).toBe('12345678901234567890');
    expect(() => base32Decode('01!')).toThrow();
  });

  it('accepts +-1 step, rejects replays and malformed codes', () => {
    const k = Buffer.from('12345678901234567890');
    const t = 1_700_000_000_000;
    const step = totpStep(t);
    expect(verifyTotp(k, hotp(k, step), t, null)).toBe(step);
    expect(verifyTotp(k, hotp(k, step - 1), t, null)).toBe(step - 1);
    expect(verifyTotp(k, hotp(k, step + 1), t, null)).toBe(step + 1);
    expect(verifyTotp(k, hotp(k, step - 2), t, null)).toBeNull();
    expect(verifyTotp(k, hotp(k, step), t, step)).toBeNull(); // replay of the same step
    expect(verifyTotp(k, '12345', t, null)).toBeNull();
    expect(verifyTotp(k, 'abcdef', t, null)).toBeNull();
  });

  it('encrypts secrets at rest (AES-256-GCM, tamper-evident) and builds an otpauth URI', () => {
    const box = encryptSecret(Buffer.from('secret-bytes'));
    expect(box).toMatch(/^v1\./);
    expect(decryptSecret(box).toString()).toBe('secret-bytes');
    const parts = box.split('.');
    parts[3] = Buffer.from('tampered!!').toString('base64url');
    expect(() => decryptSecret(parts.join('.'))).toThrow();
    expect(otpauthUri('ABC', 'jan@example.test', 'Nullora Growth')).toBe('otpauth://totp/Nullora%20Growth%3Ajan%40example.test?secret=ABC&issuer=Nullora%20Growth&algorithm=SHA1&digits=6&period=30');
    expect(hashRecoveryCode('ABCDE-fghjk')).toBe(hashRecoveryCode('abcdefghjk'));
  });

  it('only allows /admin paths as a redirect target', () => {
    expect(safeAdminNext('/admin/growth/queue')).toBe('/admin/growth/queue');
    expect(safeAdminNext('https://evil.example/admin')).toBe('/admin');
    expect(safeAdminNext('//evil.example/admin')).toBe('/admin');
    expect(safeAdminNext('/app')).toBe('/admin');
    expect(safeAdminNext(null)).toBe('/admin');
  });
});

describe('enrolment, elevation and step-up', () => {
  const clearRateLimits = () => db().execute(sql`DELETE FROM rate_limits`);
  async function enrolled() {
    const userId = await makeUser({ isStaff: true });
    const sessionId = await makeSession(userId);
    const { secretBase32 } = await beginTotpEnrollment({ userId });
    const secret = base32Decode(secretBase32);
    const t0 = Date.now() - 60_000; // enrol one step in the past so the next codes are fresh
    const { recoveryCodes } = await confirmTotpEnrollment({ userId, sessionId, code: totp(secret, t0), nowMs: t0 });
    return { userId, sessionId, secret, recoveryCodes };
  }

  it('refuses non-staff', async () => {
    const userId = await makeUser({ isStaff: false });
    await expect(beginTotpEnrollment({ userId })).rejects.toMatchObject({ code: 'not_staff' });
  });

  it('enrols with a confirming code, stores the secret encrypted and returns 10 single-use recovery codes', async () => {
    const userId = await makeUser({ isStaff: true });
    const sessionId = await makeSession(userId);
    const { secretBase32, otpauthUri: uri } = await beginTotpEnrollment({ userId });
    expect(uri).toContain(`secret=${secretBase32}`);
    const [row] = await db().select().from(schema.growthAdminTotp).where(eq(schema.growthAdminTotp.userId, userId));
    expect(row.secretEnc).not.toContain(secretBase32);
    expect(await getTotpState(userId)).toMatchObject({ enrolled: false, pending: true });
    await expect(confirmTotpEnrollment({ userId, sessionId, code: '000000' })).rejects.toMatchObject({ code: 'invalid_code' });
    const { recoveryCodes } = await confirmTotpEnrollment({ userId, sessionId, code: totp(base32Decode(secretBase32), Date.now()) });
    expect(recoveryCodes).toHaveLength(10);
    expect(new Set(recoveryCodes).size).toBe(10);
    const stored = await db().select().from(schema.growthAdminRecoveryCodes);
    expect(stored.every((r) => /^[0-9a-f]{64}$/.test(r.codeHash) && !recoveryCodes.includes(r.codeHash))).toBe(true);
    expect(await getTotpState(userId)).toMatchObject({ enrolled: true, recoveryCodesLeft: 10 });
    expect((await getElevation(sessionId, userId)).elevated).toBe(true);
    await expect(beginTotpEnrollment({ userId })).rejects.toMatchObject({ code: 'already_enrolled' });
    const actions = (await db().select({ a: schema.auditLogs.action }).from(schema.auditLogs)).map((r) => r.a);
    expect(actions).toEqual(expect.arrayContaining(['growth.2fa.enroll_begin', 'growth.2fa.failed', 'growth.2fa.enrolled']));
  });

  it('elevates a fresh login session for 12 hours; a replayed code is refused', async () => {
    const { userId, secret } = await enrolled();
    const session2 = await makeSession(userId);
    expect((await getElevation(session2, userId)).elevated).toBe(false);
    const now = Date.now();
    const code = totp(secret, now);
    const r = await verifySecondFactor({ userId, sessionId: session2, code, purpose: 'elevate', nowMs: now });
    expect(r.method).toBe('totp');
    expect(r.expiresAt.getTime() - Date.now()).toBeGreaterThan(11.9 * 3600_000);
    await clearRateLimits();
    await expect(verifySecondFactor({ userId, sessionId: session2, code, purpose: 'step_up', nowMs: now })).rejects.toMatchObject({ code: 'invalid_code' });
    await assertElevated({ userId, sessionId: session2, ipHash: null });
  });

  it('step-up is required within 5 minutes for dangerous actions', async () => {
    const { userId, sessionId, secret } = await enrolled();
    const actor = { userId, sessionId, ipHash: null };
    await assertRecentStepUp(actor, 'release_kill_switch'); // enrolment counts as a fresh verification
    await db().update(schema.growthAdminSessions).set({ stepUpAt: new Date(Date.now() - 6 * 60_000) });
    await expect(assertRecentStepUp(actor, 'release_kill_switch')).rejects.toMatchObject({ code: 'step_up_required' });
    await verifySecondFactor({ userId, sessionId, code: totp(secret, Date.now() + 30_000), purpose: 'step_up', nowMs: Date.now() + 30_000 });
    await assertRecentStepUp(actor, 'release_kill_switch');
    // A session that is not elevated cannot step up.
    const other = await makeSession(userId);
    await clearRateLimits();
    await expect(verifySecondFactor({ userId, sessionId: other, code: totp(secret, Date.now() + 60_000), purpose: 'step_up', nowMs: Date.now() + 60_000 })).rejects.toMatchObject({ code: 'not_elevated' });
  });

  it('recovery codes work once each', async () => {
    const { userId, recoveryCodes } = await enrolled();
    const s = await makeSession(userId);
    expect((await verifySecondFactor({ userId, sessionId: s, code: recoveryCodes[0].toUpperCase(), purpose: 'elevate' })).method).toBe('recovery_code');
    await expect(verifySecondFactor({ userId, sessionId: s, code: recoveryCodes[0], purpose: 'elevate' })).rejects.toMatchObject({ code: 'invalid_code' });
    expect((await getTotpState(userId)).recoveryCodesLeft).toBe(9);
    expect((await db().select().from(schema.growthNotifications)).map((n) => n.title)).toContain('Recovery code used');
  });

  it('rate-limits attempts and locks the factor after repeated failures', async () => {
    const { userId, secret } = await enrolled();
    await clearRateLimits(); // the enrolment code itself counted as an attempt
    const s = await makeSession(userId);
    const bad = () => verifySecondFactor({ userId, sessionId: s, code: '000000', purpose: 'elevate' });
    for (let i = 0; i < 6; i++) await expect(bad()).rejects.toMatchObject({ code: 'invalid_code' });
    await expect(bad()).rejects.toMatchObject({ code: 'rate_limited' });
    for (let i = 6; i < MAX_FAILED_ATTEMPTS; i++) { await clearRateLimits(); await expect(bad()).rejects.toMatchObject({ code: 'invalid_code' }); }
    await clearRateLimits();
    const good = totp(secret, Date.now() + 30_000);
    await expect(verifySecondFactor({ userId, sessionId: s, code: good, purpose: 'elevate', nowMs: Date.now() + 30_000 })).rejects.toMatchObject({ code: 'locked' });
    expect((await db().select({ a: schema.auditLogs.action }).from(schema.auditLogs)).map((r) => r.a)).toContain('growth.2fa.locked');
  });

  it('signing out ends the elevation; reset and regeneration need a step-up', async () => {
    const { userId, sessionId } = await enrolled();
    const actor = { userId, sessionId, ipHash: null };
    const codes = await regenerateRecoveryCodes(actor);
    expect(codes).toHaveLength(10);
    const target = await enrolled();
    await resetTotp(actor, target.userId);
    expect(await getTotpState(target.userId)).toMatchObject({ enrolled: false, pending: false, recoveryCodesLeft: 0 });
    expect((await getElevation(target.sessionId, target.userId)).elevated).toBe(false);
    await db().update(schema.growthAdminSessions).set({ stepUpAt: new Date(Date.now() - 10 * 60_000) });
    await expect(resetTotp(actor, userId)).rejects.toMatchObject({ code: 'step_up_required' });
    await db().delete(schema.sessions).where(eq(schema.sessions.id, sessionId)); // sign-out
    expect((await getElevation(sessionId, userId)).elevated).toBe(false);
  });
});
