import type { CheckResult, Detector, Evidence, FindingDraft, ImageRef, PageSnapshot } from '../../types';
import {
  WHO, capFindings, classifyLinkCheck, clip, cmpStr, compact, destIdentity, every, getCtx, isNoiseHost, listPlaces, mkCheck, normUrl, pageShot,
  plural, q, shortUrl, uniq, verb, worst,
} from '../util';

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
      own.push({
        checkKey: 'images.broken', category: 'navigation', fingerprintParts: ['images.broken', destIdentity(k, internal)],
        severity, confidence: 'confirmed',
        title: `${name} does not display${onHome ? ' on your home page' : ''}`,
        explanation: `The browser could not load the picture at ${shortUrl(g.src)}${lc && lc.status !== null ? ` (the server answered with status ${lc.status})` : ''}, so visitors see an empty space or a broken-image icon. It is used on ${listPlaces(Array.from(new Map(g.hits.map((x) => [x.page.url, x.page])).values()))}${g.hits.some((x) => x.lead) ? ', as the first picture on the page' : ''}.`,
        impact: prominent ? 'A missing main picture is one of the first things a visitor notices and makes the page look unfinished.' : 'Missing pictures make the page look neglected.',
        recommendation: `Upload the picture again or correct its address in the page, or remove it. ${WHO.editor}.`,
        difficulty: 'easy', pageUrl: h.page.url, viewport: 'both',
        evidence: compact<Evidence>([
          lc ? { kind: 'http', url: lc.url, method: lc.method, status: lc.status, error: lc.error, foundOn: h.page.url } : null,
          { kind: 'element', selector: h.img.selector, pageUrl: h.page.url, note: `Image address: ${clip(g.src, 140)}. The browser reported no picture data after loading${alt ? `; description: ${alt}` : ''}.` },
          pageShot(h.page, undefined, 'The page where the picture is missing'),
        ]),
        reproSteps: [`Open ${h.page.url}.`, `Look for ${alt ? `the picture described as ${q(alt)}` : 'the empty space or broken-image icon'}.`, `Or open ${g.src} directly: no picture appears.`],
        affectedCount: pagesOn.length,
      });
    }
    const findings = capFindings(own, (rest) => ({
      checkKey: 'images.broken', category: 'navigation', fingerprintParts: ['images.broken', 'more'],
      severity: worst(rest.map((f) => f.severity)), confidence: 'confirmed',
      title: `${plural(rest.length, 'more picture')} do not display`,
      explanation: `Besides the pictures listed separately, ${plural(rest.length, 'further picture')} failed to load. They are listed in the evidence with the page each is on.`,
      impact: 'Many missing pictures make the whole site look unmaintained.',
      recommendation: `Re-upload or remove each picture. If they all live in one folder, check whether that folder was moved or deleted. ${WHO.editor}.`,
      difficulty: 'moderate', viewport: 'both',
      evidence: rest.map((f) => f.evidence[0]!).slice(0, 25),
      reproSteps: ['Open each page listed in the evidence.', 'Look for empty spaces or broken-image icons.'],
      affectedCount: rest.length,
    }));
    if (evaluated === 0) checks.push(mkCheck('images.broken', 'not_applicable', 'No visible pictures were found on the pages we visited.', { ignored }));
    else if (own.length) checks.push(mkCheck('images.broken', 'failed', `${plural(own.length, 'picture')} of ${evaluated} checked ${own.length === 1 ? 'does' : 'do'} not display.`, { evaluated, broken: own.length, ignored }));
    else checks.push(mkCheck('images.broken', 'passed', `${every(evaluated, 'picture')} checked ${verb(evaluated, 'displays', 'display')} correctly.`, { evaluated, ignored }));
    return { checks, findings };
  },
};
