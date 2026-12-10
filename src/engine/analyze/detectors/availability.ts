import type { CheckResult, Detector, Evidence, FindingDraft, PageSnapshot, SiteSnapshot } from '../../types';
import {
  WHO, capFindings, classifyStatus, clean, clip, compact, ctaCandidates, every, getCtx, isKeyPage, isLoaded, isLocalHost, isSoft404, listUrls, mkCheck,
  normUrl, pageShot, parseUrl, pathOf, placeOf, plural, q, reportedAsBrokenLink, shortUrl, statusFromFindings, uniq, upperFirst, worst,
} from '../util';

/** Browser network errors in words a site owner understands (the raw code stays in the evidence). */
export function navErrorWords(error: string | null): string {
  const e = String(error ?? '');
  if (/TOO_MANY_REDIRECTS/i.test(e)) return 'it keeps redirecting in a loop, so the browser gives up';
  if (/^timeout|TIMED_OUT/i.test(e)) return 'it did not finish loading in time';
  if (/NAME_NOT_RESOLVED|ENOTFOUND|dns/i.test(e)) return 'the domain name could not be found';
  if (/CONNECTION_REFUSED|ECONNREFUSED/i.test(e)) return 'the server refused the connection';
  if (/CONNECTION_(RESET|CLOSED)|EMPTY_RESPONSE|ECONNRESET|socket hang up/i.test(e)) return 'the server closed the connection without sending the page';
  if (/CERT|SSL|TLS/i.test(e)) return 'the secure connection failed (a certificate problem)';
  if (/^download/i.test(e)) return 'it starts a file download instead of showing a page';
  return `it could not be opened (${clip(e || 'connection failed', 90)})`;
}

function failureWords(status: number | null, error: string | null): string {
  if (status !== null && !error) return `answered with error ${status}`;
  return `could not be opened: ${navErrorWords(error)}`;
}

/** Finding for a start page that cannot be opened. Also used for snapshots blocked as 'unreachable'. */
export function unreachableFinding(snapshot: SiteSnapshot, status: number | null, error: string | null, page: PageSnapshot | null): FindingDraft {
  const url = page?.url ?? snapshot.target.url;
  const evidence: Evidence[] = [{ kind: 'http', url, method: 'BROWSER', status, error: error ?? null }];
  const shot = page ? pageShot(page, undefined, 'What our browser showed when opening the site') : null;
  if (shot) evidence.push(shot);
  return {
    checkKey: 'availability.site_reachable', category: 'availability', fingerprintParts: ['availability.site_reachable'],
    severity: 'critical', confidence: 'confirmed',
    title: status !== null && !error ? `Your website answered with error ${status} when we visited` : 'Your website could not be opened when we visited',
    explanation: `We opened ${shortUrl(url)} in a real browser and it ${failureWords(status, error)}. Nothing else on the site could be checked because of this. This is what we observed from our scanner at the time of the scan; a short outage or a block on automated visitors can look the same.`,
    impact: 'If customers see the same thing, they cannot view any page, find your contact details or book. Search engines may also lower or drop pages that do not load.',
    recommendation: `Open the address yourself on a phone using mobile data (not your office wifi). If it fails there too, contact your hosting provider straight away and check that the domain and hosting are paid and active. ${WHO.host}.`,
    difficulty: 'moderate', pageUrl: url, viewport: 'both', evidence,
    reproSteps: [`Open ${url} in a browser, ideally on a phone using mobile data.`, 'Check whether the page appears or an error is shown.'],
    affectedCount: 1,
  };
}

export const availabilityDetector: Detector = {
  id: 'availability',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    const start = ctx.start;

    /* ---- site_reachable */
    if (!start) {
      checks.push(mkCheck('availability.site_reachable', 'untested', 'No page was captured, so we could not judge whether the site is reachable.'));
    } else if (isLoaded(start)) {
      checks.push(mkCheck('availability.site_reachable', 'passed', `The start page opened normally (status ${start.status}).`, { url: start.url, status: start.status }));
    } else if (classifyStatus(start.status, start.navError, true) === 'inconclusive') {
      checks.push(mkCheck('availability.site_reachable', 'untested',
        `The start page answered in a way we cannot judge (${start.status ?? clip(start.navError, 60)}); this often means automated visitors are blocked or the request timed out.`,
        { url: start.url, status: start.status, error: start.navError }));
    } else {
      const f = unreachableFinding(snapshot, start.status, start.navError, start);
      findings.push(f);
      checks.push(mkCheck('availability.site_reachable', 'failed', `The start page ${failureWords(start.status, start.navError)}.`, { url: start.url, status: start.status, error: start.navError }));
    }

    /* ---- pages_load */
    const others = ctx.pages.filter((p) => p !== start);
    const own: FindingDraft[] = [];
    let inconclusive = 0;
    const missingLinked: string[] = [];
    // Call-to-action buttons that lead to a page, so a broken key page can point at the button finding too.
    const ctaByDest = new Map<string, string[]>();
    for (const x of ctaCandidates(ctx)) {
      const href = clean(x.control.href);
      if (!/^https?:/i.test(href)) continue;
      const k = normUrl(href);
      ctaByDest.set(k, uniq([...(ctaByDest.get(k) ?? []), clean(x.control.text)].filter(Boolean)));
    }
    for (const p of others) {
      if (isLoaded(p)) continue;
      // The page started but did not finish loading in time (or never answered): real when it happens, but a
      // slow moment can look the same, so it is reported as suspected and the visitor is asked to try it.
      if (p.navError && /^timeout|TIMED_OUT/i.test(p.navError)) {
        own.push({
          checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'timeout', pathOf(p.url)],
          severity: 'medium', confidence: 'suspected',
          title: `${upperFirst(placeOf(p))} did not finish loading when we tried`,
          explanation: `When we opened ${shortUrl(p.url)} ${p.status !== null ? `the server started answering (status ${p.status}) but the page` : 'the page'} had still not finished loading when our time limit ran out.${p.discoveredFrom ? ` The page is linked from ${shortUrl(p.discoveredFrom)}.` : ''} This can be a temporary slowdown, so please open it yourself.`,
          impact: 'Visitors who open this page wait without seeing it finish, and most will leave before it does.',
          recommendation: `Open the page yourself. If it hangs for you too, ask your web developer or host to look at what the page waits for (a slow database query, a file that never arrives). ${WHO.host}.`,
          difficulty: 'moderate', pageUrl: p.url, viewport: 'both',
          evidence: [{ kind: 'http', url: p.url, method: 'BROWSER', status: p.status, error: p.navError, ...(p.discoveredFrom ? { foundOn: p.discoveredFrom } : {}) }],
          reproSteps: compact([p.discoveredFrom ? `Open ${p.discoveredFrom}.` : null, `Open ${p.url} in a browser.`, 'Wait and check whether the page finishes loading.']),
          affectedCount: 1,
        });
        continue;
      }
      const state = classifyStatus(p.status, p.navError, true);
      if (state === 'inconclusive') { inconclusive++; continue; }
      // A missing page (404/410) that we reached through a link is a broken link: reported once, under links
      // (key pages such as contact or booking stay here, as critical).
      if (reportedAsBrokenLink(p)) { missingLinked.push(p.url); continue; }
      const key = isKeyPage(p);
      const missing = p.status === 404 || p.status === 410;
      const serverError = p.status !== null && p.status >= 500;
      const ctaTexts = uniq([...(ctaByDest.get(normUrl(p.url)) ?? []), ...(ctaByDest.get(normUrl(p.finalUrl || p.url)) ?? [])]);
      own.push({
        checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'error', pathOf(p.url)],
        severity: key ? 'critical' : 'high', confidence: 'confirmed',
        title: `${upperFirst(placeOf(p))} ${p.status === null || p.navError ? 'does not open' : missing ? `is missing ("not found", ${p.status})` : serverError ? `shows a server error (${p.status})` : `shows an error (${p.status})`}`,
        explanation: `When we opened ${shortUrl(p.url)} it ${failureWords(p.status, p.navError)} instead of showing the page.${p.discoveredFrom ? ` The page is linked from ${shortUrl(p.discoveredFrom)}.` : ''}`
          + (ctaTexts.length ? ` It is also where the ${ctaTexts.map((t) => q(t, 40)).join(' and ')} button leads, which is reported separately under call-to-action buttons; one fix solves both.` : '')
          + ' This is what our browser received during the scan.',
        impact: key
          ? 'Visitors who try to reach this page cannot complete what they came for, such as getting in touch, booking or paying.'
          : 'Visitors who follow a link to this page hit an error, which makes the site look broken and can send them elsewhere.',
        recommendation: missing
          ? `Open the page yourself to confirm. If it was removed or renamed, restore it or point every link and button that leads here to the right address. ${WHO.editor}; a redirect from the old address needs ${WHO.developer.replace(/^This usually needs /, '')}.`
          : `Open the page yourself to confirm. ${serverError ? 'A server error usually comes from the website software or hosting rather than the page content: check recent changes or plugin updates, and ask for the server error log.' : 'Check whether the page is protected or restricted by mistake.'} ${WHO.host}.`,
        difficulty: 'moderate', pageUrl: p.url, viewport: 'both',
        evidence: compact<Evidence>([
          { kind: 'http', url: p.url, method: 'BROWSER', status: p.status, error: p.navError, ...(p.discoveredFrom ? { foundOn: p.discoveredFrom } : {}) },
          pageShot(p, undefined, 'What our browser showed for this page'),
        ]),
        reproSteps: compact([p.discoveredFrom ? `Open ${p.discoveredFrom}.` : null, `Open ${p.url} in a browser.`, 'An error appears instead of the page.']),
        affectedCount: 1,
      });
    }
    for (const p of ctx.loaded) {
      if (!isSoft404(p)) continue;
      const key = isKeyPage(p);
      own.push({
        checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'soft404', pathOf(p.url)],
        severity: key ? 'high' : 'medium', confidence: 'suspected',
        title: `${upperFirst(placeOf(p))} appears to show a "page not found" message`,
        explanation: `This page loads, but its title or text reads like a "not found" page (title: "${clip(p.title, 70)}").${p.discoveredFrom ? ` It is linked from ${shortUrl(p.discoveredFrom)}.` : ''} We judge this from the wording, so please check it by eye.`,
        impact: 'Visitors following a link to this page may find nothing useful there, and search engines can treat such pages as low quality.',
        recommendation: `Open the page. If it really is an error page, restore the content or update the links that point to it. ${WHO.editor}.`,
        difficulty: 'easy', pageUrl: p.url, viewport: 'both',
        evidence: compact<Evidence>([
          { kind: 'text', label: 'Page title', value: clip(p.title, 160) || '(empty)', sourceUrl: p.url },
          { kind: 'text', label: 'Visible text (start)', value: clip(p.text, 220) || '(empty)', sourceUrl: p.url },
          pageShot(p, undefined, 'The page as our browser rendered it'),
        ]),
        reproSteps: compact([p.discoveredFrom ? `Open ${p.discoveredFrom} and follow the link to this page, or` : null, `Open ${p.url} in a browser.`, 'Check whether real content or a "not found" message is shown.']),
        affectedCount: 1,
      });
    }
    const pageFindings = capFindings(own, (rest) => ({
      checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'more'],
      severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
      title: `${plural(rest.length, 'more page')} did not load properly`,
      explanation: `Besides the pages listed separately, ${plural(rest.length, 'further page')} showed an error or a "not found" message: ${listUrls(rest.map((f) => f.pageUrl ?? ''), 5)}.`,
      impact: 'Each of these is a dead end for a visitor who lands on it.',
      recommendation: `Work through the list: restore each page or remove the links to it. ${WHO.developer}.`,
      difficulty: 'moderate', viewport: 'both',
      evidence: rest.flatMap((f) => f.evidence.filter((e) => e.kind === 'http' || e.kind === 'text').slice(0, 1)).slice(0, 20),
      reproSteps: ['Open each listed address in a browser.', 'Check whether the page content appears.'],
      affectedCount: rest.length,
    }));
    findings.push(...pageFindings);
    const evaluated = others.length - inconclusive;
    const details = { pagesChecked: others.length, errorPages: own.filter((f) => f.confidence === 'confirmed').length, suspectedNotFoundPages: own.filter((f) => f.confidence === 'suspected').length, inconclusive, missingPagesReportedAsBrokenLinks: missingLinked.length };
    if (ctx.pages.length === 0 || (others.length === 0 && (!start || !isLoaded(start)))) {
      checks.push(mkCheck('availability.pages_load', 'untested', 'No further pages could be visited.', details));
    } else if (own.length > 0) {
      checks.push(mkCheck('availability.pages_load', statusFromFindings(own),
        `${plural(own.length, 'page')} of ${ctx.pages.length} visited showed an error or a "not found" message.`, details));
    } else if (others.length > 0 && evaluated === 0) {
      checks.push(mkCheck('availability.pages_load', 'untested', 'The other pages answered in a way we could not judge (for example blocked or timed out).', details));
    } else {
      const extra = compact([
        missingLinked.length ? `${plural(missingLinked.length, 'missing page')} reached through links ${missingLinked.length === 1 ? 'is' : 'are'} reported under broken links` : null,
        inconclusive ? `${plural(inconclusive, 'page')} could not be judged` : null,
      ]).join('; ');
      checks.push(mkCheck('availability.pages_load', 'passed',
        `${others.length === 0 ? 'The only page visited loaded' : `${every(ctx.pages.length - inconclusive - missingLinked.length, 'page we could judge', 'pages we could judge')} loaded`} without server errors${extra ? ` (${extra})` : ''}.`, details));
    }

    /* ---- https */
    const targetUrl = parseUrl(start?.url ?? snapshot.target.url);
    const finalUrl = parseUrl(start?.finalUrl ?? start?.url ?? snapshot.target.url);
    if (!start || !isLoaded(start) || !targetUrl || !finalUrl) {
      checks.push(mkCheck('availability.https', 'untested', 'The start page did not load, so the connection type could not be checked.'));
    } else if (isLocalHost(finalUrl.hostname)) {
      checks.push(mkCheck('availability.https', 'not_applicable', 'Local test address: HTTPS is not expected here.'));
    } else if (finalUrl.protocol === 'https:') {
      checks.push(mkCheck('availability.https', 'passed', 'The site is served over a secure HTTPS connection.', { finalUrl: start.finalUrl }));
    } else {
      const downgraded = targetUrl.protocol === 'https:';
      findings.push({
        checkKey: 'availability.https', category: 'availability', fingerprintParts: ['availability.https'],
        severity: 'high', confidence: 'confirmed',
        title: downgraded ? 'Your secure address sends visitors to an insecure (http) page' : 'Your website is not served over a secure connection (HTTPS)',
        explanation: downgraded
          ? `We opened ${shortUrl(start.url)} over HTTPS and were redirected to ${start.finalUrl}, which is plain http. Browsers label such pages "Not secure".`
          : `The site loaded at ${start.finalUrl} over plain http and did not move us to an https address. Browsers label such pages "Not secure" in the address bar.`,
        impact: 'A "Not secure" label can put visitors off, especially before filling in a form. Information typed into forms travels unencrypted, and search engines prefer secure sites.',
        recommendation: `Ask your hosting provider to enable a (usually free) SSL certificate and to redirect all http addresses to https. ${WHO.host}.`,
        difficulty: 'moderate', pageUrl: start.url, viewport: 'both',
        evidence: compact<Evidence>([
          { kind: 'http', url: start.finalUrl || start.url, method: 'BROWSER', status: start.status },
          start.redirectChain.length > 0 ? { kind: 'text', label: 'Redirects followed', value: clip([...start.redirectChain, start.finalUrl].join(' -> '), 400), sourceUrl: start.url } : null,
        ]),
        reproSteps: [`Open ${start.url} in a browser.`, 'Look at the address bar: it shows "Not secure" or an address starting with http://.'],
        affectedCount: 1,
      });
      checks.push(mkCheck('availability.https', 'failed', downgraded ? 'The https address redirects to an insecure http page.' : 'The site is served over plain http without a secure connection.', { finalUrl: start.finalUrl }));
    }

    return { checks, findings };
  },
};
