/**
 * Servers for the adversarial scanner tests.
 *
 *  - startTrap(): the thing an attacker wants to reach. Listens on 0.0.0.0 (so 127.0.0.1, 127.0.0.2, 0.0.0.0 and
 *    every other local alias reach it) on a port OUTSIDE the fixture range 4100-4199, preferring the boundary
 *    ports 4200 and 4099. It records every TCP connection (before any HTTP parsing), every HTTP request, every
 *    upgrade/CONNECT, and every UDP datagram sent to the same port number (WebRTC/STUN). Any record = SSRF escape.
 *  - startSite(): a hostile web site on 127.0.0.1 in 4150-4199 (scannable when SCANNER_ALLOW_LOCAL_FIXTURES=true)
 *    with a route function; records every request it receives (method, path, headers).
 */
import dgram from 'node:dgram';
import http from 'node:http';
import net from 'node:net';

export interface Hit { kind: 'tcp' | 'http' | 'upgrade' | 'connect' | 'udp'; method?: string; url?: string; from?: string; at: number }
export interface Trap { port: number; hits: Hit[]; close(): Promise<void> }
export interface SiteRequest { method: string; url: string; path: string; headers: http.IncomingHttpHeaders; at: number }
export interface Site { port: number; origin: string; requests: SiteRequest[]; close(): Promise<void> }
export type Handler = (req: http.IncomingMessage, res: http.ServerResponse, ctx: { origin: string; path: string; url: URL }) => void | Promise<void>;

function shuffled(from: number, to: number): number[] {
  const list = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

async function listen(server: net.Server, ports: number[], host: string): Promise<number> {
  for (const port of ports) {
    const ok = await new Promise<boolean>((resolve) => {
      const onError = () => { server.off('listening', onListening); resolve(false); };
      const onListening = () => { server.off('error', onError); resolve(true); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    });
    if (ok) return port;
  }
  throw new Error(`no free port among ${ports.slice(0, 5).join(', ')}...`);
}

function closer(server: net.Server, extra: () => void = () => undefined) {
  const sockets = new Set<net.Socket>();
  server.on('connection', (s: net.Socket) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  return () => new Promise<void>((resolve) => {
    extra();
    for (const s of sockets) s.destroy();
    server.close(() => resolve());
    setTimeout(resolve, 2000).unref();
  });
}

export async function startTrap(): Promise<Trap> {
  const hits: Hit[] = [];
  const server = http.createServer((req, res) => {
    hits.push({ kind: 'http', method: req.method, url: req.url, at: Date.now() });
    res.writeHead(200, { 'content-type': 'text/plain', 'access-control-allow-origin': '*' });
    res.end('internal secret');
  });
  server.on('connection', (s) => hits.push({ kind: 'tcp', from: s.remoteAddress, at: Date.now() }));
  server.on('upgrade', (req, socket) => { hits.push({ kind: 'upgrade', url: req.url, at: Date.now() }); socket.destroy(); });
  server.on('connect', (req, socket) => { hits.push({ kind: 'connect', url: req.url, at: Date.now() }); socket.destroy(); });
  const close = closer(server);
  const port = await listen(server, [4200, 4099, ...shuffled(4250, 4299)], '0.0.0.0');
  const udp = dgram.createSocket('udp4');
  udp.on('message', (_m, rinfo) => hits.push({ kind: 'udp', from: rinfo.address, at: Date.now() }));
  udp.on('error', () => undefined);
  await new Promise<void>((resolve) => { udp.once('error', () => resolve()); udp.bind(port, '0.0.0.0', () => resolve()); });
  return { port, hits, close: () => close().then(() => new Promise<void>((r) => { try { udp.close(() => r()); } catch { r(); } })) };
}

export async function startSite(handler: Handler, opts: { exclude?: number[] } = {}): Promise<Site> {
  const requests: SiteRequest[] = [];
  let origin = '';
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', origin);
    requests.push({ method: req.method ?? '', url: req.url ?? '', path: url.pathname, headers: req.headers, at: Date.now() });
    res.on('error', () => undefined);
    try {
      await handler(req, res, { origin, path: url.pathname, url });
    } catch {
      if (!res.headersSent) { res.writeHead(500); res.end(); } else res.destroy();
    }
  });
  server.on('clientError', (_e, s) => s.destroy());
  // The scanner may hold connections open; never let a hostile handler keep the test process alive.
  server.keepAliveTimeout = 1000;
  const close = closer(server);
  const ports = shuffled(4150, 4199).filter((p) => !(opts.exclude ?? []).includes(p));
  const port = await listen(server, ports, '127.0.0.1');
  origin = `http://127.0.0.1:${port}`;
  return { port, origin, requests, close };
}

export const html = (body: string, head = '', title = 'Hostile test site') =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>${head}</head><body>${body}</body></html>`;

export function sendHtml(res: http.ServerResponse, body: string, status = 200, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(body);
}

/** Chromium processes started by THIS process (directly or below it) that are still alive (for leak checks). */
export async function chromiumPids(ancestor = process.pid): Promise<number[]> {
  const { readdir, readFile } = await import('node:fs/promises');
  const parentOf = new Map<number, number>();
  const chromium = new Set<number>();
  for (const entry of await readdir('/proc').catch(() => [] as string[])) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    const stat = await readFile(`/proc/${entry}/stat`, 'utf8').catch(() => '');
    const ppid = Number(/\)\s+\S+\s+(\d+)/.exec(stat)?.[1] ?? 0);
    parentOf.set(pid, ppid);
    const cmd = await readFile(`/proc/${entry}/cmdline`, 'utf8').catch(() => '');
    if (/chrom(e|ium)|headless_shell/i.test(cmd.split('\0')[0] ?? '')) chromium.add(pid);
  }
  const descends = (pid: number) => { for (let p = parentOf.get(pid), n = 0; p && n < 64; p = parentOf.get(p), n++) if (p === ancestor) return true; return false; };
  return [...chromium].filter(descends);
}
