/**
 * Node-side network code against real local servers: the guarded HTTP client (every redirect hop validated),
 * the link checker, robots.txt handling, the politeness limiter and progress reporting.
 * Servers listen on 127.0.0.1 in the fixture range 4150-4199 (allowed with SCANNER_ALLOW_LOCAL_FIXTURES=true);
 * the trap server listens OUTSIDE that range and must never receive a request.
 */
import http from 'node:http';
import type net from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NetworkGuard } from '@/engine/safety/guard';
import { MAX_NODE_BODY_BYTES, guardedRequest } from '@/engine/safety/http';
import { checkLinks, isBotProtectedHost, judgeLinkResponse, type LinkTarget } from '@/engine/collect/linkcheck';
import { HostLimiter } from '@/engine/collect/limiter';
import { ProgressReporter } from '@/engine/collect/progress';
import { RobotsCache } from '@/engine/collect/robots';
import type { ScanProgress } from '@/engine/types';
import { freeFixturePort, startTrapServer, type TestServer } from './site-server';

const savedEnv = process.env.SCANNER_ALLOW_LOCAL_FIXTURES;
let trap: TestServer;
let server: http.Server;
let origin = '';
let refusedOrigin = '';
const seen: Array<{ method: string; url: string }> = [];
let inFlight = 0;
let maxInFlight = 0;
let robotsBody: { status: number; body: string; location?: string } = { status: 404, body: '' };
const sockets = new Set<net.Socket>();

beforeAll(async () => {
  process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
  trap = await startTrapServer();
  server = http.createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    seen.push({ method: req.method ?? '', url: req.url ?? '' });
    const send = (status: number, headers: Record<string, string> = {}, body = '') => { res.writeHead(status, headers); res.end(req.method === 'HEAD' ? undefined : body); };
    if (path === '/robots.txt') return send(robotsBody.status, robotsBody.location ? { location: robotsBody.location } : { 'content-type': 'text/plain' }, robotsBody.body);
    if (path === '/ok') return send(200, { 'content-type': 'text/html' }, 'ok');
    if (path === '/head-405') return req.method === 'HEAD' ? send(405) : send(200, { 'content-type': 'text/html' }, 'fine with GET');
    if (path === '/missing') return send(404);
    if (path === '/gone') return send(410);
    if (path === '/error') return send(500);
    if (path === '/forbidden') return send(403);
    if (path === '/auth') return send(401);
    if (path === '/rate') return send(429);
    if (path === '/hop1') return send(301, { location: '/hop2' });
    if (path === '/hop2') return send(302, { location: `${origin}/ok` });
    if (path === '/loop') return send(302, { location: '/loop' });
    if (path === '/to-trap') return send(302, { location: `${trap.origin}/secret` });
    if (path === '/to-metadata') return send(302, { location: 'http://169.254.169.254/latest/meta-data/' });
    if (path === '/to-decimal') return send(302, { location: 'http://2130706433/' });
    if (path === '/to-file') return send(302, { location: 'file:///etc/passwd' });
    if (path === '/hang') return; // never answers
    if (path === '/big') {
      res.writeHead(200, { 'content-type': 'application/octet-stream' });
      const chunk = Buffer.alloc(64 * 1024, 97);
      let sent = 0;
      const pump = () => { while (sent < 3 * 1024 * 1024) { sent += chunk.length; if (!res.write(chunk)) { res.once('drain', pump); return; } } res.end(); };
      pump();
      return;
    }
    if (path.startsWith('/slow/')) {
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      setTimeout(() => { inFlight--; send(200); }, 150);
      return;
    }
    send(404);
  });
  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  const port = await freeFixturePort();
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', () => r()));
  origin = `http://127.0.0.1:${port}`;
  refusedOrigin = `http://127.0.0.1:${await freeFixturePort()}`;
});

afterAll(async () => {
  for (const s of sockets) s.destroy();
  await new Promise<void>((r) => server.close(() => r()));
  await trap.close();
  if (savedEnv === undefined) delete process.env.SCANNER_ALLOW_LOCAL_FIXTURES; else process.env.SCANNER_ALLOW_LOCAL_FIXTURES = savedEnv;
});

describe('guardedRequest', () => {
  it('follows redirects itself and records every hop', async () => {
    const res = await guardedRequest(new NetworkGuard(), `${origin}/hop1`, { method: 'GET', maxBodyBytes: 1000 });
    expect(res).toMatchObject({ status: 200, finalUrl: `${origin}/ok`, blockedByGuard: null, errorCode: null });
    expect(res.hops).toEqual([`${origin}/hop1`, `${origin}/hop2`, `${origin}/ok`]);
    expect(res.body?.toString()).toBe('ok');
  });

  it.each([
    ['/to-trap', 'port'],
    ['/to-metadata', 'not public'],
    ['/to-decimal', 'not public'],
    ['/to-file', 'scheme'],
  ])('refuses a redirect hop to a forbidden address (%s) without connecting', async (path, why) => {
    const guard = new NetworkGuard();
    const res = await guardedRequest(guard, `${origin}${path}`, { method: 'GET', maxBodyBytes: 1000 });
    expect(res.status).toBeNull();
    expect(res.blockedByGuard).toContain(why);
    expect(res.hops).toHaveLength(2);
    expect(trap.requests).toHaveLength(0);
  });

  it('refuses a forbidden first hop', async () => {
    const res = await guardedRequest(new NetworkGuard(), `${trap.origin}/direct`);
    expect(res.blockedByGuard).toBe('port ' + trap.port + ' not allowed');
    expect(trap.requests).toHaveLength(0);
  });

  it('stops after the maximum number of redirects', async () => {
    const before = seen.filter((s) => s.url === '/loop').length;
    const res = await guardedRequest(new NetworkGuard(), `${origin}/loop`, { maxRedirects: 5 });
    expect(res.errorCode).toBe('TOO_MANY_REDIRECTS');
    expect(seen.filter((s) => s.url === '/loop').length - before).toBe(6);
  });

  it('caps the body at 2 MB and does not read bodies for HEAD', async () => {
    const res = await guardedRequest(new NetworkGuard(), `${origin}/big`, { maxBodyBytes: 50 * 1024 * 1024 });
    expect(res.status).toBe(200);
    expect(res.body?.length).toBe(MAX_NODE_BODY_BYTES);
    expect(res.bodyTruncated).toBe(true);
    const head = await guardedRequest(new NetworkGuard(), `${origin}/ok`, { method: 'HEAD' });
    expect(head).toMatchObject({ status: 200, body: null });
  });

  it('reports timeouts and refused connections as network errors', async () => {
    const t0 = Date.now();
    const slow = await guardedRequest(new NetworkGuard(), `${origin}/hang`, { timeoutMs: 300 });
    expect(slow).toMatchObject({ status: null, errorCode: 'ETIMEDOUT' });
    expect(Date.now() - t0).toBeLessThan(3000);
    const refused = await guardedRequest(new NetworkGuard(), `${refusedOrigin}/`);
    expect(refused).toMatchObject({ status: null, errorCode: 'ECONNREFUSED' });
  });

  it('can be aborted', async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 100);
    const res = await guardedRequest(new NetworkGuard(), `${origin}/hang`, { timeoutMs: 10_000, signal: ac.signal });
    expect(res.errorCode).toBe('ABORT_ERR');
  });
});

describe('judgeLinkResponse (pure)', () => {
  const r = (status: number | null, errorCode: string | null = null, blockedByGuard: string | null = null) => ({ status, errorCode, errorMessage: null, blockedByGuard });
  it.each([
    [r(200), true, false], [r(204), true, false], [r(301), true, false],
    [r(404), false, false], [r(410), false, false], [r(500), false, false], [r(503), false, false], [r(400), false, false],
    [r(401), false, true], [r(403), false, true], [r(429), false, true], [r(999), false, true], [r(451), false, true],
    [r(null, 'ENOTFOUND'), false, false], [r(null, 'ECONNREFUSED'), false, false], [r(null, 'CERT_HAS_EXPIRED'), false, false],
    [r(null, 'ERR_TLS_CERT_ALTNAME_INVALID'), false, false], [r(null, 'DEPTH_ZERO_SELF_SIGNED_CERT'), false, false],
    [r(null, 'ETIMEDOUT'), false, true], [r(null, 'ECONNRESET'), false, true], [r(null, 'TOO_MANY_REDIRECTS'), false, true],
    [r(null, null, 'port 22 not allowed'), false, true],
  ])('%o -> ok=%s inconclusive=%s', (res, ok, inconclusive) => {
    const v = judgeLinkResponse(res, { dnsWorks: true });
    expect([v.ok, v.inconclusive]).toEqual([ok, inconclusive]);
  });

  it('a DNS failure is inconclusive when the scanner has no working resolver', () => {
    expect(judgeLinkResponse(r(null, 'ENOTFOUND'), { dnsWorks: false })).toMatchObject({ ok: false, inconclusive: true });
  });

  it('bot-protected social hosts are never judged', () => {
    for (const u of ['https://www.linkedin.com/company/x', 'https://facebook.com/x', 'https://www.instagram.com/x', 'https://x.com/x', 'https://twitter.com/x']) expect(isBotProtectedHost(u)).toBe(true);
    expect(isBotProtectedHost('https://example.com/linkedin.com')).toBe(false);
  });
});

describe('checkLinks', () => {
  const target = (path: string, internal = true): LinkTarget => ({ url: path.startsWith('http') ? path : `${origin}${path}`, kind: internal ? 'page' : 'external', internal, sources: [{ pageUrl: `${origin}/`, text: path, selector: `a[href="${path}"]` }] });

  it('classifies results, falls back to GET, and never turns uncertainty into a failure', async () => {
    const targets = [
      target('/ok'), target('/head-405'), target('/missing'), target('/gone'), target('/error'), target('/forbidden'), target('/auth'), target('/rate'),
      target('/hop1'), target('/to-trap'), target(`${refusedOrigin}/x`, false), target('https://www.linkedin.com/company/test', false),
    ];
    const done: number[] = [];
    const { checks, notChecked } = await checkLinks(targets, {
      guard: new NetworkGuard(), limiter: new HostLimiter(2, 6, () => 0), userAgent: 'test-agent', deadline: Date.now() + 60_000,
      onChecked: (n) => done.push(n),
    });
    expect(notChecked).toEqual([]);
    expect(checks.map((c) => c.url)).toEqual(targets.map((t) => t.url)); // stable order
    const by = (path: string) => checks.find((c) => c.url.endsWith(path))!;
    expect(by('/ok')).toMatchObject({ ok: true, inconclusive: false, status: 200, method: 'HEAD' });
    expect(by('/head-405')).toMatchObject({ ok: true, status: 200, method: 'GET' });
    expect(by('/missing')).toMatchObject({ ok: false, inconclusive: false, status: 404 });
    expect(by('/gone')).toMatchObject({ ok: false, inconclusive: false, status: 410 });
    expect(by('/error')).toMatchObject({ ok: false, inconclusive: false, status: 500 });
    expect(by('/forbidden')).toMatchObject({ ok: false, inconclusive: true, status: 403, method: 'GET' });
    expect(by('/auth')).toMatchObject({ ok: false, inconclusive: true, status: 401 });
    expect(by('/rate')).toMatchObject({ ok: false, inconclusive: true, status: 429 });
    expect(by('/hop1')).toMatchObject({ ok: true, status: 200, finalUrl: `${origin}/ok` });
    expect(by('/to-trap')).toMatchObject({ ok: false, inconclusive: true, status: null });
    expect(by('/to-trap').error).toMatch(/^blocked_by_guard/);
    expect(by('/x')).toMatchObject({ ok: false, inconclusive: false, status: null });
    expect(by('/x').error).toMatch(/^ECONNREFUSED/);
    expect(by('/company/test')).toMatchObject({ ok: false, inconclusive: true });
    expect(by('/missing').sources).toEqual([{ pageUrl: `${origin}/`, text: '/missing', selector: 'a[href="/missing"]' }]);
    expect(done.sort((a, b) => a - b)).toEqual(targets.map((_, i) => i + 1));
    expect(trap.requests).toHaveLength(0);
    expect(seen.some((s) => s.url.includes('linkedin'))).toBe(false);
  });

  it('times out slow links as inconclusive', async () => {
    const { checks } = await checkLinks([target('/hang')], { guard: new NetworkGuard(), limiter: new HostLimiter(2, 6, () => 0), userAgent: 'x', deadline: Date.now() + 10_000, timeoutMs: 300 });
    expect(checks[0]).toMatchObject({ ok: false, inconclusive: true, status: null });
    expect(checks[0].error).toMatch(/^ETIMEDOUT/);
  });

  it('keeps at most 2 requests per host in flight', async () => {
    maxInFlight = 0;
    const targets = Array.from({ length: 8 }, (_, i) => target(`/slow/${i}`));
    const { checks } = await checkLinks(targets, { guard: new NetworkGuard(), limiter: new HostLimiter(2, 6, () => 0), userAgent: 'x', deadline: Date.now() + 30_000 });
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(maxInFlight).toBe(2);
  });

  it('does not start checks after the deadline', async () => {
    const { checks, notChecked } = await checkLinks([target('/ok'), target('/missing')], { guard: new NetworkGuard(), limiter: new HostLimiter(2, 6, () => 0), userAgent: 'x', deadline: Date.now() - 1 });
    expect(checks).toEqual([]);
    expect(notChecked).toHaveLength(2);
  });
});

describe('HostLimiter', () => {
  it('enforces per-host and global concurrency and the per-host delay between starts', async () => {
    const limiter = new HostLimiter(2, 3, (h) => (h === 'polite' ? 120 : 0));
    let active = 0; let maxActive = 0; const perHost = new Map<string, number>(); let maxPerHost = 0;
    const starts: number[] = [];
    const job = (host: string) => limiter.run(host, async () => {
      active++; maxActive = Math.max(maxActive, active);
      perHost.set(host, (perHost.get(host) ?? 0) + 1); maxPerHost = Math.max(maxPerHost, perHost.get(host)!);
      if (host === 'polite') starts.push(Date.now());
      await new Promise((r) => setTimeout(r, 40));
      active--; perHost.set(host, perHost.get(host)! - 1);
    });
    await Promise.all([...Array.from({ length: 6 }, () => job('a')), ...Array.from({ length: 6 }, () => job('b')), ...Array.from({ length: 3 }, () => job('polite'))]);
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(maxPerHost).toBeLessThanOrEqual(2);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(110);
  });

  it('rejects waiting acquisitions when aborted', async () => {
    const limiter = new HostLimiter(1, 1, () => 0);
    const release = await limiter.acquire('h');
    const ac = new AbortController();
    const waiting = limiter.acquire('h', ac.signal);
    ac.abort(new Error('stop'));
    await expect(waiting).rejects.toThrow('stop');
    release();
  });
});

describe('RobotsCache', () => {
  const robots = () => new RobotsCache(new NetworkGuard(), { userAgent: 'Mozilla/5.0 FaultlineBot/0.1', token: 'FaultlineBot' });

  it("uses our product token's group over '*'", async () => {
    robotsBody = { status: 200, body: 'User-agent: *\nDisallow: /\n\nUser-agent: FaultlineBot\nDisallow: /private\nCrawl-delay: 1.5\n' };
    const r = await robots().get(`${origin}/`);
    expect(r.fetched).toBe(true);
    expect(r.isAllowed(`${origin}/`)).toBe(true);
    expect(r.isAllowed(`${origin}/contact`)).toBe(true);
    expect(r.isAllowed(`${origin}/private/x`)).toBe(false);
    expect(r.crawlDelayMs).toBe(1500);
  });

  it("falls back to '*' and caps crawl-delay at 5 s", async () => {
    robotsBody = { status: 200, body: 'User-agent: OtherBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\nCrawl-delay: 30\n' };
    const r = await robots().get(`${origin}/`);
    expect(r.isAllowed(`${origin}/`)).toBe(true);
    expect(r.isAllowed(`${origin}/admin/login`)).toBe(false);
    expect(r.crawlDelayMs).toBe(5000);
  });

  it('a start URL can be disallowed', async () => {
    robotsBody = { status: 200, body: 'User-agent: *\nDisallow: /\n' };
    const c = robots();
    expect(await c.isAllowed(`${origin}/`)).toBe(false);
  });

  it('404 means no rules; 5xx and guard-blocked redirects mean no rules but not fetched', async () => {
    robotsBody = { status: 404, body: '' };
    expect(await robots().get(`${origin}/`)).toMatchObject({ fetched: true, status: 404, crawlDelayMs: null });
    robotsBody = { status: 503, body: '' };
    const r5 = await robots().get(`${origin}/`);
    expect(r5).toMatchObject({ fetched: false, status: 503 });
    expect(r5.isAllowed(`${origin}/anything`)).toBe(true);
    robotsBody = { status: 302, body: '', location: `${trap.origin}/robots.txt` };
    expect(await robots().get(`${origin}/`)).toMatchObject({ fetched: false, status: null });
    expect(trap.requests).toHaveLength(0);
  });

  it('fetches robots.txt once per origin', async () => {
    robotsBody = { status: 200, body: 'User-agent: *\nAllow: /\n' };
    const before = seen.filter((s) => s.url === '/robots.txt').length;
    const c = robots();
    await Promise.all([c.isAllowed(`${origin}/a`), c.isAllowed(`${origin}/b`), c.get(`${origin}/c`)]);
    expect(seen.filter((s) => s.url === '/robots.txt').length - before).toBe(1);
  });
});

describe('ProgressReporter', () => {
  it('is monotonic, throttled, keeps the last 30 events and always delivers the final state', async () => {
    vi.useFakeTimers();
    try {
      const got: ScanProgress[] = [];
      let now = 0;
      const p = new ProgressReporter((s) => { got.push(s); }, () => now);
      p.update({ phase: 'crawling', percent: 10, message: 'a' });
      for (let i = 0; i < 50; i++) { now += 10; p.update({ percent: 10 + i }, { text: `event ${i}` }); }
      p.update({ percent: 5 }); // never backwards
      // The phase change (preflight -> crawling) is delivered at once; 50 more updates within 500 ms give one
      // more delivery (at the 340 ms mark) and the rest is coalesced into a trailing delivery.
      expect(got.length).toBe(2);
      expect(got[0]).toMatchObject({ phase: 'crawling', percent: 10 });
      now += 400; vi.advanceTimersByTime(400);
      expect(got.length).toBe(3);
      expect(got[2].percent).toBe(59);
      expect(got[2].events).toHaveLength(30);
      expect(got[2].events[29].text).toBe('event 49');
      p.close({ phase: 'analyzing', percent: 96 }, { text: 'done' });
      expect(got.at(-1)).toMatchObject({ phase: 'analyzing', percent: 96 });
      expect(got.at(-1)!.events.at(-1)!.text).toBe('done');
      const n = got.length;
      p.update({ percent: 99 });
      vi.advanceTimersByTime(1000);
      expect(got.length).toBe(n); // closed
      for (let i = 1; i < got.length; i++) expect(got[i].percent).toBeGreaterThanOrEqual(got[i - 1].percent);
    } finally {
      vi.useRealTimers();
    }
  });

  it('delivers phase changes at once so a short phase is never coalesced away', () => {
    const got: ScanProgress[] = [];
    let now = 1_000_000;
    const p = new ProgressReporter((s) => { got.push(s); }, () => now);
    p.update({ phase: 'crawling', percent: 10 });
    now += 50; p.update({ percent: 70 });
    now += 50; p.update({ phase: 'checking_links', percent: 80 });
    now += 50; p.close({ phase: 'analyzing', percent: 96 });
    expect(got.map((s) => [s.phase, s.percent])).toEqual([['crawling', 10], ['checking_links', 80], ['analyzing', 96]]);
  });

  it('swallows consumer errors and sanitises event text', () => {
    const p = new ProgressReporter(() => { throw new Error('consumer broke'); });
    expect(() => p.update({ percent: 1 }, { text: 'line\nbreak\u0000' })).not.toThrow();
    expect(p.current.events[0].text).toBe('line break');
    p.close();
  });
});
