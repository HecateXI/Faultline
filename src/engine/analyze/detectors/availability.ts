import type { CheckResult, Detector, Evidence, FindingDraft, PageSnapshot, SiteSnapshot } from '../../types';
import {
  WHO, capFindings, classifyStatus, navErrorWords, clean, clip, compact, ctaCandidates, every, getCtx, isKeyPage, isLoaded, isLocalHost, isSoft404, isTemporaryStatus, listUrls, mkCheck,
  normUrl, pageShot, parseUrl, pathOf, placeOf, plural, q, reportedAsBrokenLink, shortUrl, statusFromFindings, uniq, upperFirst, worst,
} from '../util';

function failureWords(status: number | null, error: string | null): string {
  if (status !== null && !error) return `answered with error ${status}`;
  return `could not be opened: ${navErrorWords(error)}`;
}

/**
 * A start page that did not open in a way that may well be temporary (it timed out, the connection was reset, or the
 * server said "temporarily unavailable" / "bad gateway"). Real when it happens, but one observation is not proof
 * that customers cannot reach the site, so it is suspected.
 */
export function isTransientFailure(status: number | null, error: string | null): boolean {
  if (status !== null && !error) return isTemporaryStatus(status);
  return classifyStatus(status, error, true) === 'inconclusive';
}

/** Finding for a start page that cannot be opened. Also used for snapshots blocked as 'unreachable'. */
export function unreachableFinding(snapshot: SiteSnapshot, status: number | null, error: string | null, page: PageSnapshot | null): FindingDraft {
  const url = page?.url ?? snapshot.target.url;
  const evidence: Evidence[] = [{ kind: 'http', url, method: 'BROWSER', status, error: error ?? null }];
  const shot = page ? pageShot(page, undefined, 'What our browser showed when opening the site') : null;
  if (shot) evidence.push(shot);
  const transient = isTransientFailure(status, error);
  // An https address that refuses connections or fails the secure handshake is how a site that only works over
  // plain http looks, and most browsers then fall back to http by themselves. We cannot tell which it is.
  const httpsOnlyFailure = !transient && status === null && parseUrl(url)?.protocol === 'https:' && /CONNECTION_REFUSED|ECONNREFUSED|CERT|SSL|TLS/i.test(error ?? '');
  const uncertain = transient || httpsOnlyFailure;
  return {
    checkKey: 'availability.site_reachable', category: 'availability', fingerprintParts: ['availability.site_reachable'],
    severity: 'critical', confidence: uncertain ? 'suspected' : 'confirmed',
    title: transient
      ? (status !== null && !error ? `Your website answered "temporarily unavailable" (error ${status}) when we visited` : 'Your website did not finish loading when we visited')
      : httpsOnlyFailure ? 'Your website\'s secure (https) address could not be opened when we visited'
        : status !== null && !error ? `Your website answered with error ${status} when we visited` : 'Your website could not be opened when we visited',
    explanation: httpsOnlyFailure
      ? `We opened ${shortUrl(url)} over a secure (https) connection in a real browser and it ${failureWords(status, error)}. Nothing else on the site could be checked because of this. A site that only works over plain http looks exactly like this, and many browsers then quietly fall back to http, so visitors may still reach it; anyone who follows an https link gets an error or a security warning. Please open the address yourself.`
      : transient
      ? `We opened ${shortUrl(url)} in a real browser and it ${failureWords(status, error)}. Nothing else on the site could be checked because of this. This kind of answer is often temporary (a busy or restarting server, maintenance, or a block on automated visitors), so we cannot say whether customers see the same: please open the site yourself.`
      : `We opened ${shortUrl(url)} in a real browser and it ${failureWords(status, error)}. Nothing else on the site could be checked because of this. This is what we observed from our scanner at the time of the scan; a short outage or a block on automated visitors can look the same.`,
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
      checks.push(mkCheck('availability.site_reachable', statusFromFindings([f]), `The start page ${failureWords(start.status, start.navError)}${f.confidence === 'suspected' ? ' (often temporary, so not confirmed)' : ''}.`, { url: start.url, status: start.status, error: start.navError }));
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
          impact: 'Visitors who open this page wait without seeing it finish, and many will leave before it does.',
          recommendation: `Open the page yourself. If it hangs for you too, ask your web developer or host to look at what the page waits for (a slow database query, a file that never arrives). ${WHO.host}.`,
          difficulty: 'moderate', pageUrl: p.url, viewport: 'both',
          evidence: [{ kind: 'http', url: p.url, method: 'BROWSER', status: p.status, error: p.navError, ...(p.discoveredFrom ? { foundOn: p.discoveredFrom } : {}) }],
          reproSteps: compact([p.discoveredFrom ? `Open ${p.discoveredFrom}.` : null, `Open ${p.url} in a browser.`, 'Wait and check whether the page finishes loading.']),
          affectedCount: 1,
        });
        continue;
      }
      // "Bad gateway" / "temporarily unavailable" / "gateway timeout": temporary by definition (maintenance mode, an
      // overloaded server, a firewall answering automated visitors), so one observation is a signal, not proof.
      if (!p.navError && isTemporaryStatus(p.status)) {
        const key = isKeyPage(p);
        own.push({
          checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'temporary', pathOf(p.url)],
          severity: key ? 'high' : 'medium', confidence: 'suspected',
          title: `${upperFirst(placeOf(p))} answered "temporarily unavailable" (error ${p.status}) when we tried`,
          explanation: `When we opened ${shortUrl(p.url)} the server answered with error ${p.status} instead of the page.${p.discoveredFrom ? ` The page is linked from ${shortUrl(p.discoveredFrom)}.` : ''} This answer means the server could not deliver the page at that moment; it is often temporary (maintenance, a busy server, or a block on automated visitors), so please open the page yourself.`,
          impact: key
            ? 'If visitors get the same answer, they cannot complete what they came for on this page, such as getting in touch, booking or paying.'
            : 'If visitors get the same answer, they hit an error instead of the page they wanted.',
          recommendation: `Open the page yourself, ideally a few times. If the error keeps coming back, ask your host or web developer to check the server error log for this address. ${WHO.host}.`,
          difficulty: 'moderate', pageUrl: p.url, viewport: 'both',
          evidence: compact<Evidence>([
            { kind: 'http', url: p.url, method: 'BROWSER', status: p.status, error: null, ...(p.discoveredFrom ? { foundOn: p.discoveredFrom } : {}) },
            pageShot(p, undefined, 'What our browser showed for this page'),
          ]),
          reproSteps: compact([p.discoveredFrom ? `Open ${p.discoveredFrom}.` : null, `Open ${p.url} in a browser.`, 'Check whether the page appears or an error is shown.']),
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
      // We open a checkout step with an empty basket (we never add products): the error is real for anyone who opens
      // it like that, but a customer with a full basket may not get it, so it is not rated as a blocked purchase.
      const emptyBasket = p.pageType === 'checkout' && serverError;
      own.push({
        checkKey: 'availability.pages_load', category: 'availability', fingerprintParts: ['availability.pages_load', 'error', pathOf(p.url)],
        severity: key && !emptyBasket ? 'critical' : 'high', confidence: 'confirmed',
        title: `${upperFirst(placeOf(p))} ${p.status === null || p.navError ? 'does not open' : missing ? `is missing ("not found", ${p.status})` : serverError ? `shows a server error (${p.status})` : `shows an error (${p.status})`}`,
        explanation: `When we opened ${shortUrl(p.url)} it ${failureWords(p.status, p.navError)} instead of showing the page.${p.discoveredFrom ? ` The page is linked from ${shortUrl(p.discoveredFrom)}.` : ''}`
          + (ctaTexts.length ? ` It is also where the ${ctaTexts.map((t) => q(t, 40)).join(' and ')} button leads, which is reported separately under call-to-action buttons; one fix solves both.` : '')
          + ' This is what our browser received during the scan.'
          + (emptyBasket ? ' We never add products during a scan, so we opened it with an empty basket; please also test it with a product in the basket.' : ''),
        impact: emptyBasket
          ? 'Anyone who opens the checkout without a full basket sees an error page; if customers with a full basket get it too, they cannot pay.'
          : key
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
      // When we were given an http:// address we only saw that it does not switch to https: we did not try https
      // ourselves, so we do not claim the site has no secure version (only that visitors are not moved to it).
      findings.push({
        checkKey: 'availability.https', category: 'availability', fingerprintParts: ['availability.https'],
        severity: downgraded ? 'high' : 'medium', confidence: 'confirmed',
        title: downgraded ? 'Your secure address sends visitors to an insecure (http) page' : 'Your website does not switch visitors to a secure (https) connection',
        explanation: downgraded
          ? `We opened ${shortUrl(start.url)} over HTTPS and were redirected to ${start.finalUrl}, which is plain http. Browsers label such pages "Not secure".`
          : `We opened ${start.url} and the site stayed on plain http instead of redirecting to an https address. Browsers label such pages "Not secure" in the address bar. We did not test whether a secure version of the site exists; if it does, only the redirect to it is missing.`,
        impact: 'A "Not secure" label can put visitors off, especially before filling in a form. Information typed into forms travels unencrypted, and search engines prefer secure sites.',
        recommendation: downgraded
          ? `Ask your hosting provider to remove the redirect from https to http and to redirect all http addresses to https instead. ${WHO.host}.`
          : `Ask your hosting provider to make sure the site has a (usually free) SSL certificate and to redirect all http addresses to https. ${WHO.host}.`,
        difficulty: 'moderate', pageUrl: start.url, viewport: 'both',
        evidence: compact<Evidence>([
          { kind: 'http', url: start.finalUrl || start.url, method: 'BROWSER', status: start.status },
          start.redirectChain.length > 0 ? { kind: 'text', label: 'Redirects followed', value: clip([...start.redirectChain, start.finalUrl].join(' -> '), 400), sourceUrl: start.url } : null,
        ]),
        reproSteps: [`Open ${start.url} in a browser.`, 'Look at the address bar: it shows "Not secure" or an address starting with http://.'],
        affectedCount: 1,
      });
      checks.push(mkCheck('availability.https', 'failed', downgraded ? 'The https address redirects to an insecure http page.' : 'The http address stays on plain http and does not redirect to https.', { finalUrl: start.finalUrl }));
    }

    return { checks, findings };
  },
};
