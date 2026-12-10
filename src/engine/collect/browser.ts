import { chromium, type Browser, type BrowserContext, type Page, type Request, type Response } from 'playwright';
import { BRAND } from '@/lib/brand';
import { ENGINE_VERSION, VIEWPORTS, type ConsoleEntry, type FailedRequest, type Viewport } from '../types';
import type { NetworkGuard } from '../safety/guard';
import { GUARD_BLOCK_HEADER, startGuardProxy, type GuardProxy } from '../safety/proxy';
import { pageInitScript } from './inpage';

const MAX_CONSOLE = 40;
const MAX_FAILED = 100;
const MAX_PAGE_ERRORS = 30;

/** Honest identification: a normal Chrome UA plus our bot token (SCANNER_USER_AGENT_SUFFIX). */
export function userAgentSuffix(): string {
  const raw = (process.env.SCANNER_USER_AGENT_SUFFIX ?? '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim().slice(0, 200);
  return raw || `${BRAND.botName}/${ENGINE_VERSION}`;
}

export function buildUserAgent(viewport: Viewport, chromeVersion: string): string {
  const major = (/^(\d+)/.exec(chromeVersion)?.[1]) ?? '130';
  const base = VIEWPORTS[viewport].isMobile
    ? `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36`
    : `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
  return `${base} ${userAgentSuffix()}`;
}

/** Everything one page (one URL in one viewport) emitted while we observed it. */
export class ViewRecorder {
  consoleErrors: ConsoleEntry[] = [];
  pageErrors: string[] = [];
  failedRequests: FailedRequest[] = [];
  /** Main-frame document requests in order (redirect hops and navigations the page starts itself). */
  mainFrameRequests: Request[] = [];
  /** Resolves when we refused a navigation of the main frame (e.g. a script submitting a form). */
  readonly mainNavigationBlocked: Promise<void>;
  private resolveMainBlocked!: () => void;
  private handled = new WeakSet<Request>();
  private seenFailures = new Set<string>();
  active = true;

  constructor(private readonly page: Page, private readonly guard: NetworkGuard) {
    this.mainNavigationBlocked = new Promise<void>((resolve) => { this.resolveMainBlocked = resolve; });
  }

  private origin(): string | null {
    try { return new URL(this.page.url()).origin; } catch { return null; }
  }

  private sameOrigin(url: string): boolean {
    try { return new URL(url).origin === this.origin(); } catch { return false; }
  }

  private pushFailure(entry: FailedRequest): void {
    if (!this.active || this.failedRequests.length >= MAX_FAILED) return;
    const key = `${entry.url}|${entry.status}|${entry.failure}`;
    if (this.seenFailures.has(key)) return;
    this.seenFailures.add(key);
    this.failedRequests.push(entry);
  }

  /** Did our route handler refuse this request (guard or passivity rule)? */
  isBlocked(req: Request): boolean {
    return this.blockedReasons.has(req);
  }

  blockedReason(req: Request): string | null {
    return this.blockedReasons.get(req) ?? null;
  }

  private blockedReasons = new WeakMap<Request, string>();

  blocked(req: Request, reason: string): void {
    this.handled.add(req);
    this.blockedReasons.set(req, reason);
    try { if (req.isNavigationRequest() && req.frame() === this.page.mainFrame()) this.resolveMainBlocked(); } catch { /* detached */ }
    let resourceType = 'other';
    try { resourceType = req.resourceType(); } catch { /* detached */ }
    this.pushFailure({ url: req.url().slice(0, 1000), resourceType, status: null, failure: `blocked: ${reason}`, sameOrigin: this.sameOrigin(req.url()), blockedByGuard: true });
  }

  blockedWebSocket(url: string, reason: string): void {
    this.pushFailure({ url: url.slice(0, 1000), resourceType: 'websocket', status: null, failure: `blocked: ${reason}`, sameOrigin: false, blockedByGuard: true });
  }

  onRequestFailed(req: Request): void {
    if (this.handled.has(req)) return;
    const failure = req.failure()?.errorText ?? 'failed';
    if (/ERR_ABORTED/.test(failure) && req.resourceType() !== 'document') return; // cancelled by the page itself (navigation, lazy image swap)
    let host = '';
    try { host = new URL(req.url()).hostname; } catch { /* ignore */ }
    const byGuard = /ERR_TUNNEL_CONNECTION_FAILED|ERR_BLOCKED_BY_CLIENT/.test(failure) && !!host && this.guard.wasBlockedHost(host);
    this.pushFailure({ url: req.url().slice(0, 1000), resourceType: req.resourceType(), status: null, failure, sameOrigin: this.sameOrigin(req.url()), ...(byGuard ? { blockedByGuard: true } : {}) });
  }

  onResponse(res: Response): void {
    const req = res.request();
    const status = res.status();
    const guardMark = res.headers()[GUARD_BLOCK_HEADER];
    if (req.isNavigationRequest() && req.frame() === this.page.mainFrame()) return; // the page itself: recorded as status
    if (guardMark) {
      this.handled.add(req);
      this.pushFailure({ url: res.url().slice(0, 1000), resourceType: req.resourceType(), status: null, failure: guardMark === 'dns' ? 'net::ERR_NAME_NOT_RESOLVED' : 'blocked: redirect to a forbidden address', sameOrigin: this.sameOrigin(res.url()), ...(guardMark === 'dns' ? {} : { blockedByGuard: true }) });
      return;
    }
    if (status >= 400) this.pushFailure({ url: res.url().slice(0, 1000), resourceType: req.resourceType(), status, failure: null, sameOrigin: this.sameOrigin(res.url()) });
  }

  onConsole(level: 'error' | 'warning', text: string, sourceUrl?: string): void {
    if (!this.active) return;
    if (/ERR_BLOCKED_BY_CLIENT|ERR_TUNNEL_CONNECTION_FAILED/.test(text)) return; // our own guard/passivity blocks, not the site's fault
    const errors = this.consoleErrors.filter((c) => c.level === 'error').length;
    const warnings = this.consoleErrors.length - errors;
    if (level === 'error' ? errors >= MAX_CONSOLE : warnings >= 15) return;
    this.consoleErrors.push({ level, text: text.slice(0, 500), ...(sourceUrl ? { sourceUrl: sourceUrl.slice(0, 500) } : {}) });
  }

  onPageError(message: string): void {
    if (this.active && this.pageErrors.length < MAX_PAGE_ERRORS) this.pageErrors.push(message.slice(0, 500));
  }
}

export interface ScanBrowser {
  browser: Browser;
  proxy: GuardProxy;
  contexts: Partial<Record<Viewport, BrowserContext>>;
  userAgents: Record<Viewport, string>;
  crashed: () => boolean;
  newPage(viewport: Viewport): Promise<{ page: Page; recorder: ViewRecorder }>;
  close(): Promise<void>;
}

const recorders = new WeakMap<Page, ViewRecorder>();

/**
 * Launch the scan browser. Network safety is layered:
 *  1. context.route('**\/*'): every request Playwright can intercept (documents, subresources, iframes) is
 *     checked by the guard; non-http(s) schemes and non-GET/HEAD navigations (form submissions) are aborted;
 *  2. page.routeWebSocket(): WebSocket URLs are checked the same way;
 *  3. the in-process egress proxy (Chromium's ONLY route to the network, loopback included) checks every
 *     connection again - this is what catches redirect hops, which route handlers never see in Chromium -
 *     and connects to the DNS answer the guard validated (pinned; no rebinding inside a scan).
 * Chromium flags keep WebRTC from opening UDP sockets that would bypass the proxy.
 */
export async function launchScanBrowser(guard: NetworkGuard, viewports: Viewport[]): Promise<ScanBrowser> {
  const proxy = await startGuardProxy(guard);
  let browser: Browser | null = null;
  try {
    // Chromium's sandbox cannot start as root. Production MUST run the worker as a non-root user inside an
    // isolated container with egress filtering (deny private, link-local and metadata ranges); --no-sandbox
    // is only acceptable here because this development container runs as uid 0.
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    browser = await chromium.launch({
      headless: true,
      chromiumSandbox: !isRoot,
      proxy: { server: proxy.server, username: proxy.username, password: proxy.password },
      args: [
        '--disable-dev-shm-usage',
        '--disable-quic',
        '--dns-prefetch-disable',
        '--no-pings',
        '--disable-sync',
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-domain-reliability',
        '--disable-features=MediaRouter,OptimizationHints,InterestFeedContentSuggestions,AutofillServerCommunication,Translate',
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        '--webrtc-ip-handling-policy=disable_non_proxied_udp',
      ],
    });
    const b = browser;
    let crashed = false;
    b.on('disconnected', () => { crashed = true; });
    const version = b.version();
    const userAgents = { desktop: buildUserAgent('desktop', version), mobile: buildUserAgent('mobile', version) };
    const contexts: Partial<Record<Viewport, BrowserContext>> = {};
    for (const vp of viewports) {
      const spec = VIEWPORTS[vp];
      // A fresh incognito context per viewport per scan: no storage is shared with any other scan.
      const ctx = await b.newContext({
        viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: spec.deviceScaleFactor, isMobile: spec.isMobile, hasTouch: spec.isMobile,
        userAgent: userAgents[vp], serviceWorkers: 'block', acceptDownloads: false, permissions: [], javaScriptEnabled: true,
        ignoreHTTPSErrors: false, bypassCSP: false, locale: 'en-US', colorScheme: 'light',
      });
      ctx.setDefaultTimeout(15_000);
      ctx.setDefaultNavigationTimeout(20_000);
      await ctx.addInitScript({ content: `(() => { const __name = (f) => f; (${pageInitScript.toString()})(); })();` });
      await ctx.route('**/*', async (route) => {
        const req = route.request();
        const url = req.url();
        let page: Page | null = null;
        try { page = req.frame().page(); } catch { /* service worker or detached frame */ }
        const rec = page ? recorders.get(page) : undefined;
        const block = async (reason: string) => {
          guard.noteBlocked(url, reason);
          rec?.blocked(req, reason);
          // A blocked NAVIGATION is answered with "204 No Content": browsers then stay on the current document,
          // whereas abort() would replace the page we are observing with Chromium's error page.
          if (req.isNavigationRequest()) await route.fulfill({ status: 204, body: '' }).catch(() => undefined);
          else await route.abort('blockedbyclient').catch(() => undefined);
        };
        let protocol = '';
        try { protocol = new URL(url).protocol; } catch { return block('invalid url'); }
        if (protocol === 'data:' || protocol === 'blob:') return route.continue().catch(() => undefined); // in-memory, no network
        if (protocol !== 'http:' && protocol !== 'https:') return block(`scheme ${protocol} not allowed`);
        const method = req.method().toUpperCase();
        if (req.isNavigationRequest() && method !== 'GET' && method !== 'HEAD') return block(`${method} navigation (form submission) not allowed in a passive scan`);
        const verdict = await guard.checkUrl(url);
        if (!verdict.ok) {
          if (verdict.dnsFailure) return route.abort('namenotresolved').catch(() => undefined);
          return block(verdict.reason);
        }
        return route.continue().catch(() => undefined);
      });
      ctx.on('page', (p) => {
        // Pages opened by a site (window.open) are closed at once; noopener popups are caught by page.on('popup').
        void p.opener().then((opener) => { if (opener && !p.isClosed()) return p.close(); }).catch(() => undefined);
      });
      contexts[vp] = ctx;
    }

    return {
      browser: b, proxy, contexts, userAgents, crashed: () => crashed,
      async newPage(viewport) {
        const ctx = contexts[viewport];
        if (!ctx) throw new Error(`no context for viewport ${viewport}`);
        const page = await ctx.newPage();
        const recorder = new ViewRecorder(page, guard);
        recorders.set(page, recorder);
        page.on('dialog', (d) => { void d.dismiss().catch(() => undefined); });
        page.on('popup', (p) => { void p.close().catch(() => undefined); });
        page.on('download', (d) => { void d.cancel().catch(() => undefined); });
        page.on('console', (m) => {
          const t = m.type();
          if (t === 'error' || t === 'warning') recorder.onConsole(t === 'error' ? 'error' : 'warning', m.text(), m.location()?.url || undefined);
        });
        page.on('pageerror', (e) => recorder.onPageError(`${e.name ? `${e.name}: ` : ''}${e.message}`));
        page.on('requestfailed', (r) => recorder.onRequestFailed(r));
        page.on('response', (r) => recorder.onResponse(r));
        page.on('request', (r) => {
          if (r.isNavigationRequest() && r.frame() === page.mainFrame() && recorder.mainFrameRequests.length < 30) recorder.mainFrameRequests.push(r);
        });
        await page.routeWebSocket(/.*/, async (ws) => {
          const verdict = await guard.checkUrl(ws.url());
          if (!verdict.ok) {
            if (!verdict.dnsFailure) guard.noteBlocked(ws.url(), verdict.reason);
            recorder.blockedWebSocket(ws.url(), verdict.reason);
            await ws.close({ code: 1008, reason: 'blocked' }).catch(() => undefined);
            return;
          }
          ws.connectToServer();
        });
        return { page, recorder };
      },
      async close() {
        await Promise.race([b.close().catch(() => undefined), new Promise((r) => setTimeout(r, 10_000).unref())]);
        await proxy.close();
      },
    };
  } catch (e) {
    if (browser) await browser.close().catch(() => undefined);
    await proxy.close();
    throw e;
  }
}
