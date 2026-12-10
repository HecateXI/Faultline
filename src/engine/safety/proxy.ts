import http from 'node:http';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import type { Duplex } from 'node:stream';
import type { NetworkGuard } from './guard';

/** Marker on responses the proxy itself produced for a refused request (stripped from real upstream responses). */
export const GUARD_BLOCK_HEADER = 'x-scan-guard';
const MAX_HTTP_RESPONSE_BYTES = 40 * 1024 * 1024;
const MAX_TUNNEL_BYTES = 150 * 1024 * 1024;
const IDLE_MS = 30_000;

/** Marker value prefix for "the site itself could not be reached" (vs a guard refusal): `upstream:<NODE_CODE>`. */
export const UPSTREAM_ERROR_MARK = 'upstream:';

/** Node socket error code -> the Chromium net error a direct connection would have produced. */
export function chromiumNetError(code: string | null | undefined): string {
  switch (code) {
    case 'ECONNREFUSED': return 'net::ERR_CONNECTION_REFUSED';
    case 'ETIMEDOUT': return 'net::ERR_CONNECTION_TIMED_OUT';
    case 'ECONNRESET': case 'EPIPE': return 'net::ERR_CONNECTION_RESET';
    case 'EHOSTUNREACH': case 'ENETUNREACH': return 'net::ERR_ADDRESS_UNREACHABLE';
    default: return 'net::ERR_CONNECTION_FAILED';
  }
}

export interface GuardProxy { server: string; username: string; password: string; close(): Promise<void> }

/**
 * In-process egress proxy for the scan browser. Chromium is launched with this as its ONLY route to the
 * network (loopback bypass disabled), which gives us what Playwright's route() cannot:
 *   - every connection is checked, including redirect hops (context.route() does NOT see redirected
 *     requests in Chromium), WebSockets, iframes, workers, preconnects and anything else;
 *   - Chromium never resolves DNS itself: the proxy connects to the addresses the guard validated, so a
 *     hostname cannot be re-bound to a private address between check and connect.
 * It listens on 127.0.0.1 on an ephemeral port and requires a per-scan random credential, so neither
 * other local processes nor the scanned page can use it as an open relay (the page reaching the proxy
 * port through the proxy is itself refused by the guard: loopback).
 */
export async function startGuardProxy(guard: NetworkGuard): Promise<GuardProxy> {
  const username = 'scan';
  const password = randomBytes(18).toString('hex');
  const expected = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
  const sockets = new Set<Duplex>();
  const track = (s: Duplex) => { sockets.add(s); s.once('close', () => sockets.delete(s)); };

  const connectPinned = (addresses: string[], port: number): Promise<net.Socket> => new Promise((resolve, reject) => {
    let i = 0;
    const attempt = () => {
      const s = net.connect({ host: addresses[i], port, timeout: 10_000 });
      s.once('connect', () => { s.setTimeout(IDLE_MS); resolve(s); });
      s.once('timeout', () => s.destroy(Object.assign(new Error('connect timeout'), { code: 'ETIMEDOUT' })));
      s.once('error', (e) => { if (++i < addresses.length && i < 3) attempt(); else reject(e); });
    };
    attempt();
  });

  const server = http.createServer(async (req, res) => {
    try {
      if (req.headers['proxy-authorization'] !== expected) {
        res.writeHead(407, { 'proxy-authenticate': 'Basic realm="scan-guard"', connection: 'close' }); res.end(); return;
      }
      let url: URL;
      try { url = new URL(req.url ?? ''); } catch { res.writeHead(400); res.end(); return; }
      const verdict = url.protocol === 'http:' ? await guard.checkUrl(url.href) : ({ ok: false, reason: 'scheme not allowed' } as const);
      if (!verdict.ok) {
        if (!('dnsFailure' in verdict && verdict.dnsFailure)) guard.noteBlocked(url.href, verdict.reason);
        res.writeHead('dnsFailure' in verdict && verdict.dnsFailure ? 502 : 403, { [GUARD_BLOCK_HEADER]: 'dnsFailure' in verdict && verdict.dnsFailure ? 'dns' : 'blocked', 'content-type': 'text/plain', connection: 'close' });
        res.end('Blocked by the scanner network guard.'); return;
      }
      const headers = { ...req.headers };
      delete headers['proxy-authorization']; delete headers['proxy-connection'];
      let upstreamSocket: net.Socket;
      try {
        upstreamSocket = await connectPinned(verdict.addresses, verdict.port);
      } catch (e) {
        // The site is down, not blocked: say so, so the collector reports "connection refused" and not "HTTP 502".
        const code = (e as NodeJS.ErrnoException).code ?? 'ECONNFAILED';
        guard.noteConnectError(verdict.hostname, verdict.port, code);
        res.writeHead(502, { [GUARD_BLOCK_HEADER]: `${UPSTREAM_ERROR_MARK}${code}`, 'content-type': 'text/plain', connection: 'close' });
        res.end('The site could not be reached.'); return;
      }
      track(upstreamSocket);
      // No `agent` option on purpose: with agent:false Node would ignore createConnection and dial host:80 itself.
      const upstream = http.request({ method: req.method, path: url.pathname + url.search, headers, createConnection: () => upstreamSocket, setHost: false }, (up) => {
        // A site must not be able to make its own responses look like guard blocks: drop our marker header.
        const raw: string[] = [];
        for (let i = 0; i + 1 < up.rawHeaders.length; i += 2) if (up.rawHeaders[i].toLowerCase() !== GUARD_BLOCK_HEADER) raw.push(up.rawHeaders[i], up.rawHeaders[i + 1]);
        res.writeHead(up.statusCode ?? 502, up.statusMessage, raw);
        let bytes = 0;
        up.on('data', (c: Buffer) => { bytes += c.length; if (bytes > MAX_HTTP_RESPONSE_BYTES) { up.destroy(); res.destroy(); } });
        up.pipe(res);
      });
      upstream.on('error', (e: NodeJS.ErrnoException) => {
        if (res.headersSent) { res.destroy(); return; }
        res.writeHead(502, { [GUARD_BLOCK_HEADER]: `${UPSTREAM_ERROR_MARK}${e.code ?? 'ECONNRESET'}`, connection: 'close' }); res.end();
      });
      res.on('close', () => upstream.destroy());
      req.pipe(upstream);
    } catch {
      if (!res.headersSent) { res.writeHead(502, { connection: 'close' }); res.end(); } else res.destroy();
    }
  });

  server.on('connection', (s) => { track(s); s.setTimeout(IDLE_MS * 2, () => s.destroy()); });

  server.on('connect', async (req, client: Duplex, head: Buffer) => {
    const deny = (code: number, text: string, extra = '') => { try { client.end(`HTTP/1.1 ${code} ${text}\r\n${extra}connection: close\r\n\r\n`); } catch { /* socket gone */ } };
    client.on('error', () => client.destroy());
    try {
      if (req.headers['proxy-authorization'] !== expected) return deny(407, 'Proxy Authentication Required', 'proxy-authenticate: Basic realm="scan-guard"\r\n');
      const m = /^(\[[^\]]+\]|[^:]+):(\d+)$/.exec(req.url ?? '');
      if (!m) return deny(400, 'Bad Request');
      const host = m[1]; const port = Number(m[2]);
      const verdict = await guard.checkHost(host, port);
      if (!verdict.ok) {
        if (!verdict.dnsFailure) guard.noteBlocked(`${host}:${port}`, verdict.reason);
        return deny(verdict.dnsFailure ? 502 : 403, verdict.dnsFailure ? 'Bad Gateway' : 'Forbidden', `${GUARD_BLOCK_HEADER}: blocked\r\n`);
      }
      let upstream: net.Socket;
      try {
        upstream = await connectPinned(verdict.addresses, verdict.port);
      } catch (e) {
        // Chromium turns any refused CONNECT into ERR_TUNNEL_CONNECTION_FAILED; keep the real cause for the collector.
        guard.noteConnectError(verdict.hostname, verdict.port, (e as NodeJS.ErrnoException).code ?? 'ECONNFAILED');
        return deny(502, 'Bad Gateway');
      }
      track(upstream);
      let bytes = 0;
      const kill = () => { upstream.destroy(); client.destroy(); };
      upstream.on('data', (c: Buffer) => { bytes += c.length; if (bytes > MAX_TUNNEL_BYTES) kill(); });
      upstream.on('error', kill); upstream.on('timeout', kill); upstream.on('close', () => client.destroy());
      client.on('close', () => upstream.destroy());
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head?.length) upstream.write(head);
      upstream.pipe(client); client.pipe(upstream);
    } catch {
      deny(502, 'Bad Gateway');
    }
  });
  server.on('clientError', (_e, s) => s.destroy());

  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address() as net.AddressInfo;
  return {
    server: `http://127.0.0.1:${address.port}`, username, password,
    close: () => new Promise<void>((resolve) => {
      for (const s of sockets) s.destroy();
      server.close(() => resolve());
      setTimeout(resolve, 1500).unref();
    }),
  };
}
