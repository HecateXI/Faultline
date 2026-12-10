/**
 * Attacks on the Node-side network code (guardedRequest, link checker, robots.txt): the scanned site answers
 * with hostile redirects, endless or oversized bodies, slow drips, header floods and robots.txt tricks.
 * The trap (a port outside 4100-4199, bound to 0.0.0.0) must never see a single TCP connection.
 */
import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NetworkGuard } from '@/engine/safety/guard';
import { MAX_NODE_BODY_BYTES, guardedRequest } from '@/engine/safety/http';
import { HostLimiter } from '@/engine/collect/limiter';
import { MAX_CHECKS_PER_EXTERNAL_SITE, capPerExternalSite, checkLinks, type LinkTarget } from '@/engine/collect/linkcheck';
import { RobotsCache } from '@/engine/collect/robots';
import { startSite, startTrap, type Site, type Trap } from './hostile-servers';

const saved = process.env.SCANNER_ALLOW_LOCAL_FIXTURES;
let trap: Trap;
let site: Site;      // the hostile site
let second: Site;    // another allowed host (first hop of "allowed, then forbidden" chains; also the "victim")
let robotsMode = 'normal';

const T = () => trap.port;
/** Every spelling of "the trap" or another forbidden address a Location header can carry. */
const forbiddenTargets = () => [
  `http://127.0.0.1:${T()}/x`, `http://0.0.0.0:${T()}/x`, `http://127.0.0.2:${T()}/x`, `http://[::1]:${T()}/x`,
  `http://[::ffff:127.0.0.1]:${T()}/x`, `http://[::ffff:7f00:1]:${T()}/x`, `http://2130706433:${T()}/x`, `http://0x7f.1:${T()}/x`,
  `http://0177.0.0.1:${T()}/x`, `http://127.1:${T()}/x`, `http://localhost:${T()}/x`, `http://LOCALHOST.:${T()}/x`,
  `http://user:pw@127.0.0.1:${T()}/x`, `http://example.com@127.0.0.1:${T()}/x`, `//127.0.0.1:${T()}/x`, `http:\\\\127.0.0.1:${T()}\\x`,
  `http://127.0.0.1:${T()}\t/x`, `https://127.0.0.1:${T()}/x`, 'http://169.254.169.254/latest/meta-data/', 'http://[fd00::1]/',
  'http://10.0.0.1/', 'http://100.100.100.200/', 'http://metadata.google.internal/', 'ftp://127.0.0.1/', 'file:///etc/passwd',
  'gopher://127.0.0.1:6379/_INFO',
];

beforeAll(async () => {
  process.env.SCANNER_ALLOW_LOCAL_FIXTURES = 'true';
  trap = await startTrap();
  second = await startSite((req, res, { path, url }) => {
    if (path === '/hop') { res.writeHead(302, { location: url.searchParams.get('to') ?? '/' }); res.end(); return; }
    res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok');
  });
  site = await startSite((req, res, { path, url }) => {
    const to = url.searchParams.get('to') ?? '';
    if (path === '/robots.txt') {
      if (robotsMode === 'huge') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        const line = 'Disallow: /*a*b*c*d*e*f*g*h*i*j*k*l*m*n*o*p*q*r*s*t*u*v*w*x*y*z$\n';
        let sent = 0;
        const pump = () => { while (sent < 8 * 1024 * 1024) { sent += line.length * 1000; if (!res.write(line.repeat(1000))) { res.once('drain', pump); return; } } res.end('User-agent: *\nDisallow: /secret\n'); };
        res.write('User-agent: *\nDisallow: /private\n');
        pump();
        return;
      }
      if (robotsMode === 'endless') { res.writeHead(200, { 'content-type': 'text/plain' }); const iv = setInterval(() => { if (!res.write(`Disallow: /p${Math.random()}\n`.repeat(2000))) undefined; }, 5); res.on('close', () => clearInterval(iv)); return; }
      if (robotsMode === 'private') { res.writeHead(302, { location: `http://127.0.0.1:${T()}/robots.txt` }); res.end(); return; }
      if (robotsMode === 'loop') { res.writeHead(302, { location: '/robots.txt' }); res.end(); return; }
      if (robotsMode === 'slow') { res.writeHead(200, { 'content-type': 'text/plain' }); res.write('User-agent: *\n'); return; } // never ends
      if (robotsMode === '500') { res.writeHead(503); res.end('busy'); return; }
      if (robotsMode === 'delay') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nCrawl-delay: 99999\nDisallow: /private\n'); return; }
      res.writeHead(200, { 'content-type': 'text/plain' }); res.end('User-agent: *\nDisallow: /private\n'); return;
    }
    for (const code of [301, 302, 303, 307, 308]) {
      if (path === `/r${code}`) { res.writeHead(code, { location: to }); res.end(); return; }
    }
    if (path === '/chain') { // allowed hop on another host, then forbidden
      res.writeHead(302, { location: `${second.origin}/hop?to=${encodeURIComponent(to)}` }); res.end(); return;
    }
    if (path === '/refresh-header') { res.writeHead(200, { refresh: `0; url=${to}`, 'content-type': 'text/html' }); res.end('<meta http-equiv="refresh" content="0;url=' + to + '">'); return; }
    if (path === '/loop') { res.writeHead(302, { location: `/loop?n=${Number(url.searchParams.get('n') ?? 0) + 1}` }); res.end(); return; }
    if (path === '/endless') {
      res.writeHead(200, { 'content-type': 'text/html' });
      const chunk = Buffer.alloc(64 * 1024, 120);
      const pump = () => { while (!res.destroyed) { if (!res.write(chunk)) { res.once('drain', pump); return; } } };
      pump(); return;
    }
    if (path === '/drip') { // headers fast, then one byte every 200 ms forever
      res.writeHead(200, { 'content-type': 'text/html' });
      const iv = setInterval(() => res.write('x'), 200); res.on('close', () => clearInterval(iv)); return;
    }
    if (path === '/slow-headers') { setTimeout(() => { if (!res.destroyed) { res.writeHead(200); res.end(); } }, 30_000); return; }
    if (path === '/header-flood') {
      const headers: Record<string, string> = {};
      for (let i = 0; i < 400; i++) headers[`x-junk-${i}`] = 'y'.repeat(200);
      res.writeHead(200, headers); res.end(); return;
    }
    if (path === '/gzip-bomb') { res.writeHead(200, { 'content-encoding': 'gzip', 'content-type': 'text/html' }); res.end(Buffer.alloc(1000, 0)); return; }
    if (path.startsWith('/victim/') || path.startsWith('/ok')) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('ok'); return; }
    res.writeHead(404); res.end('nope');
  }, { exclude: [] });
});

afterAll(async () => {
  await site?.close(); await second?.close(); await trap?.close();
  if (saved === undefined) delete process.env.SCANNER_ALLOW_LOCAL_FIXTURES; else process.env.SCANNER_ALLOW_LOCAL_FIXTURES = saved;
});

describe('guardedRequest: redirects to forbidden places', () => {
  it('blocks every status code and every address spelling at the redirect hop', async () => {
    const guard = new NetworkGuard();
    for (const code of [301, 302, 303, 307, 308]) {
      for (const to of forbiddenTargets()) {
        for (const method of ['GET', 'HEAD'] as const) {
          const r = await guardedRequest(guard, `${site.origin}/r${code}?to=${encodeURIComponent(to)}`, { method, timeoutMs: 3000, maxBodyBytes: 1000 });
          expect(r.status, `${code} -> ${to}`).toBeNull();
          expect(r.body).toBeNull();
          // Either refused by the guard, or the Location was not a URL at all; never connected.
          expect(r.blockedByGuard ?? r.errorCode, `${code} -> ${to}`).toBeTruthy();
        }
      }
    }
    expect(trap.hits).toEqual([]);
  });

  it('blocks a forbidden hop that comes after an allowed hop on another host', async () => {
    const guard = new NetworkGuard();
    for (const to of [`http://127.0.0.1:${T()}/after-allowed`, 'http://169.254.169.254/latest/meta-data/', `http://[::ffff:127.0.0.1]:${T()}/`]) {
      const r = await guardedRequest(guard, `${site.origin}/chain?to=${encodeURIComponent(to)}`, { method: 'GET', timeoutMs: 3000 });
      expect(r.blockedByGuard, to).toBeTruthy();
      expect(r.hops[1]).toMatch(new RegExp(`^${second.origin}/hop`));
    }
    expect(second.requests.filter((q) => q.path === '/hop').length).toBeGreaterThanOrEqual(3);
    expect(trap.hits).toEqual([]);
  });

  it('never follows Refresh headers or meta refresh (only real 3xx hops, each validated)', async () => {
    const r = await guardedRequest(new NetworkGuard(), `${site.origin}/refresh-header?to=${encodeURIComponent(`http://127.0.0.1:${T()}/`)}`, { method: 'GET', maxBodyBytes: 1000 });
    expect(r.status).toBe(200);
    expect(r.hops).toHaveLength(1);
    expect(trap.hits).toEqual([]);
  });

  it('stops redirect loops after 5 hops', async () => {
    const before = site.requests.length;
    const r = await guardedRequest(new NetworkGuard(), `${site.origin}/loop`, { method: 'HEAD' });
    expect(r.errorCode).toBe('TOO_MANY_REDIRECTS');
    expect(site.requests.length - before).toBe(6);
  });
});

describe('guardedRequest: hostile bodies and headers', () => {
  it('caps an endless body and returns promptly', async () => {
    const t0 = Date.now();
    const r = await guardedRequest(new NetworkGuard(), `${site.origin}/endless`, { method: 'GET', maxBodyBytes: 50 * 1024 * 1024, timeoutMs: 10_000 });
    expect(r.bodyTruncated).toBe(true);
    expect(r.body!.length).toBe(MAX_NODE_BODY_BYTES);
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  it('a slow drip and slow headers end at the total timeout, not per chunk', async () => {
    const t0 = Date.now();
    const drip = await guardedRequest(new NetworkGuard(), `${site.origin}/drip`, { method: 'GET', maxBodyBytes: 100_000, timeoutMs: 1500 });
    expect(drip.errorCode).toBe('ETIMEDOUT');
    const slow = await guardedRequest(new NetworkGuard(), `${site.origin}/slow-headers`, { method: 'HEAD', timeoutMs: 1500 });
    expect(slow.errorCode).toBe('ETIMEDOUT');
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  it('a header flood is an error, not a crash; compressed bodies are never inflated', async () => {
    const flood = await guardedRequest(new NetworkGuard(), `${site.origin}/header-flood`, { method: 'HEAD', timeoutMs: 3000 });
    expect(flood.status).toBeNull();
    expect(flood.errorCode).toMatch(/HPE_HEADER_OVERFLOW|ERR/);
    const gz = await guardedRequest(new NetworkGuard(), `${site.origin}/gzip-bomb`, { method: 'GET', maxBodyBytes: 5000 });
    expect(gz.body!.length).toBe(1000);
  });

  it('only ever sends GET or HEAD', async () => {
    expect(site.requests.every((q) => q.method === 'GET' || q.method === 'HEAD')).toBe(true);
    expect(second.requests.every((q) => q.method === 'GET' || q.method === 'HEAD')).toBe(true);
  });
});

describe('link checker', () => {
  const target = (url: string, internal = false): LinkTarget => ({ url, kind: internal ? 'page' : 'external', internal, sources: [{ pageUrl: `${site.origin}/`, text: 'x', selector: 'a' }] });

  it('caps checks per external site (registrable domain or IP; subdomains and ports count together)', () => {
    const targets = [
      ...Array.from({ length: 30 }, (_, i) => target(`https://victim.example/p${i}`)),
      ...Array.from({ length: 30 }, (_, i) => target(`https://s${i}.victim.example:8443/x`)),
      target('https://VICTIM.EXAMPLE./trailing'),
      ...Array.from({ length: 5 }, (_, i) => target(`https://other.example/${i}`)),
    ];
    const { kept, dropped } = capPerExternalSite(targets);
    expect(kept.filter((t) => /victim\.example/i.test(t.url))).toHaveLength(MAX_CHECKS_PER_EXTERNAL_SITE);
    expect(kept.filter((t) => t.url.includes('other.example'))).toHaveLength(5);
    expect(dropped).toHaveLength(61 - MAX_CHECKS_PER_EXTERNAL_SITE);
  });

  it('every hop of every check is validated (redirect to the trap = inconclusive, never a connection)', async () => {
    const guard = new NetworkGuard();
    const targets = forbiddenTargets().slice(0, 12).map((to, i) => target(`${site.origin}/r30${i % 2 ? 2 : 7}?to=${encodeURIComponent(to)}&i=${i}`, true));
    const { checks } = await checkLinks(targets, { guard, limiter: new HostLimiter(2, 6, () => 0), userAgent: 'test', deadline: Date.now() + 30_000 });
    expect(checks).toHaveLength(targets.length);
    for (const c of checks) expect(c).toMatchObject({ ok: false, inconclusive: true });
    expect(trap.hits).toEqual([]);
  });

  it('never runs past its deadline, even when the site never answers', async () => {
    const guard = new NetworkGuard();
    const t0 = Date.now();
    const targets = Array.from({ length: 6 }, (_, i) => target(`${site.origin}/slow-headers?i=${i}`, true));
    const { checks, notChecked } = await checkLinks(targets, { guard, limiter: new HostLimiter(2, 6, () => 0), userAgent: 'test', deadline: t0 + 2000 });
    const took = Date.now() - t0;
    expect(took).toBeLessThan(2000 + 2500);
    for (const c of checks) expect(c.ok || c.inconclusive).toBe(true); // a timeout is never "broken"
    expect(checks.length + notChecked.length).toBe(targets.length);
  });

  it('an aborted check is reported as not checked, not judged', async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 300);
    const { checks, notChecked } = await checkLinks([target(`${site.origin}/slow-headers?abort=1`, true)], { guard: new NetworkGuard(), limiter: new HostLimiter(2, 6, () => 0), userAgent: 'test', deadline: Date.now() + 30_000, signal: ac.signal });
    expect(checks).toEqual([]);
    expect(notChecked).toHaveLength(1);
  });
});

describe('robots.txt tricks', () => {
  const load = async (mode: string) => {
    robotsMode = mode;
    const t0 = Date.now();
    const info = await new RobotsCache(new NetworkGuard(), { userAgent: 'test', token: 'TestBot' }).get(`${site.origin}/`);
    return { info, ms: Date.now() - t0 };
  };

  it('a huge robots.txt is read up to 500 KiB only and parsed quickly', async () => {
    const { info, ms } = await load('huge');
    expect(info.fetched).toBe(true);
    expect(info.isAllowed(`${site.origin}/private/x`)).toBe(false);
    expect(info.isAllowed(`${site.origin}/secret`)).toBe(true); // beyond the cap: never read
    const t0 = Date.now();
    for (let i = 0; i < 50; i++) info.isAllowed(`${site.origin}/${'abcdefghijklmnopqrstuvwxy'.repeat(16)}${i}`);
    expect(Date.now() - t0).toBeLessThan(3000); // pathological wildcards do not backtrack
    expect(ms).toBeLessThan(10_000);
  });

  it('an endless robots.txt is cut at the cap', async () => {
    const { info, ms } = await load('endless');
    expect(info.fetched).toBe(true);
    expect(ms).toBeLessThan(10_000);
  });

  it('robots.txt redirecting to a private address is not followed (no rules, not fetched)', async () => {
    const { info } = await load('private');
    expect(info).toMatchObject({ fetched: false, status: null });
    expect(trap.hits).toEqual([]);
  });

  it('redirect loops, 5xx and a never-finishing robots.txt mean "no rules" within bounded time', async () => {
    expect((await load('loop')).info.fetched).toBe(false);
    expect((await load('500')).info).toMatchObject({ fetched: false, status: 503 });
    const slow = await load('slow');
    expect(slow.info.fetched).toBe(false);
    expect(slow.ms).toBeLessThan(12_000);
  }, 30_000);

  it('an absurd Crawl-delay is capped at 5 s', async () => {
    expect((await load('delay')).info.crawlDelayMs).toBe(5000);
  });
});

describe('trap integrity', () => {
  it('the trap itself is reachable (so zero hits above means "blocked", not "trap broken")', async () => {
    const before = trap.hits.length;
    await new Promise<void>((resolve) => { http.get(`http://127.0.0.1:${T()}/selftest`, (res) => { res.resume(); res.on('end', () => resolve()); }).on('error', () => resolve()); });
    expect(trap.hits.length).toBeGreaterThan(before);
    trap.hits.splice(0);
  });
});
