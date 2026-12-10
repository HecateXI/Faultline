/**
 * Code that runs INSIDE the scanned page.
 *
 * Every exported function except runInPage() is serialised with Function.prototype.toString() and
 * evaluated in the page, so it must not reference anything outside its own body (no imports, no
 * module-level helpers or constants). Shared helpers live on window.__flLib, installed by
 * installInpageLib(). Values returned to Node are plain JSON and are treated as untrusted input there.
 *
 * Note: this runs in the page's main world, so a hostile page can tamper with what we read (prototype
 * overrides). That only distorts its own report; nothing returned here is executed or rendered as HTML.
 */
import type { Frame, Page } from 'playwright';

/** Evaluate an in-page function with a JSON argument, with a hard timeout (pages can hang their main thread). */
export async function runInPage<A, R>(target: Page | Frame, fn: (arg: A) => R | Promise<R>, arg: A, timeoutMs: number): Promise<R> {
  // `__name` shim: tsx/esbuild (keepNames) wraps nested functions in __name(); define it lexically so the
  // serialised source runs unchanged in the page without touching page globals.
  const source = `(async () => { const __name = (f) => f; return await (${fn.toString()})(${JSON.stringify(arg) ?? 'undefined'}); })()`;
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      target.evaluate(source) as Promise<R>,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`in-page script timed out after ${timeoutMs} ms`)), timeoutMs); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ======================================================================================= init script */

/**
 * Installed with context.addInitScript() so it runs in every frame before the site's own scripts:
 *  - LCP and CLS observers (read BEFORE we scroll, since programmatic scrolling would inflate both);
 *  - a larger resource-timing buffer (transfer size of the page);
 *  - a registry of nodes that received click/key/pointer listeners, so "this button does nothing" is
 *    only suggested when no action is detectably attached.
 */
export function pageInitScript(): void {
  try {
    const w = window as unknown as Record<string, unknown>;
    if (w.__flInit) return;
    Object.defineProperty(w, '__flInit', { value: true });
    const perf = { lcp: null as number | null, cls: 0 };
    Object.defineProperty(w, '__flPerf', { value: perf });
    try { performance.setResourceTimingBufferSize(3000); } catch { /* old engine */ }
    try {
      new PerformanceObserver((list) => { for (const e of list.getEntries()) perf.lcp = e.startTime; })
        .observe({ type: 'largest-contentful-paint', buffered: true });
    } catch { /* unsupported */ }
    try {
      // CLS = largest session window (gap < 1 s, window < 5 s), as defined by web-vitals.
      let current = 0; let windowStart = 0; let last = 0;
      new PerformanceObserver((list) => {
        for (const raw of list.getEntries()) {
          const e = raw as PerformanceEntry & { value: number; hadRecentInput: boolean };
          if (e.hadRecentInput) continue;
          if (current > 0 && e.startTime - last < 1000 && e.startTime - windowStart < 5000) current += e.value;
          else { current = e.value; windowStart = e.startTime; }
          last = e.startTime;
          if (current > perf.cls) perf.cls = current;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* unsupported */ }
    const types = new Set(['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown', 'keyup']);
    const marked = new WeakSet<object>();
    const proto = EventTarget.prototype;
    const original = proto.addEventListener;
    const wrapped = function addEventListener(this: EventTarget, type: string, listener: unknown, options?: unknown) {
      try { if (listener && types.has(String(type))) marked.add(this); } catch { /* ignore */ }
      return (original as (...a: unknown[]) => void).call(this, type, listener, options);
    };
    try { Object.defineProperty(wrapped, 'toString', { value: () => 'function addEventListener() { [native code] }' }); } catch { /* ignore */ }
    proto.addEventListener = wrapped as typeof proto.addEventListener;
    Object.defineProperty(w, '__flHasListener', { value: (t: object) => marked.has(t) });
  } catch { /* never break the page */ }
}

/* ======================================================================================= shared lib */

export interface InpageLib {
  selector(el: Element): string;
  visible(el: Element): boolean;
  label(el: Element, max?: number): string;
  composedContains(outer: Node, inner: Node): boolean;
  hasAction(el: Element): boolean;
  fromPoint(x: number, y: number): Element | null;
  controls: Element[];
}

export function installInpageLib(): boolean {
  const w = window as unknown as { __flLib?: InpageLib; __flHasListener?: (t: object) => boolean };
  const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
  const esc = (s: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`));
  const idOk = (id: string) => id.length > 0 && id.length < 80 && !/\s/.test(id) && !/^[0-9]/.test(id) && !/\d{5,}|[a-f0-9]{12,}|^(ember|react|radix|headlessui|mui|:r)/i.test(id);

  function selector(el: Element): string {
    const root = el.getRootNode() as Document | ShadowRoot;
    const scope: ParentNode = root && 'querySelectorAll' in root ? root : document;
    const unique = (sel: string) => { try { const all = scope.querySelectorAll(sel); return all.length === 1 && all[0] === el; } catch { return false; } };
    if (el.id && idOk(el.id) && unique(`#${esc(el.id)}`)) return `#${esc(el.id)}`;
    const parts: string[] = [];
    let cur: Element | null = el;
    for (let depth = 0; cur && depth < 25; depth++) {
      const tag = cur.tagName.toLowerCase();
      if (cur !== el && cur.id && idOk(cur.id) && unique(`#${esc(cur.id)}`)) { parts.unshift(`#${esc(cur.id)}`); break; }
      if (tag === 'html' || tag === 'body' || tag === 'head') { parts.unshift(tag); break; }
      const parent: Element | null = cur.parentElement;
      let part = tag;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(part);
      const candidate = parts.join(' > ');
      if (parts.length >= 2 && unique(candidate)) return candidate;
      cur = parent;
    }
    return parts.join(' > ');
  }

  function visible(el: Element): boolean {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const anyEl = el as Element & { checkVisibility?: (o: Record<string, boolean>) => boolean };
    if (typeof anyEl.checkVisibility === 'function') {
      if (!anyEl.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) return false;
    } else {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || Number(cs.opacity) === 0) return false;
    }
    // Clipped to nothing (screen-reader-only patterns).
    const cs = getComputedStyle(el);
    if (cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath === 'inset(50%)') return false;
    return true;
  }

  function label(el: Element, max = 120): string {
    const h = el as HTMLElement;
    let t = '';
    if (el instanceof HTMLInputElement) t = el.value || el.getAttribute('aria-label') || '';
    else t = h.innerText || el.textContent || '';
    t = collapse(t);
    if (!t) t = collapse(el.getAttribute('aria-label') || '');
    if (!t) {
      const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      t = collapse(ids.map((id) => document.getElementById(id)?.textContent || '').join(' '));
    }
    if (!t) t = collapse(el.getAttribute('title') || '');
    if (!t) { const img = el.querySelector('img[alt]'); if (img) t = collapse(img.getAttribute('alt') || ''); }
    if (!t) { const svgTitle = el.querySelector('svg title'); if (svgTitle) t = collapse(svgTitle.textContent || ''); }
    return t.slice(0, max);
  }

  function composedParent(n: Node): Node | null {
    if (n.parentNode) return n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode;
    return null;
  }
  function composedContains(outer: Node, inner: Node): boolean {
    for (let n: Node | null = inner; n; n = composedParent(n)) if (n === outer) return true;
    return false;
  }

  /** A click/key/pointer listener, onclick handler or toggle attribute on the element or an ancestor below <body>. */
  function hasAction(el: Element): boolean {
    const has = w.__flHasListener;
    for (let n: Node | null = el; n; n = composedParent(n)) {
      if (!(n instanceof Element)) break;
      const tag = n.tagName.toLowerCase();
      if (tag === 'body' || tag === 'html') break;
      if (has && has(n)) return true;
      if (typeof (n as HTMLElement).onclick === 'function' || n.hasAttribute('onclick') || n.hasAttribute('onmousedown') || n.hasAttribute('onpointerdown') || n.hasAttribute('ontouchstart')) return true;
      if (n === el && Array.from(n.attributes).some((a) => /^(data-(bs-)?toggle|data-(bs-)?target|data-action|data-modal|data-popup|data-fancybox|data-lightbox|aria-controls|aria-haspopup|x-on:click|@click|v-on:click|ng-click|hx-(get|post)|wire:click)$/i.test(a.name))) return true;
      if (n === el && n.getAttribute('aria-expanded') !== null) return true;
    }
    return false;
  }

  function fromPoint(x: number, y: number): Element | null {
    let top = document.elementFromPoint(x, y);
    for (let i = 0; top && top.shadowRoot && i < 10; i++) {
      const inner = top.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === top) break;
      top = inner;
    }
    return top;
  }

  const lib: InpageLib = { selector, visible, label, composedContains, hasAction, fromPoint, controls: [] };
  Object.defineProperty(window, '__flLib', { value: lib, configurable: true, writable: true, enumerable: false });
  return true;
}

/* ======================================================================================= page actions */

/** Scroll down once (to trigger lazy-loading), then back to the top. Bounded in steps and time. */
export async function scrollThrough(arg: { maxSteps: number; stepDelayMs: number; maxMs: number }): Promise<{ steps: number; height: number }> {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const started = Date.now();
  const se = document.scrollingElement || document.documentElement;
  let steps = 0;
  const step = Math.max(200, Math.floor(window.innerHeight * 0.85));
  for (let y = step; steps < arg.maxSteps && Date.now() - started < arg.maxMs; y += step) {
    window.scrollTo(0, y);
    steps++;
    await sleep(arg.stepDelayMs);
    if (y >= se.scrollHeight - window.innerHeight) break;
  }
  await sleep(Math.min(400, arg.stepDelayMs * 3));
  window.scrollTo(0, 0);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { steps, height: se.scrollHeight };
}

/** Give visible, still-loading images a moment to finish (avoids reporting slow images as broken). */
export async function waitForImages(arg: { maxMs: number }): Promise<number> {
  const pending = Array.from(document.images).filter((img) => !img.complete && (img.currentSrc || img.getAttribute('src')));
  if (!pending.length) return 0;
  await Promise.race([
    Promise.all(pending.map((img) => new Promise<void>((resolve) => { img.addEventListener('load', () => resolve(), { once: true }); img.addEventListener('error', () => resolve(), { once: true }); }))),
    new Promise((r) => setTimeout(r, arg.maxMs)),
  ]);
  return pending.length;
}

export interface RawTimings {
  ttfbMs: number | null; domContentLoadedMs: number | null; loadMs: number | null; lcpMs: number | null; cls: number | null;
  transferBytes: number | null; requestCount: number;
}

export function readTimings(): RawTimings {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  const perf = (window as unknown as { __flPerf?: { lcp: number | null; cls: number } }).__flPerf;
  const pos = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : null);
  // Cross-origin resources without Timing-Allow-Origin report transferSize 0, so this is a lower bound.
  let bytes = nav ? nav.transferSize || nav.encodedBodySize || 0 : 0;
  for (const r of resources) bytes += r.transferSize || r.encodedBodySize || 0;
  return {
    ttfbMs: nav ? pos(nav.responseStart - nav.startTime) : null,
    domContentLoadedMs: nav ? pos(nav.domContentLoadedEventEnd) : null,
    loadMs: nav ? pos(nav.loadEventEnd) : null,
    lcpMs: perf && perf.lcp !== null ? Math.round(perf.lcp) : null,
    cls: perf ? Math.round(perf.cls * 1000) / 1000 : null,
    transferBytes: nav || resources.length ? bytes : null,
    requestCount: (nav ? 1 : 0) + resources.length,
  };
}

/* ======================================================================================= DOM collection */

export interface RawLink { rawHref: string | null; href: string; text: string; inNav: boolean; selector: string; nofollow: boolean; sameDocument: boolean; anchorTargetExists?: boolean }
export interface RawImage { src: string; alt: string | null; selector: string; loaded: boolean; visible: boolean; width: number; height: number }
export interface RawForm {
  selector: string; action: string | null; method: string; role: string | null; idClass: string; heading: string | null;
  fields: Array<{ name: string | null; type: string; label: string | null; placeholder: string | null; required: boolean }>;
  hasSubmitControl: boolean; submitText: string | null;
}
export interface RawControl {
  idx: number; tag: string; role: string | null; text: string; href: string | null; ariaLabel: string | null; title: string | null;
  rect: { x: number; y: number; width: number; height: number }; visible: boolean; disabled: boolean;
  buttonLike: boolean; inNav: boolean; inline: boolean; deadHint: boolean; offscreenX: boolean; fontSize: number;
}
export interface RawPageData {
  url: string; title: string; lang: string | null; metaDescription: string | null; ogSiteName: string | null; h1: string | null;
  text: string; links: RawLink[]; images: RawImage[]; forms: RawForm[];
  iframes: Array<{ src: string; selector: string; title: string | null; visible: boolean }>;
  jsonLd: string[]; addressElements: Array<{ text: string; selector: string }>; priceBlocks: Array<{ text: string; heading: string | null; label?: string }>;
}
export interface RawViewData {
  viewportWidth: number; viewportHeight: number; scrollHeight: number;
  horizontalOverflowPx: number; overflowCulprits: Array<{ selector: string; rightEdgePx: number }>;
  hasViewportMeta: boolean; smallTextRatio: number | null; text: string; controls: RawControl[];
}

export function collectDom(arg: { pageLevel: boolean; maxText: number; maxLinks: number; maxImages: number; maxControls: number; measureSmallText: boolean }): { page: RawPageData | null; view: RawViewData } {
  const lib = (window as unknown as { __flLib: InpageLib }).__flLib;
  const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
  const body = document.body;
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = window.innerHeight;
  const sx = window.scrollX; const sy = window.scrollY;
  const rawText = body ? (body.innerText || '') : '';
  const text = rawText.length > arg.maxText ? rawText.slice(0, arg.maxText) : rawText;
  const NAV = 'nav, header, footer, [role="navigation"], [role="banner"], [role="contentinfo"]';
  // Everything returned crosses into the scanner process: a hostile page can build absurd attributes with a few
  // lines of script, so URLs longer than this are skipped (never truncated into a different URL) and free text is cut.
  const MAX_URL = 2048;
  const cut = (v: string | null, n: number): string | null => (v === null ? null : v.length > n ? v.slice(0, n) : v);

  /* ---------- view-level: overflow */
  const se = document.scrollingElement || document.documentElement;
  // documentElement.scrollWidth - viewport width. On phones Chromium widens the layout viewport to the content
  // and the visitor pans sideways, so scrollLeft stays 0 there: measure widths, not scrolling. Overflow that the
  // page clips at the root (overflow-x: hidden/clip on html, or on body propagated to the viewport) cannot be
  // reached by a visitor and is not counted.
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = body ? getComputedStyle(body) : null;
  const clipsRoot = (o: string) => o === 'hidden' || o === 'clip';
  const viewportClips = clipsRoot(rootStyle.overflowX) || (rootStyle.overflowX === 'visible' && !!bodyStyle && clipsRoot(bodyStyle.overflowX));
  const prevLeft = se.scrollLeft;
  se.scrollLeft = 1e6;
  const reachable = se.scrollLeft; // desktop: how far a visitor can actually scroll sideways
  se.scrollLeft = prevLeft;
  const widthOverflow = Math.max(0, document.documentElement.scrollWidth - vw);
  const horizontalOverflowPx = Math.round(Math.max(viewportClips ? 0 : widthOverflow, reachable, 0));
  const culprits: Array<{ selector: string; rightEdgePx: number }> = [];
  if (horizontalOverflowPx > 0) {
    const clipsX = (el: Element) => { const o = getComputedStyle(el).overflowX; return o === 'hidden' || o === 'clip' || o === 'auto' || o === 'scroll'; };
    const all = body ? Array.from(body.querySelectorAll('*')).slice(0, 6000) : [];
    const over = new Set<Element>();
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right + sx > vw + 1) over.add(el);
    }
    for (const el of over) {
      const parent = el.parentElement;
      if (parent && over.has(parent)) continue; // keep the outermost element that sticks out
      let clipped = false;
      for (let a = el.parentElement; a && a !== body && a !== document.documentElement; a = a.parentElement) { if (clipsX(a)) { clipped = true; break; } }
      if (clipped) continue;
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed' && !lib.visible(el)) continue;
      // A fixed bar with left:0/right:0 stretches to the layout viewport, which the real culprit widened: a
      // symptom, not a cause. Only fixed/sticky elements that span the whole scroll width are skipped.
      const er = el.getBoundingClientRect();
      if ((pos === 'fixed' || pos === 'sticky') && er.left <= 1 && er.right + sx >= document.documentElement.scrollWidth - 2) continue;
      culprits.push({ selector: lib.selector(el), rightEdgePx: Math.round(er.right + sx) });
    }
    culprits.sort((a, b) => b.rightEdgePx - a.rightEdgePx);
    culprits.splice(5);
  }

  const vmeta = document.querySelector('meta[name="viewport" i]');
  const hasViewportMeta = !!vmeta && /width\s*=\s*device-width|initial-scale/i.test(vmeta.getAttribute('content') || '');

  /* ---------- view-level: small text share (characters of visible text under 12 CSS px) */
  let smallTextRatio: number | null = null;
  if (arg.measureSmallText && body) {
    let total = 0; let small = 0; let nodes = 0;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const sizeCache = new Map<Element, number>();
    for (let n = walker.nextNode(); n && nodes < 8000; n = walker.nextNode()) {
      const t = (n.nodeValue || '').trim();
      if (!t) continue;
      const parent = n.parentElement;
      if (!parent || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG)$/i.test(parent.tagName)) continue;
      nodes++;
      let size = sizeCache.get(parent);
      if (size === undefined) {
        size = lib.visible(parent) ? parseFloat(getComputedStyle(parent).fontSize) || 16 : -1;
        sizeCache.set(parent, size);
      }
      if (size < 0) continue;
      total += t.length;
      if (size < 12) small += t.length;
    }
    smallTextRatio = total > 0 ? Math.round((small / total) * 1000) / 1000 : null;
  }

  /* ---------- view-level: interactive controls */
  const candidates = Array.from(document.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"]'));
  const controls: RawControl[] = [];
  lib.controls = [];
  for (const el of candidates) {
    if (controls.length >= arg.maxControls) break;
    const vis = lib.visible(el);
    if (!vis) continue;
    const r = el.getBoundingClientRect();
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role');
    const rawHref = tag === 'a' ? el.getAttribute('href') : null;
    if (rawHref !== null && rawHref.length > MAX_URL) continue;
    const hrefTrim = rawHref === null ? null : rawHref.trim();
    let href: string | null = null;
    if (hrefTrim !== null) href = hrefTrim === '' || hrefTrim.startsWith('#') || /^javascript:/i.test(hrefTrim) ? hrefTrim : (el as HTMLAnchorElement).href;
    if (href !== null && href.length > MAX_URL) continue;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    const hasBg = !!bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg);
    const hasBorder = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && parseFloat(cs.borderRadius || '0') > 0;
    const cls = typeof el.className === 'string' ? el.className : '';
    const buttonLike = tag === 'button' || tag === 'input' || role === 'button' || hasBg || hasBorder || /\b(btn|button|cta)\b/i.test(cls);
    let inline = false;
    if (tag === 'a' && cs.display === 'inline') {
      const block = el.parentElement?.closest('p, li, td, dd, span, div');
      const own = collapse((el as HTMLElement).innerText || '').length;
      if (block && collapse((block as HTMLElement).innerText || '').length > own + 20) inline = true;
    }
    const inForm = !!el.closest('form') || !!(el as HTMLButtonElement).form;
    const action = lib.hasAction(el);
    let deadHint = false;
    if (tag === 'a') {
      const h = hrefTrim;
      deadHint = (h === null || h === '' || h === '#' || /^javascript:\s*(void\s*\(?\s*0?\s*\)?\s*;?|;?)\s*$/i.test(h)) && !action;
    } else if (tag === 'button') {
      const type = (el.getAttribute('type') || 'submit').toLowerCase();
      deadHint = !inForm && !action && type !== 'reset';
    } else if (tag === 'input') {
      deadHint = !inForm && !action;
    } else if (role === 'button') {
      deadHint = !action && !el.closest('a[href], button, label, summary');
    }
    const disabled = (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true';
    lib.controls.push(el);
    controls.push({
      idx: lib.controls.length - 1, tag, role, text: lib.label(el, 120), href,
      ariaLabel: cut(el.getAttribute('aria-label'), 300), title: cut(el.getAttribute('title'), 300),
      rect: { x: Math.round(r.left + sx), y: Math.round(r.top + sy), width: Math.round(r.width), height: Math.round(r.height) },
      visible: vis, disabled, buttonLike, inNav: !!el.closest(NAV), inline, deadHint,
      offscreenX: r.right > vw + 1 || r.left < -1, fontSize: parseFloat(cs.fontSize) || 0,
    });
  }

  const view: RawViewData = {
    viewportWidth: vw, viewportHeight: vh, scrollHeight: se.scrollHeight, horizontalOverflowPx, overflowCulprits: culprits,
    hasViewportMeta, smallTextRatio, text, controls,
  };
  if (!arg.pageLevel) return { page: null, view };

  /* ---------- page-level: meta */
  const meta = (sel: string) => { const m = document.querySelector(sel); const c = m ? m.getAttribute('content') : null; return c ? collapse(c).slice(0, 300) : null; };
  const h1el = document.querySelector('h1');

  /* ---------- page-level: links */
  const links: RawLink[] = [];
  const here = location.href.split('#')[0];
  for (const a of Array.from(document.querySelectorAll('a')).slice(0, arg.maxLinks)) {
    const rawHref = a.getAttribute('href');
    if (rawHref !== null && rawHref.length > MAX_URL) continue;
    const resolved = rawHref !== null ? a.href : '';
    if (resolved.length > MAX_URL) continue;
    let sameDocument = false; let anchorTargetExists: boolean | undefined;
    if (rawHref !== null && rawHref.trim() !== '#' && a.hash && resolved.split('#')[0] === here) {
      sameDocument = true;
      let id = a.hash.slice(1);
      try { id = decodeURIComponent(id); } catch { /* keep */ }
      const jsHandled = lib.hasAction(a) || /^[/!]/.test(id) || a.getAttribute('role') === 'tab';
      if (!jsHandled) anchorTargetExists = id === '' || id.toLowerCase() === 'top' || !!document.getElementById(id) || document.getElementsByName(id).length > 0;
    }
    links.push({
      rawHref, href: resolved || (rawHref ?? ''), text: lib.label(a, 200), inNav: !!a.closest(NAV), selector: lib.selector(a),
      nofollow: /\bnofollow\b/i.test(a.getAttribute('rel') || ''), sameDocument, ...(anchorTargetExists !== undefined ? { anchorTargetExists } : {}),
    });
  }

  /* ---------- page-level: images (tracking pixels and data: URIs ignored) */
  const images: RawImage[] = [];
  for (const img of Array.from(document.images)) {
    if (images.length >= arg.maxImages) break;
    const attr = img.getAttribute('src');
    const src = img.currentSrc || (attr ? img.src : '');
    if (!src || /^(data|blob|about):/i.test(src) || src.length > MAX_URL) continue;
    const wAttr = Number(img.getAttribute('width')); const hAttr = Number(img.getAttribute('height'));
    if ((wAttr > 0 && wAttr <= 1) || (hAttr > 0 && hAttr <= 1)) continue;
    if (img.complete && img.naturalWidth > 0 && img.naturalWidth <= 1 && img.naturalHeight <= 1) continue;
    const r = img.getBoundingClientRect();
    images.push({
      src, alt: img.getAttribute('alt'), selector: lib.selector(img), loaded: img.complete && img.naturalWidth > 0,
      visible: lib.visible(img), width: Math.round(r.width), height: Math.round(r.height),
    });
  }

  /* ---------- page-level: forms */
  const headingBefore = (el: Element): string | null => {
    const inside = el.querySelector('legend, h1, h2, h3, h4, h5');
    if (inside) { const t = collapse((inside as HTMLElement).innerText || inside.textContent || ''); if (t) return t.slice(0, 120); }
    let anc: Element | null = el.parentElement;
    for (let depth = 0; anc && depth < 5; depth++, anc = anc.parentElement) {
      const hs = Array.from(anc.querySelectorAll('h1, h2, h3, h4, h5')).filter((h) => !!(h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
      const last = hs[hs.length - 1];
      if (last) { const t = collapse((last as HTMLElement).innerText || last.textContent || ''); if (t) return t.slice(0, 120); }
    }
    return null;
  };
  const fieldLabel = (f: Element): string | null => {
    const labels = (f as HTMLInputElement).labels;
    let t = labels && labels.length ? collapse(Array.from(labels).map((l) => l.innerText || l.textContent || '').join(' ')) : '';
    if (!t) t = collapse(f.getAttribute('aria-label') || '');
    if (!t) { const ids = (f.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean); t = collapse(ids.map((id) => document.getElementById(id)?.textContent || '').join(' ')); }
    return t ? t.slice(0, 120) : null;
  };
  const FIELD_SEL = 'input, select, textarea';
  const skipType = /^(hidden|submit|button|reset|image)$/i;
  const describeFields = (list: Element[]) => list
    .filter((f) => !skipType.test((f as HTMLInputElement).type || '') && lib.visible(f))
    .slice(0, 40)
    .map((f) => ({
      name: cut(f.getAttribute('name'), 200), type: f.tagName === 'INPUT' ? ((f as HTMLInputElement).type || 'text').toLowerCase().slice(0, 40) : f.tagName.toLowerCase(),
      label: fieldLabel(f), placeholder: f.getAttribute('placeholder') ? collapse(f.getAttribute('placeholder') || '').slice(0, 80) : null,
      required: (f as HTMLInputElement).required === true || f.getAttribute('aria-required') === 'true',
    }));
  const forms: RawForm[] = [];
  for (const form of Array.from(document.forms).slice(0, 30)) {
    const fields = describeFields(Array.from(form.querySelectorAll(FIELD_SEL)));
    if (!fields.length) continue;
    const submits = Array.from(form.querySelectorAll('button:not([type]), button[type="submit" i], input[type="submit" i], input[type="image" i]'));
    if (form.id) submits.push(...Array.from(document.querySelectorAll(`[form="${CSS.escape(form.id)}"]`)).filter((b) => /^(button|input)$/i.test(b.tagName)));
    // A form without a real submit button may still be sent by a script behind another clickable control
    // ("Send" as <button type="button"> or a role="button" element): count those too, so that "no submit
    // control" means the form has nothing a visitor could press to send it.
    if (!submits.length) {
      submits.push(...Array.from(form.querySelectorAll('button, input[type="button" i], [role="button"], a[href^="javascript:" i], a[href="#"], [onclick]')));
    }
    const submit = submits.find((s) => lib.visible(s)) || submits[0] || null;
    forms.push({
      selector: lib.selector(form), action: form.getAttribute('action') !== null ? cut(form.action, MAX_URL) : null,
      method: (form.getAttribute('method') || 'get').toLowerCase().slice(0, 20), role: cut(form.getAttribute('role'), 40),
      idClass: collapse(`${form.id} ${typeof form.className === 'string' ? form.className : ''} ${form.getAttribute('name') || ''} ${form.getAttribute('aria-label') || ''}`).slice(0, 200),
      heading: headingBefore(form), fields, hasSubmitControl: !!submit, submitText: submit ? lib.label(submit, 80) || null : null,
    });
  }
  // Script-driven "forms": visible fields outside any <form>, grouped by the nearest container with a button.
  const orphans = Array.from(document.querySelectorAll(FIELD_SEL)).filter((f) => !f.closest('form') && !skipType.test((f as HTMLInputElement).type || '') && lib.visible(f));
  const groups = new Map<Element, Element[]>();
  for (const f of orphans.slice(0, 60)) {
    let container: Element | null = f.parentElement;
    for (let i = 0; container && i < 6 && container !== body; i++, container = container.parentElement) {
      if (container.querySelector('button, [role="button"], input[type="submit" i], input[type="button" i]')) break;
    }
    if (!container || container === body) continue;
    const g = groups.get(container) || [];
    g.push(f); groups.set(container, g);
  }
  for (const [container, list] of groups) {
    if (forms.length >= 40) break;
    const fields = describeFields(list);
    if (!fields.length || (fields.length < 2 && !fields.some((f) => f.type === 'textarea'))) continue;
    const button = Array.from(container.querySelectorAll('button, [role="button"], input[type="submit" i], input[type="button" i]')).find((b) => lib.visible(b)) || null;
    forms.push({
      selector: lib.selector(container), action: null, method: 'script', role: cut(container.getAttribute('role'), 40),
      idClass: collapse(`${container.id} ${typeof container.className === 'string' ? container.className : ''}`).slice(0, 200),
      heading: headingBefore(container), fields, hasSubmitControl: !!button, submitText: button ? lib.label(button, 80) || null : null,
    });
  }

  const iframes = Array.from(document.querySelectorAll('iframe')).slice(0, 40).map((f) => ({
    src: f.src || f.getAttribute('data-src') || '', selector: lib.selector(f), title: cut(f.getAttribute('title'), 300), visible: lib.visible(f),
  })).filter((f) => /^https?:/i.test(f.src) && f.src.length <= MAX_URL);

  const jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json" i]')).slice(0, 30).map((s) => (s.textContent || '').slice(0, 200_000));

  const addressElements = Array.from(document.querySelectorAll('address')).slice(0, 10)
    .map((a) => ({ text: ((a as HTMLElement).innerText || a.textContent || '').trim().slice(0, 500), selector: lib.selector(a) }))
    .filter((a) => a.text.length > 0);

  /* ---------- page-level: price blocks (row-like container around each currency amount + nearest heading) */
  const priceBlocks: Array<{ text: string; heading: string | null; label?: string }> = [];
  if (body) {
    const CURRENCY = /[€$£]|\b(EUR|USD|GBP|euros?)\b/i;
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let visited = 0;
    for (let n = walker.nextNode(); n && priceBlocks.length < 200 && visited < 20000; n = walker.nextNode()) {
      visited++;
      const value = n.nodeValue || '';
      if (!CURRENCY.test(value) || !/\d/.test(value + (n.parentElement?.textContent || '').slice(0, 200))) continue;
      const parent = n.parentElement;
      if (!parent || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/i.test(parent.tagName)) continue;
      let block: Element = parent;
      let row = parent.closest('tr, li, dd, dt, [class*="price" i], [class*="item" i], [class*="card" i], [class*="product" i]');
      // A price cell (<td class="price">) belongs to its table row: the item name sits in another cell of the row.
      if (row && /^(TD|TH)$/.test(row.tagName)) row = row.closest('tr') || row;
      for (let el: Element | null = parent; el && el !== body; el = el.parentElement) {
        const len = collapse((el as HTMLElement).innerText || '').length;
        if (len > 200) break;
        block = el;
        if (el === row) break;
      }
      if (seen.has(block) || !lib.visible(block)) continue;
      seen.add(block);
      const blockText = collapse((block as HTMLElement).innerText || block.textContent || '');
      if (!blockText || blockText.length > 400) continue;
      let heading: string | null = null;
      const tr = block.closest('tr');
      const table = block.closest('table');
      if (table) { const cap = table.querySelector('caption'); if (cap) heading = collapse(cap.textContent || '').slice(0, 120) || null; }
      if (!heading) {
        let anc: Element | null = (tr ?? block).parentElement;
        for (let d = 0; anc && d < 6 && !heading; d++, anc = anc.parentElement) {
          const hs = Array.from(anc.querySelectorAll('h1, h2, h3, h4, h5, h6')).filter((h) => !!(h.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING));
          const last = hs[hs.length - 1];
          if (last) heading = collapse((last as HTMLElement).innerText || last.textContent || '').slice(0, 120) || null;
        }
      }
      // Table rows: the row header (or first cell) names the item; the other cells hold descriptions and prices.
      let label: string | undefined;
      if (block.tagName === 'TR') {
        const cells = Array.from((block as HTMLTableRowElement).cells);
        const head = cells.find((c) => c.tagName === 'TH') || cells[0];
        const headText = head ? collapse((head as HTMLElement).innerText || head.textContent || '') : '';
        if (headText && !CURRENCY.test(headText) && headText.length <= 80) label = headText;
      }
      priceBlocks.push({ text: blockText, heading, ...(label ? { label } : {}) });
    }
  }

  return {
    view,
    page: {
      url: location.href, title: collapse(document.title || '').slice(0, 300), lang: document.documentElement.getAttribute('lang') || null,
      metaDescription: meta('meta[name="description" i]'), ogSiteName: meta('meta[property="og:site_name" i]'),
      h1: h1el ? collapse((h1el as HTMLElement).innerText || h1el.textContent || '').slice(0, 200) : null,
      text, links, images, forms, iframes, jsonLd, addressElements, priceBlocks,
    },
  };
}

/* ======================================================================================= obstruction */

export interface RawObstruction {
  testedPoints: number; coveredPoints: number; obstructed: boolean;
  by: { selector: string; text: string; position: string } | null;
  /** Control rectangle in viewport coordinates while scrolled into view (for the element screenshot). */
  viewportRect: { x: number; y: number; width: number; height: number };
  viewportWidth: number; viewportHeight: number;
}

/**
 * Scroll the control into the centre of the viewport, wait a frame, and hit-test 5 points (centre + 4 inset
 * corners). A point is covered when the top-most element there is neither the control nor one of its
 * descendants/ancestors. Obstructed = centre covered, or at least 3 of 5 points covered.
 */
export async function testObstruction(arg: { idx: number }): Promise<RawObstruction | null> {
  const lib = (window as unknown as { __flLib: InpageLib }).__flLib;
  const el = lib.controls[arg.idx];
  if (!el || !el.isConnected) return null;
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth || window.innerWidth; const vh = window.innerHeight;
  // Hit-test inside the element's own box. An inline link that wraps over two lines has a bounding box that
  // also covers its neighbours, so use its largest line box (getClientRects) instead.
  let box: DOMRect = r;
  let bestArea = -1;
  for (const cr of Array.from(el.getClientRects())) {
    const area = cr.width * cr.height;
    if (cr.width >= 2 && cr.height >= 2 && area > bestArea) { bestArea = area; box = cr; }
  }
  const inset = Math.max(2, Math.min(8, Math.min(box.width, box.height) * 0.25));
  const points: Array<[number, number]> = [
    [box.left + box.width / 2, box.top + box.height / 2],
    [box.left + inset, box.top + inset], [box.right - inset, box.top + inset],
    [box.left + inset, box.bottom - inset], [box.right - inset, box.bottom - inset],
  ];
  let tested = 0; let covered = 0; let centreCovered = false;
  const coverEls: Element[] = [];
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
    tested++;
    const top = lib.fromPoint(x, y);
    if (!top || top === el || lib.composedContains(el, top) || lib.composedContains(top, el)) continue;
    covered++;
    if (i === 0) centreCovered = true;
    coverEls.push(top);
  }
  const obstructed = tested > 0 && (centreCovered || covered >= 3);
  let by: RawObstruction['by'] = null;
  const coverEl = coverEls[0];
  if (obstructed && coverEl) {
    // Report the overlay itself (outermost fixed/sticky ancestor, else nearest absolutely positioned one).
    let report: Element = coverEl; let position = getComputedStyle(coverEl).position;
    let nearestAbs: Element | null = null;
    for (let n: Element | null = coverEl; n && n !== document.body; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') { report = n; position = p; }
      else if (p === 'absolute' && !nearestAbs) nearestAbs = n;
    }
    if (position !== 'fixed' && position !== 'sticky' && nearestAbs) { report = nearestAbs; position = 'absolute'; }
    by = { selector: lib.selector(report), text: lib.label(report, 80), position };
  }
  return {
    testedPoints: tested, coveredPoints: covered, obstructed, by,
    viewportRect: { x: r.left, y: r.top, width: r.width, height: r.height }, viewportWidth: vw, viewportHeight: vh,
  };
}

/**
 * Locate visible elements whose text contains each snippet (deepest match). Text inside code samples and quotations
 * (<pre>, <code>, <samp>, <kbd>, <textarea>, <blockquote>, <q>) is excluded: an article that quotes an error message
 * ("Error 404. The requested URL was not found on this server.") is documentation, not a malfunction.
 */
export function locateTexts(arg: { snippets: string[] }): Array<{ snippet: string; selector: string | null }> {
  const lib = (window as unknown as { __flLib: InpageLib }).__flLib;
  const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();
  const out: Array<{ snippet: string; selector: string | null }> = [];
  const body = document.body;
  const EXCLUDED = 'script, style, noscript, template, pre, code, textarea, kbd, samp, blockquote, q';
  // Collapsed text per element without excluded parts, computed at most once (ancestors are shared between text nodes).
  const textCache = new Map<Element, string>();
  const contentOf = (el: Element) => {
    let t = textCache.get(el);
    if (t === undefined) {
      if (!el.querySelector(EXCLUDED)) t = collapse(el.textContent || '');
      else {
        const parts: string[] = [];
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(), i = 0; n && i < 20000; n = w.nextNode(), i++) if (!n.parentElement?.closest(EXCLUDED)) parts.push(n.nodeValue || '');
        t = collapse(parts.join(''));
      }
      textCache.set(el, t);
    }
    return t;
  };
  for (const snippet of arg.snippets.slice(0, 20)) {
    const needle = collapse(snippet).slice(0, 60);
    // Short snippets ("undefined", "NaN") must be the element's whole text, not part of a sentence.
    const exact = needle.length < 16;
    // The snippet may span several text nodes ("Price: <span>undefined</span>", "<b>Fatal error</b>: ..."), so
    // look for text nodes holding its first word, then climb until an ancestor holds the whole snippet.
    const head = exact ? needle : (needle.split(' ')[0] || needle).slice(0, 16);
    let found: Element | null = null;
    if (body && head) {
      const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(), i = 0; n && i < 30000 && !found; n = walker.nextNode(), i++) {
        if (!collapse(n.nodeValue || '').includes(head)) continue;
        const start = n.parentElement;
        if (!start || start.closest(EXCLUDED)) continue;
        for (let el: Element | null = start, d = 0; el && d < 6; el = el.parentElement, d++) {
          const content = contentOf(el);
          if (exact ? content !== needle : !content.includes(needle)) {
            if (exact || content.length > 50_000) break;
            continue;
          }
          if (lib.visible(el) && collapse((el as HTMLElement).innerText || '').includes(needle)) found = el;
          break;
        }
      }
    }
    out.push({ snippet, selector: found ? lib.selector(found) : null });
  }
  return out;
}

/** Text + headers signals for bot-protection detection on the start page. */
export function challengeSignals(): { title: string; text: string; html: string } {
  return {
    title: document.title || '',
    text: (document.body ? document.body.innerText || '' : '').slice(0, 4000),
    html: document.documentElement.outerHTML.slice(0, 60_000),
  };
}
