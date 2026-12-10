import type { CheckResult, Detector, Evidence, FailedRequest, FindingDraft, ImageRef, PageSnapshot } from '../../types';
import {
  WHO, capFindings, classifyLinkCheck, classifyStatus, clip, cmpStr, compact, destIdentity, every, getCtx, isNoiseHost, listPlaces, mkCheck, normUrl, pageShot,
  plural, q, shortUrl, statusFromFindings, uniq, verb, viewsOf, worst,
} from '../util';

/**
 * What the browser's own request for a picture said, from the page's recorded failed requests: 'broken' (a definite
 * error answer or a dead host), 'inconclusive' (blocked for automated visitors, rate-limited, timed out),
 * 'guard' (our own safety guard refused it, so it says nothing about the site) or null (no failure recorded).
 */
function requestVerdict(p: PageSnapshot, src: string, internal: boolean): { verdict: 'broken' | 'inconclusive' | 'guard'; r: FailedRequest } | null {
  const k = normUrl(src, p.url);
  for (const [, v] of viewsOf(p)) {
    for (const r of v.failedRequests) {
      if (normUrl(r.url) !== k) continue;
      if (r.blockedByGuard) return { verdict: 'guard', r };
      if (r.status === null && /ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/i.test(r.failure ?? '')) continue; // cancelled by the page itself
      const state = classifyStatus(r.status, r.failure, internal);
      return { verdict: state === 'broken' ? 'broken' : 'inconclusive', r };
    }
  }
  return null;
}

const TRACKING_SRC = /pixel|beacon|track(ing|er)?\b|\/tr[/?]|1x1|spacer|blank\.gif|collect\?|analytics/i;

export const imagesDetector: Detector = {
  id: 'images',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    if (ctx.loaded.length === 0) return { checks: [mkCheck('images.broken', 'untested', 'No page loaded, so pictures could not be checked.')], findings: [] };
    const groups = new Map<string, { src: string; hits: Array<{ page: PageSnapshot; img: ImageRef; lead: boolean }> }>();
    let evaluated = 0, ignored = 0;
    for (const p of ctx.loaded) {
      // The first meaningful picture on a page is usually its hero image, at the top of the page. Browsers draw a
      // broken picture at the size of its alt text, so its intended size cannot be measured once it fails.
      const lead = p.images.find((i) => i.visible && !isNoiseHost(i.src) && !TRACKING_SRC.test(i.src ?? '') && !/^(data|blob|about):/i.test(i.src ?? ''));
      for (const img of p.images) {
        const src = (img.src ?? '').trim();
        if (!src || /^(data|blob|about):/i.test(src)) continue;
        if (img.loaded) { evaluated++; continue; }
        const lc = ctx.checkByUrl.get(normUrl(src, p.url));
        const lcBroken = !!lc && classifyLinkCheck(lc) === 'broken';
        // A picture our own guard refused to fetch (a private or forbidden address) is not the site's failure.
        if (requestVerdict(p, src, ctx.isInternal(normUrl(src, p.url)))?.verdict === 'guard') { ignored++; continue; }
        const pixel = img.width > 0 && img.height > 0 && img.width <= 2 && img.height <= 2;
        const zero = img.width <= 2 || img.height <= 2;
        const tracking = isNoiseHost(src) || TRACKING_SRC.test(src) || pixel;
        // Report images a visitor would notice: visible with real size, or confirmed missing by an HTTP check.
        if (tracking || !((img.visible && !zero) || lcBroken)) { ignored++; continue; }
        evaluated++;
        const k = normUrl(src, p.url);
        const g = groups.get(k) ?? { src, hits: [] };
        g.hits.push({ page: p, img, lead: img === lead });
        groups.set(k, g);
      }
    }
    const own: FindingDraft[] = [];
    for (const [k, g] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
      const h = g.hits[0]!;
      const pagesOn = uniq(g.hits.map((x) => x.page.url));
      const lc = ctx.checkByUrl.get(k);
      const big = g.hits.some((x) => x.img.width >= 200 || x.img.height >= 150);
      const prominent = big || g.hits.some((x) => x.lead);
      const seen = g.hits.some((x) => x.img.visible && x.img.width > 2 && x.img.height > 2);
      const onHome = g.hits.some((x) => x.page.pageType === 'home' || x.page === ctx.home);
      const severity = !seen ? 'low' : onHome && prominent ? 'high' : onHome || prominent || pagesOn.length >= 3 ? 'medium' : 'low';
      const alt = clip(h.img.alt, 60);
      const name = alt ? `The image ${q(alt)}` : `An image (${clip(g.src.split('/').pop()?.split('?')[0] || shortUrl(g.src), 40)})`;
      const internal = ctx.isInternal(normUrl(g.src, h.page.url));
      // Confirmed only with an error answer for the picture itself (the browser's own request, or our link check).
      // "No picture data" alone can also mean it had not loaded yet: lazy pictures in a slider, slow image hosts.
      const req = g.hits.map((x) => requestVerdict(x.page, g.src, internal)).find((x) => !!x) ?? null;
      const lcVerdict = lc ? classifyLinkCheck(lc) : null;
      const confirmed = lcVerdict === 'broken' || req?.verdict === 'broken';
      const status = req?.r.status ?? lc?.status ?? null;
      const httpEvidence: Evidence | null = req
        ? { kind: 'http', url: req.r.url, method: 'GET', status: req.r.status, error: req.r.failure, foundOn: h.page.url }
        : lc ? { kind: 'http', url: lc.url, method: lc.method, status: lc.status, error: lc.error, foundOn: h.page.url } : null;
      const where = listPlaces(Array.from(new Map(g.hits.map((x) => [x.page.url, x.page])).values()));
      own.push({
        checkKey: 'images.broken', category: 'navigation', fingerprintParts: ['images.broken', destIdentity(k, internal)],
        severity, confidence: confirmed ? 'confirmed' : 'suspected',
        title: confirmed ? `${name} does not display${onHome ? ' on your home page' : ''}` : `${name} did not display when we loaded ${onHome ? 'your home page' : 'the page'}`,
        explanation: confirmed
          ? `The browser could not load the picture at ${shortUrl(g.src)}${status !== null ? ` (the server answered with status ${status})` : ''}, so visitors see an empty space or a broken-image icon. It is used on ${where}${g.hits.some((x) => x.lead) ? ', as the first picture on the page' : ''}.`
          : `After the page had loaded and been scrolled, the browser still had no picture data for ${shortUrl(g.src)}${status !== null ? ` (the image server answered with status ${status}, which can also be a block on automated visitors)` : ', but we saw no error answer for it'}. It is used on ${where}${g.hits.some((x) => x.lead) ? ', as the first picture on the page' : ''}. A picture that loads late (for example in a slider, or only when scrolled to) can look the same, so please check it by eye.`,
        impact: prominent ? 'A missing main picture is one of the first things a visitor notices and makes the page look unfinished.' : 'Missing pictures make the page look neglected.',
        recommendation: confirmed
          ? `Upload the picture again or correct its address in the page, or remove it. ${WHO.editor}.`
          : `Open the page and look at the picture. If it is missing, upload it again or correct its address; if it appears, there is nothing to fix. ${WHO.editor}.`,
        difficulty: 'easy', pageUrl: h.page.url, viewport: 'both',
        evidence: compact<Evidence>([
          httpEvidence,
          { kind: 'element', selector: h.img.selector, pageUrl: h.page.url, note: `Image address: ${clip(g.src, 140)}. The browser reported no picture data after loading${alt ? `; description: ${alt}` : ''}.` },
          pageShot(h.page, undefined, confirmed ? 'The page where the picture is missing' : 'The page as our browser rendered it'),
        ]),
        reproSteps: confirmed
          ? [`Open ${h.page.url}.`, `Look for ${alt ? `the picture described as ${q(alt)}` : 'the empty space or broken-image icon'}.`, `Or open ${g.src} directly: no picture appears.`]
          : [`Open ${h.page.url} and scroll through the page.`, `Check whether ${alt ? `the picture described as ${q(alt)}` : 'every picture'} appears.`],
        affectedCount: pagesOn.length,
      });
    }
    const findings = capFindings(own, (rest) => ({
      checkKey: 'images.broken', category: 'navigation', fingerprintParts: ['images.broken', 'more'],
      severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
      title: rest.some((f) => f.confidence === 'confirmed') ? `${plural(rest.length, 'more picture')} do not display` : `${plural(rest.length, 'more picture')} did not display when we loaded the pages`,
      explanation: `Besides the pictures listed separately, ${plural(rest.length, 'further picture')} did not display${rest.some((f) => f.confidence === 'suspected') ? ' (for some we saw no error answer, so they may have loaded late)' : ''}. They are listed in the evidence with the page each is on.`,
      impact: 'Many missing pictures make the whole site look unmaintained.',
      recommendation: `Re-upload or remove each picture. If they all live in one folder, check whether that folder was moved or deleted. ${WHO.editor}.`,
      difficulty: 'moderate', viewport: 'both',
      evidence: rest.map((f) => f.evidence[0]!).slice(0, 25),
      reproSteps: ['Open each page listed in the evidence.', 'Look for empty spaces or broken-image icons.'],
      affectedCount: rest.length,
    }));
    if (evaluated === 0) checks.push(mkCheck('images.broken', 'not_applicable', 'No visible pictures were found on the pages we visited.', { ignored }));
    else if (own.length) checks.push(mkCheck('images.broken', statusFromFindings(own), `${plural(own.length, 'picture')} of ${evaluated} checked ${own.length === 1 ? 'does' : 'do'} not display${own.some((f) => f.confidence === 'suspected') ? ' (or had not loaded when we looked)' : ''}.`, { evaluated, broken: own.filter((f) => f.confidence === 'confirmed').length, notLoaded: own.filter((f) => f.confidence === 'suspected').length, ignored }));
    else checks.push(mkCheck('images.broken', 'passed', `${every(evaluated, 'picture')} checked ${verb(evaluated, 'displays', 'display')} correctly.`, { evaluated, ignored }));
    return { checks, findings };
  },
};
