/**
 * Collector: a passive, real-browser crawl of a public website -> SiteSnapshot.
 *
 * Passivity: we navigate and observe. We never click, type or submit; scrolling (to trigger lazy content) is
 * the only interaction, and non-GET/HEAD navigations (form submissions) are aborted by the route handler.
 * Safety: every network request (browser and Node) goes through the per-scan NetworkGuard (see ../safety).
 */
import { BRAND } from '@/lib/brand';
import {
  ENGINE_VERSION, type DocumentRef, type LinkCheck, type PageSnapshot, type ScanHooks, type ScanLimits, type ScanTarget,
  type SiteSnapshot, type Viewport, type ViewSnapshot,
} from '../types';
import { NetworkGuard } from '../safety/guard';
import { normalizeTargetUrl } from '../safety/url';
import { launchScanBrowser, type ScanBrowser } from './browser';
import { HostLimiter, abortError, sleep } from './limiter';
import { capPerExternalSite, checkLinks, type LinkTarget } from './linkcheck';
import { inferCallingCode } from './extract';
import { buildPageSnapshot, captureView, type ViewCapture } from './page';
import { ProgressReporter } from './progress';
import { RobotsCache } from './robots';
import { DOCUMENT_EXT, crawlKey, displayPath, linkTargetKind, normalizeCrawlUrl, siteKey, trapReason } from './urls';
import { linkPriority } from './vocab';

export { normalizeCrawlUrl, crawlKey, siteKey, isSameSite, trapReason } from './urls';

const PER_VIEW_MS = 20_000;
const MIN_VIEW_MS = 6_000;
const MAX_ARTIFACTS = 400;
const MAX_SKIPPED = 200;
const MAX_SOURCES_PER_LINK = 10;
/** Longest URL the crawler queues or the link checker considers (longer ones are skipped, never truncated). */
const MAX_URL_LENGTH = 2048;
/** Distinct link/image URLs remembered for checking per scan (thousands of links per page add up). */
const MAX_LINK_TARGETS = 5000;
/**
 * Hard stop: this long after limits.maxDurationMs the browser is closed and in-flight requests are aborted, whatever
 * a page is doing (an endless script, an alert loop, a renderer that stopped answering), and the snapshot collected so
 * far is returned with limitsHit 'maxDurationMs'. Every step also has its own timeout; this is the backstop.
 */
export const HARD_STOP_GRACE_MS = 2000;
const VIEW_PHRASE: Record<Viewport, string> = { desktop: 'a desktop screen', mobile: 'a phone-sized screen' };

interface QueueItem { url: string; key: string; depth: number; discoveredFrom: string | null; priority: number; order: number }

/** Clamp limits to sane ranges and order viewports desktop-first (page-level data comes from the first). */
export function sanitizeLimits(l: ScanLimits): ScanLimits {
  const int = (v: unknown, min: number, max: number, dflt: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : dflt;
  };
  const vps = Array.from(new Set((Array.isArray(l.viewports) ? l.viewports : []).filter((v): v is Viewport => v === 'desktop' || v === 'mobile')));
  vps.sort((a, b) => (a === 'desktop' ? -1 : b === 'desktop' ? 1 : 0));
  return {
    maxPages: int(l.maxPages, 1, 200, 5), maxDepth: int(l.maxDepth, 0, 10, 2), maxDurationMs: int(l.maxDurationMs, 10_000, 30 * 60_000, 120_000),
    viewports: vps.length ? vps : ['desktop'], maxLinkChecks: int(l.maxLinkChecks, 0, 2000, 100), maxExternalLinkChecks: int(l.maxExternalLinkChecks, 0, 1000, 30),
    perHostDelayMs: int(l.perHostDelayMs, 0, 10_000, 400), runAccessibility: !!l.runAccessibility, respectRobots: l.respectRobots !== false,
  };
}

function originOf(url: string): string {
  try { return new URL(url).origin; } catch { return ''; }
}

function stripHash(url: string): string {
  const i = url.indexOf('#');
  return i >= 0 ? url.slice(0, i) : url;
}

export async function collectSite(target: ScanTarget, limits: ScanLimits, hooks: ScanHooks): Promise<SiteSnapshot> {
  const t0 = Date.now();
  const lim = sanitizeLimits(limits);
  const deadline = t0 + lim.maxDurationMs;
  // Time kept back for link checks after the crawl.
  const linkReserve = lim.maxLinkChecks > 0 ? Math.min(lim.maxDurationMs * 0.2, 25_000) : 0;
  const crawlDeadline = deadline - linkReserve;
  const signal = hooks.signal;
  const progress = new ProgressReporter(hooks.onProgress);
  const snap: SiteSnapshot = {
    target, origin: originOf(target.url), startedAt: new Date(t0).toISOString(), finishedAt: '', engineVersion: ENGINE_VERSION,
    robots: { fetched: false, startAllowed: true, disallowedSkipped: 0, crawlDelayMs: null },
    blocked: null, pages: [], linkChecks: [], documents: [], skipped: [], limitsHit: [],
  };
  const limitHit = (name: string) => { if (!snap.limitsHit.includes(name)) snap.limitsHit.push(name); };
  const skip = (url: string, reason: string) => { if (snap.skipped.length < MAX_SKIPPED) snap.skipped.push({ url: url.slice(0, 1000), reason }); };
  const checkAbort = () => { if (signal?.aborted) throw abortError(signal); };
  const finish = (message: string) => {
    snap.finishedAt = new Date().toISOString();
    progress.close({ phase: 'analyzing', percent: 96, message, pagesVisited: snap.pages.length }, { text: message });
    return snap;
  };

  const guard = new NetworkGuard();
  let sb: ScanBrowser | null = null;
  const onAbort = () => { void sb?.close(); };
  signal?.addEventListener('abort', onAbort, { once: true });
  const hardStop = new AbortController();
  const watchdog = setTimeout(() => {
    limitHit('maxDurationMs');
    hardStop.abort(new Error('maxDurationMs'));
    void sb?.close();
  }, Math.max(0, deadline + HARD_STOP_GRACE_MS - Date.now()));
  watchdog.unref?.();
  // Network work (robots.txt, polite waits, link checks) stops on the caller's abort AND on the hard stop.
  const netSignal = signal ? AbortSignal.any([signal, hardStop.signal]) : hardStop.signal;
  const stopped = () => hardStop.signal.aborted;
  try {
    checkAbort();
    progress.update({ phase: 'preflight', message: 'Checking the address', percent: 1 });

    /* ------------------------------------------------------------ preflight */
    const norm = normalizeTargetUrl(target.url);
    if (!norm.ok) {
      snap.blocked = { reason: 'forbidden_target', detail: norm.message };
      return finish('This address cannot be scanned');
    }
    const startUrl = normalizeCrawlUrl(norm.url) ?? norm.url;
    snap.origin = originOf(startUrl);
    const startHost = new URL(startUrl).hostname;
    const verdict = await guard.checkUrl(startUrl);
    if (!verdict.ok) {
      if (verdict.dnsFailure) {
        // A resolver that answers nothing at all is our problem, not the site's: fail the job (it is retried)
        // rather than telling an owner their domain does not exist.
        if (!(await guard.dnsResolverWorks())) throw new Error('scanner_dns_unavailable: the scanner could not resolve any host names');
        snap.blocked = { reason: 'unreachable', detail: `The domain ${startHost} could not be found (no DNS record).` };
        return finish('The site could not be reached');
      }
      snap.blocked = { reason: 'forbidden_target', detail: `This address cannot be scanned (${verdict.reason}).` };
      return finish('This address cannot be scanned');
    }

    progress.update({ message: 'Starting a browser', percent: 2 });
    sb = await launchScanBrowser(guard, lim.viewports);
    checkAbort();
    if (stopped()) return finish('Scan stopped at its time limit');
    const userAgent = sb.userAgents.desktop;

    /* ------------------------------------------------------------ robots.txt */
    const robots = new RobotsCache(guard, { userAgent, token: BRAND.botName, signal: netSignal });
    const enforceRobots = target.kind === 'public' || lim.respectRobots;
    const startRobots = await robots.get(startUrl);
    snap.robots = { fetched: startRobots.fetched, startAllowed: startRobots.isAllowed(startUrl), disallowedSkipped: 0, crawlDelayMs: startRobots.crawlDelayMs };
    if (enforceRobots && !snap.robots.startAllowed) {
      snap.blocked = { reason: 'robots_disallowed', detail: `The site's robots.txt asks automated visitors not to open ${displayPath(startUrl)}, so we did not.` };
      return finish('Stopped: robots.txt asks robots to stay out');
    }
    progress.update({ percent: 4 }, { text: startRobots.fetched ? 'Read the site\'s robots.txt rules' : 'No robots.txt rules found; continuing politely' });

    const siteKeys = new Set<string>([siteKey(startUrl) ?? startHost]);
    const site = { hostname: startHost, isInternal: (u: string) => { const k = siteKey(u); return k !== null && siteKeys.has(k); } };
    const siteDelay = Math.max(lim.perHostDelayMs, snap.robots.crawlDelayMs ?? 0);
    const delayFor = (host: string) => (site.isInternal(`http://${host}/`) ? siteDelay : lim.perHostDelayMs);

    /* ------------------------------------------------------------ crawl */
    progress.update({ phase: 'crawling', message: 'Opening pages', percent: 5, pagesPlanned: 1 });
    const queue: QueueItem[] = [{ url: startUrl, key: crawlKey(startUrl) ?? startUrl, depth: 0, discoveredFrom: null, priority: 10, order: 0 }];
    const seen = new Set<string>([queue[0].key]);
    const visitedKeys = new Set<string>();
    const lastNav = new Map<string, number>();
    const budget = { artifacts: MAX_ARTIFACTS };
    let order = 1;
    let callingCodeHint: string | null = null;

    const takeNext = (): QueueItem => {
      let best = 0;
      for (let i = 1; i < queue.length; i++) {
        const a = queue[i]; const b = queue[best];
        if (a.depth < b.depth || (a.depth === b.depth && (a.priority > b.priority || (a.priority === b.priority && a.order < b.order)))) best = i;
      }
      return queue.splice(best, 1)[0];
    };
    const politeWait = async (url: string) => {
      let host = '';
      try { host = new URL(url).host; } catch { return; }
      const wait = (lastNav.get(host) ?? 0) + delayFor(new URL(url).hostname) - Date.now();
      if (wait > 0) await sleep(wait, netSignal);
      lastNav.set(host, Date.now());
    };

    let crawlStopped = false;
    while (queue.length && !crawlStopped) {
      checkAbort();
      if (stopped()) { for (const q of queue) skip(q.url, 'maxDurationMs'); break; }
      if (snap.pages.length >= lim.maxPages) { limitHit('maxPages'); for (const q of queue) skip(q.url, 'maxPages'); break; }
      if (crawlDeadline - Date.now() < MIN_VIEW_MS) { limitHit('maxDurationMs'); for (const q of queue) skip(q.url, 'maxDurationMs'); break; }
      if (sb.crashed()) { limitHit('browserCrashed'); break; }
      const item = takeNext();
      if (item.depth > 0) {
        // Same site but e.g. a non-standard port: never handed to the browser.
        const v = await guard.checkUrl(item.url);
        if (!v.ok && !v.dnsFailure) { skip(item.url, `blocked_by_guard: ${v.reason}`); continue; }
      }
      if (enforceRobots && item.depth > 0 && !(await robots.isAllowed(item.url))) {
        snap.robots.disallowedSkipped++;
        skip(item.url, 'robots_disallowed');
        progress.event(`Skipped ${displayPath(item.url)}: robots.txt asks robots to stay out`);
        continue;
      }
      const planned = Math.min(lim.maxPages, snap.pages.length + 1 + queue.length);
      const views: Partial<Record<Viewport, ViewSnapshot>> = {};
      let first: ViewCapture | null = null;
      for (let vi = 0; vi < lim.viewports.length; vi++) {
        const vp = lim.viewports[vi];
        if (vi > 0 && (!first || first.navError || !first.view)) break; // nothing more to see in another viewport
        if (vi > 0 && crawlDeadline - Date.now() < MIN_VIEW_MS) { limitHit('maxDurationMs'); break; }
        checkAbort();
        const fraction = (snap.pages.length + vi / lim.viewports.length) / planned;
        progress.update({ phase: 'crawling', currentUrl: item.url, pagesVisited: snap.pages.length, pagesPlanned: planned, percent: 5 + 75 * fraction, message: `Opening ${displayPath(item.url)} on ${VIEW_PHRASE[vp]}` });
        await politeWait(item.url);
        checkAbort();
        if (stopped()) { crawlStopped = true; break; }
        const now = Date.now();
        let cap: ViewCapture;
        try {
          cap = await captureView(sb, guard, {
            viewport: vp, url: item.url, pageLevel: vi === 0, isStart: item.depth === 0 && vi === 0,
            runA11y: lim.runAccessibility && vp === 'desktop', deadline: Math.min(now + PER_VIEW_MS, Math.max(crawlDeadline, now + MIN_VIEW_MS)),
            artifacts: hooks.artifacts, budget,
          });
        } catch (e) {
          // The browser was closed under us (hard stop, abort or crash): keep what was collected so far.
          checkAbort();
          if (stopped() || sb.crashed()) { if (sb.crashed() && !stopped()) limitHit('browserCrashed'); crawlStopped = true; break; }
          throw e;
        }
        checkAbort();
        if (stopped()) crawlStopped = true;
        if (vi === 0) first = cap;
        if (cap.view) views[vp] = cap.view;
        if (!cap.navError) progress.event(`Opened ${displayPath(item.url)} on ${VIEW_PHRASE[vp]}${cap.status && cap.status >= 400 ? ` (error ${cap.status})` : ''}`, 'page');
        else progress.event(`Could not open ${displayPath(item.url)} (${cap.navError.split(':')[0]})`, 'warning');
      }
      if (!first) break;

      const page: PageSnapshot = buildPageSnapshot({ url: item.url, depth: item.depth, discoveredFrom: item.discoveredFrom, capture: first, site, callingCodeHint });
      page.views = views;
      if (!callingCodeHint) callingCodeHint = inferCallingCode(page.facts.phones.map((ph) => ph.normalized));
      snap.pages.push(page);
      visitedKeys.add(item.key);
      const finalKey = crawlKey(first.finalUrl);
      if (finalKey) { visitedKeys.add(finalKey); seen.add(finalKey); }
      const keyForms = page.forms.filter((f) => f.purpose === 'contact' || f.purpose === 'booking' || f.purpose === 'quote');
      if (keyForms.length) progress.event(`Found a ${keyForms[0].embeddedProvider ? `${keyForms[0].embeddedProvider} ` : ''}${keyForms[0].purpose} form on ${displayPath(item.url)} (not submitted)`);

      if (item.depth === 0) {
        if (first.navError) {
          snap.blocked = first.navError.startsWith('blocked_by_guard')
            ? { reason: 'forbidden_target', detail: first.navError.replace(/^blocked_by_guard:\s*/, '') }
            : { reason: 'unreachable', detail: first.navError };
          break;
        }
        if (first.challenge) {
          snap.blocked = { reason: 'bot_protection', detail: `${first.challenge}: the site showed an automated-visitor check instead of its content.` };
          break;
        }
        // The site is where the start page landed (example.com -> www.example.com, or a new domain).
        const landedKey = siteKey(first.finalUrl);
        if (landedKey && first.status !== null && first.status < 400) siteKeys.add(landedKey);
      }

      if (first.raw && !first.navError && enforceRobots && first.nofollow && page.links.some((l) => l.kind === 'http' && l.internal)) {
        limitHit('robotsNofollow');
        progress.event(`Did not follow the links on ${displayPath(item.url)}: the page asks robots not to`);
      } else if (first.raw && !first.navError) {
        for (const l of page.links) {
          if (l.kind !== 'http' || !l.internal || l.nofollow) continue;
          const n = normalizeCrawlUrl(l.href);
          if (n && n.length > MAX_URL_LENGTH) { skip(n, 'url_too_long'); continue; } // never remembered: bounded memory
          const k = n ? crawlKey(n) : null;
          if (!n || !k || seen.has(k)) continue;
          if (item.depth + 1 > lim.maxDepth) { limitHit('maxDepth'); continue; }
          seen.add(k);
          const trap = trapReason(n);
          if (trap) { skip(n, trap); continue; }
          queue.push({ url: n, key: k, depth: item.depth + 1, discoveredFrom: page.url, priority: linkPriority(n, l.text, l.inNav), order: order++ });
        }
      }
    }

    /* ------------------------------------------------------------ link checks */
    if (!snap.blocked && !stopped()) {
      checkAbort();
      const targets = new Map<string, LinkTarget>();
      const add = (url: string, kind: LinkCheck['kind'], internal: boolean, source: LinkCheck['sources'][number]) => {
        const clean = stripHash(url);
        if (clean.length > MAX_URL_LENGTH) { skip(clean, 'url_too_long'); return; }
        const key = normalizeCrawlUrl(clean);
        if (!key) return;
        const ck = crawlKey(key);
        if (ck && visitedKeys.has(ck)) return; // already judged by the browser visit
        const existing = targets.get(key);
        if (existing) { if (existing.sources.length < MAX_SOURCES_PER_LINK) existing.sources.push(source); return; }
        if (targets.size >= MAX_LINK_TARGETS) { limitHit('maxLinkChecks'); return; }
        targets.set(key, { url: clean, kind, internal, sources: [source] });
      };
      for (const p of snap.pages) {
        for (const l of p.links) {
          if (l.kind !== 'http') continue;
          add(l.href, linkTargetKind(l.href, l.internal), l.internal, { pageUrl: p.url, text: l.text.slice(0, 120), selector: l.selector });
        }
        for (const img of p.images) {
          if (img.loaded || !/^https?:/i.test(img.src)) continue; // loaded images were verified by the browser
          add(img.src, 'image', site.isInternal(img.src), { pageUrl: p.url, text: img.alt ?? '', selector: img.selector });
        }
      }
      const preJudged: LinkCheck[] = [];
      const internal: LinkTarget[] = [];
      const external: LinkTarget[] = [];
      for (const t of targets.values()) {
        const trap = trapReason(t.url);
        if (trap === 'state_changing_path' || trap === 'state_changing_param' || trap === 'embedded_private_address') { skip(t.url, `not_checked_${trap}`); continue; }
        if (t.internal && enforceRobots && !(await robots.isAllowed(t.url))) {
          preJudged.push({ url: t.url, kind: t.kind, internal: true, status: null, ok: false, error: 'robots_disallowed: robots.txt asks robots not to open this address', finalUrl: null, method: 'HEAD', inconclusive: true, sources: t.sources });
          continue;
        }
        (t.internal ? internal : external).push(t);
      }
      const internalChosen = internal.slice(0, lim.maxLinkChecks);
      if (internal.length > internalChosen.length) { limitHit('maxLinkChecks'); for (const t of internal.slice(internalChosen.length)) skip(t.url, 'maxLinkChecks'); }
      const externalBudget = Math.max(0, Math.min(lim.maxExternalLinkChecks, lim.maxLinkChecks - internalChosen.length));
      // At most MAX_CHECKS_PER_EXTERNAL_SITE checks per third-party site: a page cannot aim the checker at a victim.
      const perSite = capPerExternalSite(external);
      if (perSite.dropped.length) { limitHit('maxExternalLinkChecks'); for (const t of perSite.dropped) skip(t.url, 'maxChecksPerExternalSite'); }
      const externalChosen = perSite.kept.slice(0, externalBudget);
      if (perSite.kept.length > externalChosen.length) { limitHit(lim.maxLinkChecks - internalChosen.length < lim.maxExternalLinkChecks ? 'maxLinkChecks' : 'maxExternalLinkChecks'); for (const t of perSite.kept.slice(externalChosen.length)) skip(t.url, 'maxExternalLinkChecks'); }
      const chosen = [...internalChosen, ...externalChosen];

      const contentTypes = new Map<string, string>();
      if (chosen.length) {
        progress.update({ phase: 'checking_links', message: `Checking ${chosen.length} links`, percent: 80, currentUrl: undefined }, { text: `Checking ${chosen.length} links and pictures` });
        const limiter = new HostLimiter(2, 6, delayFor);
        const { checks, notChecked } = await checkLinks(chosen, {
          guard, limiter, userAgent, deadline: deadline - 1000, signal: netSignal,
          onChecked: (done, total) => progress.update({ percent: 80 + 15 * (done / total), message: `Checked ${done} of ${total} links` }),
          onResponse: (url, res) => { const ct = res.headers['content-type']; if (ct) contentTypes.set(url, ct.slice(0, 120)); },
        });
        checkAbort();
        snap.linkChecks = [...preJudged, ...checks];
        if (notChecked.length) { limitHit('maxDurationMs'); for (const t of notChecked) skip(t.url, 'maxDurationMs'); }
        const broken = checks.filter((c) => !c.ok && !c.inconclusive).length;
        progress.event(broken ? `${broken} of ${checks.length} links or pictures did not work` : `All ${checks.length} links and pictures we checked answered`, broken ? 'finding' : 'info');
      } else {
        snap.linkChecks = preJudged;
      }

      const documents: DocumentRef[] = [];
      const docSeen = new Set<string>();
      for (const t of targets.values()) {
        let path = '';
        try { path = new URL(t.url).pathname; } catch { continue; }
        if (!DOCUMENT_EXT.test(path) || docSeen.has(t.url) || documents.length >= 50) continue;
        docSeen.add(t.url);
        documents.push({ url: t.url, contentType: contentTypes.get(t.url) ?? null, text: null, sourcePage: t.sources[0]?.pageUrl ?? snap.origin });
      }
      snap.documents = documents;
    }

    checkAbort();
    const loaded = snap.pages.filter((p) => !p.navError).length;
    if (stopped() && !snap.blocked) return finish(`Time limit reached after ${loaded} page${loaded === 1 ? '' : 's'}; analysing what we collected`);
    return finish(snap.blocked ? 'Scan stopped early' : `Collected ${loaded} page${loaded === 1 ? '' : 's'}; analysing`);
  } finally {
    clearTimeout(watchdog);
    signal?.removeEventListener('abort', onAbort);
    guard.close();
    if (sb) await sb.close();
    if (!snap.finishedAt) { snap.finishedAt = new Date().toISOString(); progress.close(); }
  }
}



