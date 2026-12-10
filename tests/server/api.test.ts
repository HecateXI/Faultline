/**
 * Route handlers under src/app/api, called directly with real Request objects against the test database.
 * Only next/headers is replaced (there is no Next request context in Vitest): cookies() returns a jar the
 * test controls, so sessions are real rows looked up by the real getSession().
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@/db/client';
import { randomToken, sha256 } from '@/server/crypto';
import { createArtifactSink } from '@/server/scans/artifact-sink';
import { addMember, db, makeOrg, makeScan, makeUser, resetDb } from './helpers';
import { TINY_PNG } from './fake-engine';

const jar = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === 'fl_session' && jar.value ? { name, value: jar.value } : undefined), set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

const { POST: scanPost } = await import('@/app/api/scan/route');
const { GET: shareStatus } = await import('@/app/api/r/[token]/status/route');
const { GET: appStatus } = await import('@/app/api/app/scans/[id]/status/route');
const { GET: artifactGet } = await import('@/app/api/artifacts/[id]/route');
const { POST: optoutPost } = await import('@/app/api/optout/route');
const { POST: contactPost } = await import('@/app/api/contact/route');
const { GET: health } = await import('@/app/api/health/route');
const { GET: exportGet } = await import('@/app/api/app/export/route');

const ORIGIN = 'http://localhost:3000';
let ipSeq = 0;
function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(ORIGIN + path, {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', origin: ORIGIN, host: 'localhost:3000', 'x-forwarded-for': `203.0.113.${++ipSeq}`, ...headers },
  });
}
const get = (path: string) => new Request(ORIGIN + path, { headers: { host: 'localhost:3000' } });
const params = <T>(p: T) => ({ params: Promise.resolve(p) });
async function signIn(userId: string, activeOrgId: string | null): Promise<void> {
  const token = randomToken(32);
  await db().insert(schema.sessions).values({ tokenHash: sha256(token), userId, activeOrgId, expiresAt: new Date(Date.now() + 864e5) });
  jar.value = token;
}

beforeEach(async () => { await resetDb(); jar.value = undefined; });

describe('POST /api/scan', () => {
  it('starts a free scan and returns its token; the same site again reuses it', async () => {
    const res = await scanPost(post('/api/scan', { url: 'api-test-example.com' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toMatchObject({ token: expect.stringMatching(/^[A-Za-z0-9_-]{32}$/), reused: false });
    const [s] = await db().select().from(schema.scans);
    expect(s.requesterIpHash).toMatch(/^[0-9a-f]{32}$/);
    expect(s.requesterIpHash).not.toContain('203.0.113');
    const again = await (await scanPost(post('/api/scan', { url: 'https://api-test-example.com/' }))).json();
    expect(again).toEqual({ token: body.token, reused: true });
  });

  it('answers with JSON errors: 400 invalid/forbidden, 403 cross-origin and opted out, 429 with Retry-After', async () => {
    let res = await scanPost(post('/api/scan', { url: 'http://10.0.0.1/' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'forbidden_target', message: expect.any(String) } });
    res = await scanPost(post('/api/scan', { url: '' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('invalid_request');
    res = await scanPost(post('/api/scan', '{not json'));
    expect(res.status).toBe(400);
    res = await scanPost(post('/api/scan', { url: 'x'.repeat(30_000) }));
    expect(res.status).toBe(413);
    res = await scanPost(post('/api/scan', { url: 'example.com' }, { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
    res = await scanPost(post('/api/scan', { url: 'example.com' }, { origin: '' }));
    expect(res.status).toBe(403);
    await db().insert(schema.scanOptouts).values({ hostname: 'no-scan-example.com' });
    res = await scanPost(post('/api/scan', { url: 'no-scan-example.com' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe('opted_out');

    const ip = { 'x-forwarded-for': '198.51.100.7, 10.0.0.1' };
    for (let i = 0; i < 3; i++) expect((await scanPost(post('/api/scan', { url: `rl${i}-example.com` }, ip))).status).toBe(200);
    res = await scanPost(post('/api/scan', { url: 'rl9-example.com' }, ip));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await res.json()).error.code).toBe('rate_limited');
  });
});

describe('GET /api/r/[token]/status', () => {
  it('returns polling status for a valid token, 404 for unknown or expired, never cached', async () => {
    const token = randomToken(24);
    await makeScan({ status: 'running', shareToken: token, shareExpiresAt: new Date(Date.now() + 864e5) });
    let res = await shareStatus(get(`/api/r/${token}/status`), params({ token }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ status: 'running', score: null, error: null, finishedAt: null });
    res = await shareStatus(get('/api/r/x/status'), params({ token: 'y'.repeat(32) }));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe('not_found');
    await db().update(schema.scans).set({ shareExpiresAt: new Date(Date.now() - 1000) });
    expect((await shareStatus(get('/'), params({ token }))).status).toBe(404);
  });
});

describe('GET /api/app/scans/[id]/status', () => {
  it('requires a session and only returns scans of the active organization', async () => {
    const a = await makeOrg();
    const b = await makeOrg();
    const scanA = await makeScan({ orgId: a.orgId, status: 'queued' });
    const scanB = await makeScan({ orgId: b.orgId, status: 'queued' });
    expect((await appStatus(get('/'), params({ id: scanA.id }))).status).toBe(401);
    await signIn(a.ownerId, a.orgId);
    const ok = await appStatus(get('/'), params({ id: scanA.id }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).status).toBe('queued');
    expect((await appStatus(get('/'), params({ id: scanB.id }))).status).toBe(404);
    expect((await appStatus(get('/'), params({ id: 'not-a-uuid' }))).status).toBe(404);
  });
});

describe('GET /api/artifacts/[id]', () => {
  it('streams the image to the owning org or a valid share token, 404 otherwise', async () => {
    const a = await makeOrg();
    const b = await makeOrg();
    const token = randomToken(24);
    const scan = await makeScan({ orgId: a.orgId, status: 'completed', shareToken: token, shareExpiresAt: new Date(Date.now() + 864e5) });
    const art = await createArtifactSink(db(), scan).put({ kind: 'screenshot', contentType: 'image/png', data: TINY_PNG });
    const otherToken = randomToken(24);
    await makeScan({ orgId: b.orgId, status: 'completed', shareToken: otherToken, shareExpiresAt: new Date(Date.now() + 864e5) });

    const byToken = await artifactGet(get(`/api/artifacts/${art.id}?t=${token}`), params({ id: art.id }));
    expect(byToken.status).toBe(200);
    expect(byToken.headers.get('content-type')).toBe('image/png');
    expect(byToken.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(byToken.headers.get('x-content-type-options')).toBe('nosniff');
    expect(byToken.headers.get('content-disposition')).toMatch(/^inline; filename="faultline-[0-9a-f-]+\.png"$/);
    expect(Buffer.from(await byToken.arrayBuffer()).equals(TINY_PNG)).toBe(true);

    // no session, another scan's token, garbage token, unknown id: all plain 404
    expect((await artifactGet(get(`/api/artifacts/${art.id}`), params({ id: art.id }))).status).toBe(404);
    expect((await artifactGet(get(`/api/artifacts/${art.id}?t=${otherToken}`), params({ id: art.id }))).status).toBe(404);
    expect((await artifactGet(get(`/api/artifacts/${art.id}?t=short`), params({ id: art.id }))).status).toBe(404);
    expect((await artifactGet(get('/'), params({ id: crypto.randomUUID() }))).status).toBe(404);
    expect((await artifactGet(get('/'), params({ id: '../../etc/passwd' }))).status).toBe(404);

    await signIn(b.ownerId, b.orgId);
    expect((await artifactGet(get(`/api/artifacts/${art.id}`), params({ id: art.id }))).status).toBe(404);
    await signIn(a.ownerId, a.orgId);
    expect((await artifactGet(get(`/api/artifacts/${art.id}`), params({ id: art.id }))).status).toBe(200);
  });
});

describe('POST /api/optout', () => {
  it('records a request (does not block the domain), validates, and is rate limited', async () => {
    const res = await optoutPost(post('/api/optout', { hostname: 'https://WWW.My-Shop-Example.com/about', email: 'Owner@My-Shop-Example.com', reason: 'Please do not scan' }));
    expect(res.status).toBe(200);
    expect((await res.json()).message).toMatch(/received your request/);
    const [r] = await db().select().from(schema.scanOptoutRequests);
    expect(r).toMatchObject({ hostname: 'www.my-shop-example.com', email: 'owner@my-shop-example.com', status: 'pending', reason: 'Please do not scan' });
    expect(await db().select().from(schema.scanOptouts)).toHaveLength(0);
    for (const hostname of ['localhost', '127.0.0.1', '10.1.2.3', 'printer.local', 'intranet']) {
      expect((await optoutPost(post('/api/optout', { hostname, email: 'a@b.co' }))).status, hostname).toBe(400);
    }
    expect(await db().select().from(schema.scanOptoutRequests)).toHaveLength(1);
    expect((await optoutPost(post('/api/optout', { hostname: 'ok-example.com', email: 'nope' }))).status).toBe(400);
    expect((await optoutPost(post('/api/optout', { hostname: 'ok-example.com', email: 'a@b.co' }, { origin: 'https://evil.example' }))).status).toBe(403);
    const ip = { 'x-forwarded-for': '192.0.2.50' };
    for (let i = 0; i < 5; i++) await optoutPost(post('/api/optout', { hostname: `o${i}-example.com`, email: 'a@b.co' }, ip));
    const limited = await optoutPost(post('/api/optout', { hostname: 'o9-example.com', email: 'a@b.co' }, ip));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
  });
});

describe('POST /api/contact', () => {
  it('stores the message (staff-only table), honeypot stores nothing, rate limited', async () => {
    const res = await contactPost(post('/api/contact', { name: 'Ann', email: 'ann@example.com', company: 'Ann BV', message: 'Can I see a demo?', kind: 'demo' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, message: 'We have received your message.' });
    const rows = await db().select().from(schema.contactMessages);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'demo', name: 'Ann', email: 'ann@example.com', company: 'Ann BV', handledAt: null });
    expect(rows[0].ipHash).toMatch(/^[0-9a-f]{32}$/);

    const bot = await contactPost(post('/api/contact', { name: 'Bot', email: 'bot@example.com', message: 'Buy cheap things now', kind: 'contact', website: 'http://spam.example' }));
    expect(await bot.json()).toEqual({ ok: true, message: 'We have received your message.' });
    expect(await db().select().from(schema.contactMessages)).toHaveLength(1);

    expect((await contactPost(post('/api/contact', { name: '', email: 'x@example.com', message: 'hello there', kind: 'contact' }))).status).toBe(400);
    expect((await contactPost(post('/api/contact', { name: 'A', email: 'x@example.com', message: 'hello there', kind: 'sales' }))).status).toBe(400);
    const ip = { 'x-forwarded-for': '192.0.2.99' };
    for (let i = 0; i < 5; i++) await contactPost(post('/api/contact', { name: 'A', email: 'x@example.com', message: 'hello there', kind: 'contact' }, ip));
    expect((await contactPost(post('/api/contact', { name: 'A', email: 'x@example.com', message: 'hello there', kind: 'contact' }, ip))).status).toBe(429);
  });
});

describe('GET /api/health', () => {
  it('reports database, queue and worker liveness without secrets', async () => {
    await makeScan({ status: 'queued', queuedAt: new Date(Date.now() - 90_000) });
    await makeScan({ status: 'running' });
    let body = await (await health()).json();
    expect(body).toEqual({ ok: true, db: true, queue: { queued: 1, running: 1, oldestQueuedSec: expect.any(Number) }, worker: { lastHeartbeatSec: null } });
    expect(body.queue.oldestQueuedSec).toBeGreaterThanOrEqual(89);
    await db().insert(schema.workerHeartbeats).values({ workerId: 'h:1', lastSeenAt: new Date(Date.now() - 4000) });
    body = await (await health()).json();
    expect(body.worker.lastHeartbeatSec).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(body)).not.toMatch(/postgres|password|h:1/);
  });
});

describe('GET /api/app/export', () => {
  it('is owner-only and returns a JSON download of the active organization', async () => {
    const { orgId, ownerId } = await makeOrg({ name: 'Export Co' });
    expect((await exportGet()).status).toBe(401);
    const admin = await addMember(orgId, 'admin');
    await signIn(admin, orgId);
    expect((await exportGet()).status).toBe(403);
    await signIn(ownerId, orgId);
    const res = await exportGet();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/application\/json/);
    expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="faultline-export-org-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.json"$/);
    const data = await res.json();
    expect(data.organization).toMatchObject({ id: orgId, name: 'Export Co' });
    expect(data.members).toHaveLength(2);
    const logs = await db().select().from(schema.auditLogs).where(eq(schema.auditLogs.action, 'org.export'));
    expect(logs).toHaveLength(1);
    const outsider = await makeUser();
    await signIn(outsider, null);
    expect((await exportGet()).status).toBe(404);
  });
});
