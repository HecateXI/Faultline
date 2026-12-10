import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page, Response } from 'playwright';
import {
  VIEWPORTS, type A11yViolation, type ArtifactRef, type ArtifactSink, type FormRef, type ImageRef, type InteractiveRef, type LinkKind,
  type LinkRef, type PageSnapshot, type Viewport, type ViewSnapshot,
} from '../types';
import type { NetworkGuard } from '../safety/guard';
import { GUARD_BLOCK_HEADER, UPSTREAM_ERROR_MARK, chromiumNetError } from '../safety/proxy';
import { explainTunnelFailure, type ScanBrowser } from './browser';
import { detectBotProtection, extractFacts, findErrorTexts, parseJsonLdBlocks, toLines } from './extract';
import {
  challengeSignals, collectDom, installInpageLib, locateTexts, readTimings, runInPage, scrollThrough, testObstruction, waitForImages,
  type RawControl, type RawPageData, type RawTimings,
} from './inpage';
import { classifyPageType, detectEmbedProvider, inferControlPurpose, inferFormPurpose } from './vocab';

/*
 * Coordinates and scale (for the UI that draws highlights on screenshots):
 *  - InteractiveRef.rect, overflowCulprits[].rightEdgePx and ImageRef width/height are CSS px of the page as laid
 *    out in that viewport (VIEWPORTS[viewport]: desktop 1366 wide, mobile 390 wide), origin = top-left of the page.
 *  - Screenshots are captured at the viewport's deviceScaleFactor (desktop 1, mobile 2). ArtifactRef width/height
 *    are the real pixel size of the stored image, so scale = screenshot.width / view.width and a rect maps to
 *    image pixels as rect * scale. The full-page screenshot starts at page y = 0 and is cut at 6000 CSS px.
 *  - Element screenshots are crops of the viewport taken while the control was scrolled to the centre (the control
 *    plus up to 120 CSS px around it, clipped at the viewport edges); they are evidence images, not a coordinate frame.
 */
export const MAX_PAGE_TEXT = 20_000;
const MAX_SCREENSHOT_CSS_HEIGHT = 6000;
const MAX_CONTROLS = 80;
const MAX_OBSTRUCTION_TESTS = 24;
const MAX_ELEMENT_SHOTS_PER_VIEW = 4;
const ELEMENT_SHOT_MARGIN = 120;
const AXE_RULES = ['image-alt', 'input-image-alt', 'color-contrast', 'label', 'select-name', 'html-has-lang', 'html-lang-valid', 'document-title', 'link-name', 'button-name'];
/** Patterns strong enough to report even when the text could not be pinned to an element. */
const STRONG_ERROR_PATTERNS = new Set(['php_error', 'php_fatal', 'sql', 'database', 'stack_trace', 'asp_error', 'uncaught', 'http_404_server']);

export interface CaptureOptions {
  viewport: Viewport;
  url: string;
  /** First viewport of a page: also collect links, images, forms, facts. */
  pageLevel: boolean;
  isStart: boolean;
  runA11y: boolean;
  /** Absolute time (ms) by which this view must be finished. */
  deadline: number;
  artifacts: ArtifactSink;
  /** Shared, mutable artifact budget for the scan. */
  budget: { artifacts: number };
}

export interface ViewCapture {
  status: number | null;
  navError: string | null;
  finalUrl: string;
  redirectChain: string[];
  contentType: string | null;
  headers: Record<string, string>;
  raw: RawPageData | null;
  view: ViewSnapshot | null;
  /** Bot-protection interstitial detected (start page only). */
  challenge: string | null;
  /** Whether the page told robots not to follow its links (meta robots / X-Robots-Tag nofollow). */
  nofollow: boolean;
}

const clampMs = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/** Settle with `p`, or reject after `ms`: a page that hangs its main thread must never hang the scan. */
export function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms); }),
  ]).finally(() => clearTimeout(timer));
}

/** Short, stable navigation error text ("net::ERR_NAME_NOT_RESOLVED", "timeout: ..."). */
export function describeNavError(e: unknown): string {
  const msg = String((e as Error)?.message ?? e).split('\n')[0];
  const net = /net::ERR_[A-Z0-9_]+/.exec(msg);
  if (net) return net[0];
  if (/Timeout \d+ms exceeded|timed out/i.test(msg)) return 'timeout: the page did not finish loading in time';
  if (/Download is starting/i.test(msg)) return 'download: the address starts a file download instead of showing a page';
  if (/Target (page|closed)|browser has been closed|has been closed/i.test(msg)) return 'browser_closed: the page was closed before it loaded';
  return msg.slice(0, 200) || 'navigation failed';
}

let axeSource: string | null = null;
function loadAxe(): string {
  if (axeSource === null) {
    // Resolved from the project root (works the same under tsx/CJS, ESM and vitest).
    const req = createRequire(path.join(process.cwd(), 'package.json'));
    axeSource = readFileSync(req.resolve('axe-core/axe.min.js'), 'utf8');
  }
  return axeSource;
}

/** In-page: run the configured axe rules and summarise violations. */
export async function runAxe(arg: { rules: string[] }): Promise<Array<{ id: string; impact: string; help: string; helpUrl: string; nodeCount: number; sampleSelector: string; sampleHtml: string }> | null> {
  type AxeNode = { target?: unknown[]; html?: string };
  type AxeViolation = { id: string; impact?: string | null; help: string; helpUrl: string; nodes: AxeNode[] };
  const axe = (window as unknown as { axe?: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: AxeViolation[] }> } }).axe;
  if (!axe || typeof axe.run !== 'function') return null;
  const res = await axe.run(document, { runOnly: { type: 'rule', values: arg.rules }, resultTypes: ['violations'], elementRef: false, xpath: false, ancestry: false });
  return res.violations.map((v) => ({
    id: String(v.id), impact: String(v.impact ?? 'minor'), help: String(v.help ?? '').slice(0, 200), helpUrl: String(v.helpUrl ?? '').slice(0, 300),
    nodeCount: v.nodes.length, sampleSelector: String((v.nodes[0]?.target ?? [])[0] ?? '').slice(0, 300), sampleHtml: String(v.nodes[0]?.html ?? '').slice(0, 300),
  }));
}

const IMPACT_ORDER: Record<string, number> = { critical: 0, serious: 1, moderate: 2, minor: 3 };

/** Width/height in pixels of a PNG or JPEG buffer (so ArtifactRef reports what the image really is). */
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

async function putArtifact(opts: CaptureOptions, kind: 'screenshot' | 'element_screenshot', contentType: string, data: Buffer): Promise<ArtifactRef | undefined> {
  if (opts.budget.artifacts <= 0) return undefined;
  opts.budget.artifacts--;
  const size = imageSize(data);
  try {
    const ref = await opts.artifacts.put({ kind, contentType, data, ...(size ? { width: size.width, height: size.height } : {}) });
    const width = ref.width ?? size?.width; const height = ref.height ?? size?.height;
    return { id: ref.id, ...(width !== undefined ? { width } : {}), ...(height !== undefined ? { height } : {}) };
  } catch {
    return undefined; // storage refused it (size, count): the scan goes on without this picture
  }
}

function controlPriority(c: RawControl & { purpose: string; isPrimaryCta: boolean }): number {
  return (c.isPrimaryCta ? 100 : 0) + (c.purpose !== 'other' ? 50 : 0) + (c.inNav ? 10 : 0) + (c.deadHint ? 5 : 0) + (c.buttonLike ? 3 : 0);
}

/**
 * Open one URL in one viewport and observe it. Never clicks, types or submits; scrolling is the only
 * interaction. Every step is time-boxed; a failing step loses only its own data.
 */
export async function captureView(sb: ScanBrowser, guard: NetworkGuard, opts: CaptureOptions): Promise<ViewCapture> {
  const spec = VIEWPORTS[opts.viewport];
  const out: ViewCapture = { status: null, navError: null, finalUrl: opts.url, redirectChain: [], contentType: null, headers: {}, raw: null, view: null, challenge: null, nofollow: false };
  const remaining = () => opts.deadline - Date.now();
  const { page, recorder } = await sb.newPage(opts.viewport);
  try {
    let response: Response | null = null;
    try {
      // 'commit', then the load states of whatever document is current: waiting for 'domcontentloaded' inside
      // goto() would follow a navigation the page starts itself (e.g. a script submitting a form, which we
      // cancel) and hang until the timeout.
      response = await page.goto(opts.url, { waitUntil: 'commit', timeout: clampMs(remaining() - 4000, 3000, 20_000) });
    } catch (e) {
      out.navError = describeNavError(e);
    }

    if (response) {
      const chain: string[] = [];
      for (let r = response.request().redirectedFrom(); r && chain.length < 20; r = r.redirectedFrom()) chain.unshift(r.url());
      out.redirectChain = chain;
      out.headers = await response.allHeaders().catch(() => response!.headers());
      out.contentType = out.headers['content-type'] ?? null;
      out.finalUrl = response.url();
      const mark = out.headers[GUARD_BLOCK_HEADER];
      const ourBlock = recorder.blockedReason(response.request());
      if (ourBlock) out.navError = `blocked_by_guard: ${ourBlock}`;
      else if (mark && mark.startsWith(UPSTREAM_ERROR_MARK)) out.navError = chromiumNetError(mark.slice(UPSTREAM_ERROR_MARK.length));
      else if (mark === 'dns') out.navError = 'net::ERR_NAME_NOT_RESOLVED';
      else if (mark) out.navError = `blocked_by_guard: the page redirected to a forbidden address (${response.url().slice(0, 200)})`;
      else out.status = response.status();
    } else if (out.navError) {
      // Failed navigation: rebuild the redirect chain that started at our URL, and tell guard blocks apart
      // from real network errors (a blocked HTTPS hop surfaces as a tunnel failure).
      const rooted = recorder.mainFrameRequests.filter((r) => {
        let root = r;
        for (let i = 0; i < 20 && root.redirectedFrom(); i++) root = root.redirectedFrom()!;
        return root.url() === opts.url || root === recorder.mainFrameRequests[0];
      });
      const last = rooted[rooted.length - 1];
      if (last) {
        const chain: string[] = [];
        for (let r = last.redirectedFrom(); r && chain.length < 20; r = r.redirectedFrom()) chain.unshift(r.url());
        out.redirectChain = chain;
        out.finalUrl = last.url();
      }
      for (const hop of [...out.redirectChain, out.finalUrl]) {
        const v = await guard.checkUrl(hop);
        if ((!v.ok && !v.dnsFailure) || (guard.wasBlocked(hop) && /TUNNEL|BLOCKED/.test(out.navError))) {
          out.navError = `blocked_by_guard: the page redirected to a forbidden address (${hop.slice(0, 200)})`;
          break;
        }
      }
      // HTTPS host that is down: Chromium only says "tunnel failed"; the proxy knows the real reason.
      if (out.navError && !out.navError.startsWith('blocked_by_guard')) out.navError = explainTunnelFailure(guard, out.finalUrl, out.navError) ?? out.navError;
    }
    if (out.navError) return out;

    // If the page starts a navigation we refuse (a script submitting a form), Chromium stops loading the current
    // document and DOMContentLoaded never comes: read the document as the visitor sees it at that point.
    const loaded = await Promise.race([
      page.waitForLoadState('domcontentloaded', { timeout: clampMs(remaining() - 7000, 2000, 15_000) }).then(() => 'dcl' as const, () => 'timeout' as const),
      recorder.mainNavigationBlocked.then(() => 'self_navigation_blocked' as const),
    ]);
    if (loaded === 'timeout') {
      out.navError = 'timeout: the page did not finish loading in time';
      return out;
    }
    if (loaded === 'dcl') {
      await Promise.race([
        page.waitForLoadState('load', { timeout: clampMs(remaining() - 9000, 1, 10_000) }).catch(() => undefined),
        recorder.mainNavigationBlocked,
      ]);
      await Promise.race([
        page.waitForLoadState('networkidle', { timeout: clampMs(Math.min(2500, remaining() - 8000), 1, 2500) }).catch(() => undefined),
        recorder.mainNavigationBlocked,
      ]);
    } else {
      await new Promise((r) => setTimeout(r, 400));
    }

    // Client-side redirects (meta refresh, location.href) end up here; the landing address is validated too.
    const landed = page.url();
    if (/^https?:/i.test(landed) && landed !== out.finalUrl) {
      if (!out.redirectChain.includes(out.finalUrl)) out.redirectChain.push(out.finalUrl);
      out.finalUrl = landed;
    }
    const landing = await guard.checkUrl(out.finalUrl);
    if (!landing.ok && !landing.dnsFailure) {
      out.navError = `blocked_by_guard: the page moved to a forbidden address (${out.finalUrl.slice(0, 200)})`;
      out.status = null;
      return out;
    }
    const ct = (out.contentType ?? '').toLowerCase();
    if (ct && !/html|xml/.test(ct)) return out; // not a web page (PDF, image ...): status and type only
    if (/\bnofollow\b|\bnone\b/i.test(out.headers['x-robots-tag'] ?? '')) out.nofollow = true;

    const timings: RawTimings | null = await runInPage(page, readTimings, undefined, 3000).catch(() => null);
    if (remaining() > 6000) await runInPage(page, scrollThrough, { maxSteps: 14, stepDelayMs: 110, maxMs: Math.min(2500, remaining() - 5000) }, 6000).catch(() => undefined);
    if (remaining() > 5000) await runInPage(page, waitForImages, { maxMs: 1500 }, 3000).catch(() => undefined);
    const collectArgs = { pageLevel: opts.pageLevel, maxText: 60_000, maxLinks: 600, maxImages: 300, maxControls: 400, measureSmallText: spec.isMobile };
    let dom: Awaited<ReturnType<typeof collectDom>>;
    try {
      await runInPage(page, installInpageLib, undefined, 3000);
      dom = await runInPage(page, collectDom, collectArgs, 12_000);
    } catch (e) {
      // A late client-side navigation (meta refresh, script redirect) destroyed the document we were reading:
      // let the new one load and read that instead, once.
      if (!/Execution context was destroyed|navigation|Cannot find context|Target closed/i.test(String((e as Error)?.message))) throw e;
      await page.waitForLoadState('load', { timeout: clampMs(remaining() - 6000, 1, 5000) }).catch(() => undefined);
      const moved = page.url();
      if (/^https?:/i.test(moved) && moved !== out.finalUrl) {
        const v = await guard.checkUrl(moved);
        if (!v.ok && !v.dnsFailure) { out.navError = `blocked_by_guard: the page moved to a forbidden address (${moved.slice(0, 200)})`; out.status = null; return out; }
        if (!out.redirectChain.includes(out.finalUrl)) out.redirectChain.push(out.finalUrl);
        out.finalUrl = moved;
      }
      await runInPage(page, installInpageLib, undefined, 3000);
      dom = await runInPage(page, collectDom, collectArgs, 12_000);
    }
    if (opts.pageLevel) out.raw = dom.page;
    if (opts.pageLevel) {
      const robotsMeta = await page.locator('meta[name="robots" i]').first().getAttribute('content', { timeout: 500 }).catch(() => null);
      if (robotsMeta && /\bnofollow\b|\bnone\b/i.test(robotsMeta)) out.nofollow = true;
    }
    if (opts.isStart) {
      const sig = await runInPage(page, challengeSignals, undefined, 3000).catch(() => null);
      if (sig) out.challenge = detectBotProtection({ status: out.status, title: sig.title, text: sig.text, headers: out.headers, html: sig.html });
    }

    /* ---- interactive controls */
    const enriched = dom.view.controls.map((c) => {
      const purpose = inferControlPurpose({ text: c.text, href: c.href, ariaLabel: c.ariaLabel, title: c.title });
      const isPrimaryCta = purpose !== 'other' && purpose !== 'menu' && c.buttonLike && !c.inline && c.rect.width >= 40 && c.rect.height >= 24;
      return { ...c, purpose, isPrimaryCta };
    });
    const chosen = [...enriched].sort((a, b) => controlPriority(b) - controlPriority(a) || a.idx - b.idx).slice(0, MAX_CONTROLS).sort((a, b) => a.idx - b.idx);
    const interactive: InteractiveRef[] = [];
    const toTest = chosen.filter((c) => c.visible && !c.disabled && (c.purpose !== 'other' || c.isPrimaryCta))
      .sort((a, b) => controlPriority(b) - controlPriority(a) || a.idx - b.idx).slice(0, MAX_OBSTRUCTION_TESTS);
    const testSet = new Set(toTest.map((c) => c.idx));
    let shots = 0;
    const selectorCache = new Map<number, string>();
    // Selectors are computed lazily in page (cheap for ~80 controls).
    const selectors = await runInPage(page, (arg: { idx: number[] }) => {
      const lib = (window as unknown as { __flLib: { controls: Element[]; selector(el: Element): string } }).__flLib;
      return arg.idx.map((i) => (lib.controls[i] ? lib.selector(lib.controls[i]) : ''));
    }, { idx: chosen.map((c) => c.idx) }, 5000).catch(() => chosen.map(() => ''));
    chosen.forEach((c, i) => selectorCache.set(c.idx, selectors[i] ?? ''));

    for (const c of chosen) {
      let obstruction: InteractiveRef['obstruction'] = null;
      let elementScreenshot: ArtifactRef | undefined;
      if (testSet.has(c.idx) && remaining() > 4000) {
        const r = await runInPage(page, testObstruction, { idx: c.idx }, 2500).catch(() => null);
        if (r && r.obstructed && r.by) {
          obstruction = { bySelector: r.by.selector, byText: r.by.text, byPosition: r.by.position, coveredPoints: r.coveredPoints, testedPoints: r.testedPoints };
          if (shots < MAX_ELEMENT_SHOTS_PER_VIEW && remaining() > 3000) {
            const x = Math.max(0, r.viewportRect.x - ELEMENT_SHOT_MARGIN);
            const y = Math.max(0, r.viewportRect.y - ELEMENT_SHOT_MARGIN);
            const width = Math.min(r.viewportWidth - x, r.viewportRect.width + 2 * ELEMENT_SHOT_MARGIN);
            const height = Math.min(r.viewportHeight - y, r.viewportRect.height + 2 * ELEMENT_SHOT_MARGIN);
            if (width >= 4 && height >= 4) {
              // Viewport screenshot (clip is in viewport coordinates) taken while the control is scrolled into view.
              const buf = await page.screenshot({ type: 'png', clip: { x, y, width, height }, timeout: 5000, caret: 'hide' }).catch(() => null);
              if (buf) { elementScreenshot = await putArtifact(opts, 'element_screenshot', 'image/png', buf); if (elementScreenshot) shots++; }
            }
          }
        }
      }
      interactive.push({
        selector: selectorCache.get(c.idx) ?? '', tag: c.tag, role: c.role, text: c.text, href: c.href, rect: c.rect, visible: c.visible, disabled: c.disabled,
        purpose: c.purpose, isPrimaryCta: c.isPrimaryCta, smallTapTarget: !c.inline && (c.rect.width < 24 || c.rect.height < 24),
        obstruction, offscreenX: c.offscreenX, deadControlHint: c.deadHint, ...(elementScreenshot ? { elementScreenshot } : {}),
      });
    }
    await within(page.evaluate('window.scrollTo(0, 0)'), 2000, 'scroll to top').catch(() => undefined);

    /* ---- visible error text */
    const hits = findErrorTexts(toLines(dom.view.text), 12);
    const visibleErrorTexts: ViewSnapshot['visibleErrorTexts'] = [];
    if (hits.length) {
      const located = await runInPage(page, locateTexts, { snippets: hits.map((h) => h.text) }, 5000).catch(() => [] as Array<{ snippet: string; selector: string | null }>);
      hits.forEach((h, i) => {
        const sel = located[i]?.selector ?? null;
        if (sel) visibleErrorTexts.push({ text: h.text, selector: sel });
        else if (!located.length && STRONG_ERROR_PATTERNS.has(h.pattern)) visibleErrorTexts.push({ text: h.text, selector: 'body' });
      });
    }

    /* ---- full-page screenshot (height-capped, JPEG) */
    let screenshot: ArtifactRef | undefined;
    if (remaining() > 2500) {
      const cssHeight = Math.max(1, Math.min(dom.view.scrollHeight || spec.height, MAX_SCREENSHOT_CSS_HEIGHT));
      const buf = await page.screenshot({ type: 'jpeg', quality: 70, fullPage: true, clip: { x: 0, y: 0, width: spec.width, height: cssHeight }, timeout: clampMs(remaining() - 1000, 1000, 10_000), caret: 'hide' }).catch(() => null);
      if (buf) screenshot = await putArtifact(opts, 'screenshot', 'image/jpeg', buf);
    }

    /* ---- accessibility (desktop only, when enabled) */
    let a11y: A11yViolation[] | null = null;
    if (opts.runA11y && remaining() > 4000) {
      try {
        await within(page.evaluate(`${loadAxe()}\n;0`), clampMs(remaining() - 2000, 1000, 8000), 'accessibility library');
        const res = await runInPage(page, runAxe, { rules: AXE_RULES }, clampMs(remaining() - 1500, 2000, 15_000));
        if (res) {
          a11y = res
            .map((v) => ({ ...v, impact: (['minor', 'moderate', 'serious', 'critical'].includes(v.impact) ? v.impact : 'minor') as A11yViolation['impact'] }))
            .sort((a, b) => (IMPACT_ORDER[a.impact] ?? 4) - (IMPACT_ORDER[b.impact] ?? 4) || b.nodeCount - a.nodeCount)
            .slice(0, 10);
        }
      } catch { a11y = null; }
    }

    recorder.active = false;
    out.view = {
      viewport: opts.viewport, width: spec.width, height: spec.height,
      ...(screenshot ? { screenshot } : {}),
      timings: {
        ttfbMs: timings?.ttfbMs ?? null, domContentLoadedMs: timings?.domContentLoadedMs ?? null, loadMs: timings?.loadMs ?? null,
        lcpMs: timings?.lcpMs ?? null, cls: timings?.cls ?? null, transferBytes: timings?.transferBytes ?? null, requestCount: timings?.requestCount ?? 0,
      },
      consoleErrors: [...recorder.consoleErrors], pageErrors: [...recorder.pageErrors], failedRequests: [...recorder.failedRequests],
      horizontalOverflowPx: dom.view.horizontalOverflowPx, overflowCulprits: dom.view.overflowCulprits,
      interactive, visibleErrorTexts, a11y,
      ...(spec.isMobile && dom.view.smallTextRatio !== null ? { smallTextRatio: dom.view.smallTextRatio } : {}),
      hasViewportMeta: dom.view.hasViewportMeta,
    };
    return out;
  } catch (e) {
    // A step that must succeed (lib install / DOM collection) failed: keep what we know about the response.
    if (!out.navError && out.status === null) out.navError = describeNavError(e);
    return out;
  } finally {
    recorder.active = false;
    await Promise.race([page.close({ runBeforeUnload: false }).catch(() => undefined), new Promise((r) => setTimeout(r, 3000).unref())]);
  }
}

/* ======================================================================================= page assembly */

export interface SiteIdentity {
  isInternal(url: string): boolean;
  hostname: string;
}

export function classifyLink(rawHref: string | null, href: string, sameDocument: boolean): LinkKind {
  if (rawHref === null) return 'empty';
  const raw = rawHref.trim();
  if (raw === '' || raw === '#') return 'empty';
  if (/^javascript:/i.test(raw)) return 'javascript';
  if (/^mailto:/i.test(raw)) return 'mailto';
  if (/^tel:/i.test(raw)) return 'tel';
  if (sameDocument) return 'anchor';
  if (/^https?:\/\//i.test(href)) return 'http';
  return 'other';
}

export function buildPageSnapshot(input: {
  url: string; depth: number; discoveredFrom: string | null; capture: ViewCapture; site: SiteIdentity;
  /** Calling code learned from earlier pages of the same site (phone normalisation). */
  callingCodeHint?: string | null;
}): PageSnapshot {
  const { capture, site } = input;
  const raw = capture.raw;
  const base: PageSnapshot = {
    url: input.url, finalUrl: capture.finalUrl, depth: input.depth, discoveredFrom: input.discoveredFrom,
    status: capture.status, navError: capture.navError, redirectChain: capture.redirectChain, contentType: capture.contentType,
    title: '', lang: null, metaDescription: null, pageType: 'other', text: '', links: [], images: [], forms: [], jsonLd: [],
    facts: { phones: [], emails: [], addresses: [], openingHours: [], prices: [], copyrightYears: [], socialLinks: [], businessNames: [] },
    views: {},
  };
  const hinted = classifyPageType(capture.finalUrl || input.url, { title: raw?.title, h1: raw?.h1 ?? undefined });
  base.pageType = input.depth === 0 && hinted === 'other' ? 'home' : hinted;
  if (!raw) return base;

  const links: LinkRef[] = raw.links.map((l) => {
    const kind = classifyLink(l.rawHref, l.href, l.sameDocument);
    return {
      rawHref: l.rawHref, href: kind === 'http' ? l.href : (l.rawHref ?? ''), kind, text: l.text,
      internal: kind === 'http' ? site.isInternal(l.href) : kind === 'anchor', inNav: l.inNav, selector: l.selector, nofollow: l.nofollow,
      ...(kind === 'anchor' && l.anchorTargetExists !== undefined ? { anchorTargetExists: l.anchorTargetExists } : {}),
    };
  });
  const images: ImageRef[] = raw.images.map((i) => ({ src: i.src, alt: i.alt, selector: i.selector, loaded: i.loaded, visible: i.visible, width: i.width, height: i.height }));
  const forms: FormRef[] = raw.forms.map((f) => ({
    selector: f.selector, action: f.action, method: f.method,
    purpose: inferFormPurpose({ fields: f.fields.map((x) => ({ name: x.name, type: x.type, label: x.label ?? x.placeholder })), submitText: f.submitText, heading: f.heading, action: f.action, idClass: f.idClass, role: f.role }),
    fields: f.fields.map((x) => ({ name: x.name, type: x.type, label: x.label, required: x.required })),
    hasSubmitControl: f.hasSubmitControl, submitText: f.submitText,
  }));
  for (const frame of raw.iframes) {
    const provider = detectEmbedProvider(frame.src);
    if (!provider) continue;
    forms.push({ selector: frame.selector, action: frame.src.slice(0, 500), method: 'get', purpose: provider.purpose, fields: [], hasSubmitControl: false, submitText: null, embeddedProvider: provider.name });
  }
  const jsonLd = parseJsonLdBlocks(raw.jsonLd);
  let hostname: string | null = null;
  try { hostname = new URL(capture.finalUrl || input.url).hostname; } catch { /* keep null */ }
  const facts = extractFacts({
    text: raw.text, hostname, lang: raw.lang,
    links: links.map((l) => ({ href: l.href, rawHref: l.rawHref, text: l.text, selector: l.selector })),
    jsonLd, ogSiteName: raw.ogSiteName, addressElements: raw.addressElements, priceBlocks: raw.priceBlocks,
    callingCodeHint: input.callingCodeHint ?? null,
  });
  const text = raw.text.replace(/\s+/g, ' ').trim();
  return {
    ...base,
    title: raw.title, lang: raw.lang, metaDescription: raw.metaDescription,
    text: text.length > MAX_PAGE_TEXT ? text.slice(0, MAX_PAGE_TEXT) : text,
    links, images, forms, jsonLd, facts,
  };
}

/** Used by tests: keep `page` imports type-only friendly. */
export type { Page };
