/**
 * GET /r/[token]/pdf: the report as an A4 PDF, for plans with PDF export.
 *
 * Renders this app's own print layout (/r/[token]?print=1) in headless Chromium and returns page.pdf().
 * Same token check as the page (unknown/expired -> the same 404). Only completed scans. Rate-limited per
 * client and per report, at most two renders at a time on this server, 30-second budget. The browser may
 * only talk to this server: every other request is aborted, so nothing leaves for third parties.
 */
import 'server-only';
import { chromium, type Browser } from 'playwright';
import { clientIpHash, jsonError } from '@/app/api/_lib/http';
import { BRAND } from '@/lib/brand';
import { rateLimit } from '@/server/rate-limit';
import { loadReportByToken } from '@/server/report/load';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TIMEOUT_MS = 30_000;
const MAX_CONCURRENT = 2;
let running = 0;

/** Where the renderer reaches this server. Loopback by default, never the public host from the request. */
function renderOrigin(): string {
  const configured = process.env.PDF_RENDER_ORIGIN?.replace(/\/+$/, '');
  return configured || `http://127.0.0.1:${process.env.PORT || '3000'}`;
}

const NOT_FOUND = 'This report link does not exist or has expired.';
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  const loaded = await loadReportByToken(token);
  if (!loaded) return jsonError(404, 'not_found', NOT_FOUND, headers);
  const { scan, capabilities, brand } = loaded.data;
  if (scan.status !== 'completed') return jsonError(409, 'not_ready', 'The report is not finished yet.', headers);
  if (!capabilities.pdfExport) {
    return jsonError(403, 'plan', 'PDF download is not part of this plan. Use "Print or save as PDF" in your browser instead.', headers);
  }

  const ip = clientIpHash(req);
  const [byClient, byReport] = await Promise.all([
    rateLimit(`pdf:ip:${ip}`, 6, 600),
    rateLimit(`pdf:scan:${scan.id}`, 12, 3600),
  ]);
  const limited = !byClient.ok ? byClient : !byReport.ok ? byReport : null;
  if (limited) {
    return jsonError(429, 'rate_limited', 'Too many PDF downloads in a short time. Please try again in a few minutes.', { ...headers, 'Retry-After': String(limited.retryAfterSec) });
  }
  if (running >= MAX_CONCURRENT) {
    return jsonError(503, 'busy', 'Another PDF is being prepared. Please try again in a few seconds.', { ...headers, 'Retry-After': '10' });
  }

  running++;
  let browser: Browser | null = null;
  const timer = new AbortController();
  const kill = setTimeout(() => timer.abort(), TIMEOUT_MS);
  try {
    const origin = renderOrigin();
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    browser = await chromium.launch({
      headless: true, chromiumSandbox: !isRoot,
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      args: ['--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--no-pings', '--dns-prefetch-disable'],
      timeout: 10_000,
    });
    timer.signal.addEventListener('abort', () => { void browser?.close().catch(() => {}); });
    const context = await browser.newContext({
      // The print layout is complete server HTML (evidence frames are computed on the server), so page scripts
      // stay off: faster, nothing animates mid-capture, and no dev-only client code runs in the renderer.
      viewport: { width: 1180, height: 1600 }, colorScheme: 'light', reducedMotion: 'reduce', serviceWorkers: 'block', javaScriptEnabled: false,
    });
    // Same-origin only: no fonts, analytics or images from anywhere else can be fetched while rendering.
    await context.route('**/*', (route) => (route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort('blockedbyclient')));
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT_MS);
    const res = await page.goto(`${origin}/r/${encodeURIComponent(token)}?print=1`, { waitUntil: 'load', timeout: 20_000 });
    if (!res || !res.ok()) throw new Error(`print page answered ${res?.status() ?? 'nothing'}`);
    // Every screenshot is in the print layout with loading="eager"; wait until they have decoded.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
    });
    const title = `${brand.mode === 'white-label' ? brand.name : BRAND.name} report: ${scan.hostname}`;
    const pdf = await page.pdf({
      format: 'A4', printBackground: true, preferCSSPageSize: true,
      margin: { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;padding:0 12mm;font:8px/1.2 sans-serif;color:#555;display:flex;justify-content:space-between"><span>${escapeHtml(title)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    });
    const date = (scan.finishedAt ?? scan.queuedAt).slice(0, 10);
    const file = `${slug(scan.hostname)}-report-${date}.pdf`;
    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${file}"`, 'Content-Length': String(pdf.byteLength) },
    });
  } catch (e) {
    console.error('[pdf] render failed', { scanId: scan.id, timedOut: timer.signal.aborted, error: e instanceof Error ? e.message.slice(0, 200) : 'unknown' });
    return jsonError(timer.signal.aborted ? 504 : 500, 'pdf_failed', 'The PDF could not be prepared. Use "Print or save as PDF" in your browser instead.', headers);
  } finally {
    clearTimeout(kill);
    running--;
    await browser?.close().catch(() => {});
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'website';
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
