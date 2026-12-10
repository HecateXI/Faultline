/**
 * Fixture websites server: one port per site on 127.0.0.1 (never on other interfaces), no dependencies.
 *
 *   pnpm fixtures                      # all sites (4101-4113) + helper servers (4120); Ctrl+C to stop
 *   pnpm fixtures --sites=clean-bakery,hostile
 *
 * Serves fixtures/sites/<name>/ statically (extensionless URLs map to .html, directories to index.html, unknown
 * paths to the site's 404.html with a real 404 status) plus the per-site dynamic routes in fixtures/routes.ts.
 *
 * Every non-GET request (and every hit on a "record" endpoint, whatever the method) is appended to
 * fixtures/.runtime/requests.log and kept in memory, so tests can prove that a scan never submitted a form:
 *   GET /__fixture/requests          → { site, port, requests: [...] }   (?all=1 adds the last 5,000 requests of any method)
 *   GET|POST /__fixture/reset        → clears this port's in-memory log
 * Scanners must be pointed at these only by tests; they are not linked from any page.
 *
 * Helper servers (routes.ts HELPER_SITES, e.g. 4120 "external-social") stand in for third-party websites the fixtures
 * link to (social networks that answer bots with 999/403). They are not scan targets and are not in the manifest.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIXTURE_HOST, FIXTURES_DIR, SITES_DIR, loadManifest } from './manifest';
import { HELPER_SITES, SITE_ROUTES, applyTemplate, type FixtureContext, type FixtureRoute, type FixtureSite } from './routes';

export type { FixtureSite } from './routes';

export const DEFAULT_LOG_FILE = path.join(FIXTURES_DIR, '.runtime', 'requests.log');
const MAX_BODY = 64 * 1024;
const MAX_ALL = 5000;

export interface LoggedRequest {
  at: string;
  site: string;
  port: number;
  method: string;
  /** Path + query string. */
  path: string;
  reason: 'non-GET' | 'recorded-endpoint';
  userAgent: string | null;
  contentType: string | null;
  bodyBytes: number;
  bodyPreview: string;
}

export interface SeenRequest { at: string; method: string; path: string; status: number | null }

export interface StartOptions {
  /** Only start these sites (names). Default: all sites in the manifest. */
  sites?: string[];
  /** Request log file; false disables file logging. Default fixtures/.runtime/requests.log. */
  logFile?: string | false;
  /** Print one line per non-GET request to stdout. */
  verbose?: boolean;
  /** Also start the helper servers (stand-ins for third-party sites). Default true. */
  helpers?: boolean;
}

export interface RunningFixtures {
  sites: FixtureSite[];
  /** Helper servers that were started (stand-ins for third-party sites; not scan targets). */
  helpers: FixtureSite[];
  stop(): Promise<void>;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json',
};
const TEMPLATED = new Set(['.html', '.js']);

class PortInUseError extends Error {}

function resolveStatic(root: string | null, pathname: string): string | null {
  if (!root) return null;
  let decoded: string;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (decoded.includes('\0')) return null;
  // Partials and dot-files are never served.
  if (decoded.split('/').some((seg) => seg.startsWith('_') || seg.startsWith('.'))) return null;
  const base = path.resolve(root, `.${decoded}`);
  if (base !== root && !base.startsWith(root + path.sep)) return null;
  const candidates = decoded.endsWith('/') ? [path.join(base, 'index.html')] : [base, `${base}.html`, path.join(base, 'index.html')];
  for (const c of candidates) {
    try { if (fs.statSync(c).isFile()) return c; } catch { /* try next */ }
  }
  return null;
}

function createSiteServer(site: FixtureSite, routes: FixtureRoute[], opts: Required<Pick<StartOptions, 'verbose'>> & { logFile: string | false }) {
  const logged: LoggedRequest[] = [];
  const seen: SeenRequest[] = [];
  const timers = new Set<{ timer: NodeJS.Timeout; resolve: () => void }>();
  let stopping = false;

  const record = (req: http.IncomingMessage, url: URL, reason: LoggedRequest['reason'], body: Buffer) => {
    const entry: LoggedRequest = {
      at: new Date().toISOString(), site: site.name, port: site.port, method: req.method ?? '?', path: url.pathname + url.search, reason,
      userAgent: req.headers['user-agent'] ?? null, contentType: req.headers['content-type'] ?? null,
      bodyBytes: body.length, bodyPreview: body.subarray(0, 500).toString('utf8'),
    };
    logged.push(entry);
    if (opts.verbose) console.log(`[fixtures] ${site.name}:${site.port} ${entry.method} ${entry.path} (${reason})`);
    if (opts.logFile) fs.appendFile(opts.logFile, `${JSON.stringify(entry)}\n`, () => undefined);
  };

  const readBody = (req: http.IncomingMessage) => new Promise<Buffer>((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => { if (size < MAX_BODY) { chunks.push(c); size += c.length; } });
    req.on('end', () => resolve(Buffer.concat(chunks).subarray(0, MAX_BODY)));
    req.on('error', () => resolve(Buffer.concat(chunks)));
    req.on('close', () => resolve(Buffer.concat(chunks)));
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', site.baseUrl);
    const method = (req.method ?? 'GET').toUpperCase();
    let clientGone = false;
    res.on('close', () => { clientGone = true; });
    res.setHeader('x-fixture-site', site.name);

    // Control endpoints (not logged, not part of the site).
    if (url.pathname === '/__fixture/requests') {
      const payload = { site: site.name, port: site.port, requests: logged, ...(url.searchParams.get('all') === '1' ? { all: seen } : {}) };
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(payload));
      return;
    }
    if (url.pathname === '/__fixture/reset') {
      logged.length = 0; seen.length = 0;
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, site: site.name, port: site.port }));
      return;
    }

    const seenEntry: SeenRequest = { at: new Date().toISOString(), method, path: url.pathname + url.search, status: null };
    seen.push(seenEntry);
    if (seen.length > MAX_ALL) seen.splice(0, seen.length - MAX_ALL);
    res.on('finish', () => { seenEntry.status = res.statusCode; });

    const body = method === 'GET' || method === 'HEAD' ? Buffer.alloc(0) : await readBody(req);
    const methodOk = (r: FixtureRoute) => !r.method || (typeof r.method === 'string' ? r.method === method : r.method.includes(method));
    const pathOk = (r: FixtureRoute) => (typeof r.path === 'string' ? r.path === url.pathname : r.path.test(url.pathname));
    const route = routes.find((r) => pathOk(r) && methodOk(r));

    if (method !== 'GET') record(req, url, 'non-GET', body);
    else if (route?.record) record(req, url, 'recorded-endpoint', body);

    const ctx: FixtureContext = {
      req, res, url, site, body,
      gone: () => clientGone || stopping || res.destroyed,
      send(status, payload, headers = {}) {
        if (ctx.gone() || res.headersSent) return;
        const buf = typeof payload === 'string' ? Buffer.from(payload) : payload;
        res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'content-length': String(buf.length), ...headers });
        res.end(buf);
      },
      html(status, html, headers = {}) {
        ctx.send(status, applyTemplate(html), { 'content-type': 'text/html; charset=utf-8', ...headers });
      },
      async file(relPath, status = 200) {
        const file = resolveStatic(site.root, `/${relPath.replace(/^\/+/, '')}`);
        if (!file) return false;
        const ext = path.extname(file).toLowerCase();
        let data: Buffer = await fs.promises.readFile(file);
        if (TEMPLATED.has(ext)) data = Buffer.from(applyTemplate(data.toString('utf8')));
        ctx.send(status, data, { 'content-type': TYPES[ext] ?? 'application/octet-stream' });
        return true;
      },
      redirect(status, location) {
        ctx.send(status, `Redirecting to ${location}\n`, { location });
      },
      delay(ms) {
        return new Promise<void>((resolve) => {
          const entry = { timer: setTimeout(() => { timers.delete(entry); resolve(); }, ms), resolve };
          timers.add(entry);
          res.once('close', () => { clearTimeout(entry.timer); timers.delete(entry); resolve(); });
        });
      },
    };

    try {
      if (route) { await route.handle(ctx); return; }
      if (method !== 'GET' && method !== 'HEAD') {
        ctx.send(405, 'Method Not Allowed\n', { allow: 'GET, HEAD' });
        return;
      }
      if (url.pathname === '/favicon.ico' && (await ctx.file('favicon.svg'))) return;
      if (await ctx.file(url.pathname)) return;
      if (!(await ctx.file('404.html', 404))) ctx.send(404, 'Not Found\n');
    } catch (e) {
      console.error(`[fixtures] ${site.name}: error handling ${method} ${url.pathname}:`, e);
      if (!res.headersSent) ctx.send(500, 'Fixture server error\n');
      else res.destroy();
    }
  });

  server.on('clientError', (_err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    else socket.destroy();
  });

  return {
    listen: () => new Promise<void>((resolve, reject) => {
      const onError = (e: NodeJS.ErrnoException) => {
        server.off('listening', onListening);
        if (e.code === 'EADDRINUSE') {
          reject(new PortInUseError(
            `Port ${site.port} (${site.name}) is already in use on ${FIXTURE_HOST}. Is "pnpm fixtures" already running in another terminal? ` +
            `Stop it, or find the process with: lsof -iTCP:${site.port} -sTCP:LISTEN`,
          ));
        } else reject(e);
      };
      const onListening = () => { server.off('error', onError); resolve(); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(site.port, FIXTURE_HOST);
    }),
    close: () => new Promise<void>((resolve) => {
      stopping = true;
      for (const t of timers) { clearTimeout(t.timer); t.resolve(); }
      timers.clear();
      if (!server.listening) { resolve(); return; }
      server.close(() => resolve());
      server.closeAllConnections();
    }),
  };
}

/** Start the fixture sites (all by default). Rejects with a clear message if a port is taken; nothing is left running then. */
export async function startFixtures(options: StartOptions = {}): Promise<RunningFixtures> {
  const manifest = loadManifest();
  const wanted = options.sites ? new Set(options.sites) : null;
  if (wanted) {
    const unknown = [...wanted].filter((n) => !manifest.sites.some((s) => s.name === n));
    if (unknown.length) throw new Error(`Unknown fixture site(s): ${unknown.join(', ')}`);
  }
  const logFile = options.logFile === undefined ? DEFAULT_LOG_FILE : options.logFile;
  if (logFile) fs.mkdirSync(path.dirname(logFile), { recursive: true });

  const sites: FixtureSite[] = manifest.sites
    .filter((s) => !wanted || wanted.has(s.name))
    .map((s) => ({ name: s.name, port: s.port, baseUrl: s.baseUrl, description: s.description, root: path.join(SITES_DIR, s.name) }));
  for (const s of sites) if (!s.root || !fs.existsSync(s.root)) throw new Error(`Fixture site directory missing: ${String(s.root)}`);

  const helpers: FixtureSite[] = options.helpers === false ? [] : HELPER_SITES.map((h) => ({ name: h.name, port: h.port, baseUrl: `http://${FIXTURE_HOST}:${h.port}`, description: h.description, root: null }));
  const serverOpts = { verbose: options.verbose ?? false, logFile };
  const servers = [
    ...sites.map((s) => createSiteServer(s, SITE_ROUTES[s.name] ?? [], serverOpts)),
    ...helpers.map((h) => createSiteServer(h, HELPER_SITES.find((x) => x.name === h.name)?.routes ?? [], serverOpts)),
  ];
  const results = await Promise.allSettled(servers.map((srv) => srv.listen()));
  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failures.length) {
    await Promise.all(servers.map((srv) => srv.close()));
    const messages = failures.map((f) => (f.reason instanceof Error ? f.reason.message : String(f.reason)));
    const err = new Error(messages.join('\n'));
    if (failures.every((f) => f.reason instanceof PortInUseError)) err.name = 'FixturePortInUse';
    throw err;
  }

  let stopped: Promise<void> | null = null;
  return {
    sites,
    helpers,
    stop: () => (stopped ??= Promise.all(servers.map((srv) => srv.close())).then(() => undefined)),
  };
}

/* ------------------------------------------------------------------ standalone */

const isMain = (() => {
  try { return !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; }
})();

if (isMain) {
  const arg = process.argv.find((a) => a.startsWith('--sites='));
  const sitesArg = arg ? arg.slice('--sites='.length).split(',').map((s) => s.trim()).filter(Boolean) : undefined;
  const started = Date.now();
  startFixtures({ sites: sitesArg, verbose: true }).then(
    (running) => {
      console.log(`Fixture sites ready in ${Date.now() - started} ms (bound to ${FIXTURE_HOST} only):`);
      for (const s of running.sites) console.log(`  ${s.baseUrl}/  ${s.name.padEnd(26)} ${s.description}`);
      for (const h of running.helpers) console.log(`  ${h.baseUrl}/  ${`(helper) ${h.name}`.padEnd(26)} ${h.description}`);
      console.log(`Non-GET requests are logged to ${path.relative(process.cwd(), DEFAULT_LOG_FILE)} and at <site>/__fixture/requests. Ctrl+C to stop.`);
      const shutdown = () => { console.log('\nStopping fixture sites…'); void running.stop().then(() => process.exit(0)); };
      process.once('SIGINT', shutdown);
      process.once('SIGTERM', shutdown);
    },
    (e: unknown) => {
      console.error(`Could not start the fixture sites:\n${e instanceof Error ? e.message : String(e)}`);
      process.exit(1);
    },
  );
}
