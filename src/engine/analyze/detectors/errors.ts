import type { CheckResult, Detector, Evidence, FailedRequest, FindingDraft, InteractiveRef, PageSnapshot, Severity, Viewport } from '../../types';
import {
  KEY_PAGE_TYPES, WHO, capFindings, clean, clip, cmpStr, compact, controlShot, getCtx, hostOf, isNoiseHost, isSoft404, listUrls, mkCheck,
  normUrl, pageLabel, pageShot, parseUrl, pathOf, placeOf, plural, q, shortUrl, statusFromFindings, uniq, upperFirst, viewsOf, worst, type Ctx,
} from '../util';

/** Volatile parts (numbers, hex ids, query strings) removed so the same error groups across pages and scans. */
export function errorSignature(text: string): string {
  return clean(text).toLowerCase()
    .replace(/https?:\/\/[^\s)'"]+/g, (u) => { const p = parseUrl(u.replace(/:\d+:\d+$/, '')); return p ? `${p.host}${p.pathname}` : u; })
    // Any token containing a digit (line numbers, hex / uuid / request ids, counters) is volatile.
    .replace(/[\w-]*\d[\w-]*/g, '#').slice(0, 160);
}

const NOT_FOUND_TEXT = /\b404\b|not found|niet gevonden|introuvable|non trouv|nicht gefunden/i;
/**
 * Technical error output that ordinary writing never contains: PHP / ASP.NET error headers, file paths with line
 * numbers, SQL state codes, stack frames. Text like this on a page is a malfunction, whatever the page is about.
 */
export const STRONG_ERROR_TEXT = /\bon line\s+\d+|SQLSTATE\[|\bORA-\d{5}\b|\bmysqli?_\w+\(\)|\bpg_query\(\)|error establishing a database connection|Traceback \(most recent call last\)|\bStack trace:|(?:^|\s)#\d+\s+\/[\w/.-]+\.php\(\d+\)|Server Error in '[^']*' Application|^\s*(?:PHP\s+)?(?:Fatal|Parse) error\s*:|\b(?:Fatal error|Parse error|Warning|Notice|Deprecated)\s*:.{0,300}\.php\b|\bat\s+(?:[\w$.<>[\] ]+\s+\()?(?:https?|file|webpack):\/\/\S+:\d+:\d+|\.(?:php|py|rb|java|cs|aspx?)(?::\d+\b|\(\d+\)|", line \d+)/i;
/** The words that made a line look like an error, to see where they sit in it. */
const ERROR_PHRASE = /something went wrong|application error|unexpected error|whoops|er is (?:een fout|iets mis)gegaan|une erreur|ein fehler|\b(?:Type|Reference|Syntax|Range)Error\b|\buncaught\b|database (?:error|connection)|could not connect to (?:the )?database|databasefout|erreur de base|datenbankfehler|not found|niet gevonden|introuvable|nicht gefunden|internal server error|bad gateway|service (?:temporarily )?unavailable|gateway time-?out|\bundefined\b|\bNaN\b|\bnull\b|\[object Object\]|\{\{|\{%|<%|\$\{|\b5\d\d\b|\b404\b/i;
/**
 * Error-looking wording without technical output ("Something went wrong", "Application error", "{{ price }}") is only
 * a message when it stands on its own: a short line, or the error words opening a sentence. The same words inside
 * ordinary prose ("we offer application error monitoring", an FAQ question) are content, not a malfunction.
 */
export function looksLikeErrorMessage(text: string): boolean {
  const t = clean(text);
  if (/\?\s*$/.test(t)) return false; // a question, e.g. an FAQ entry
  const words = t.split(/\s+/).filter(Boolean).length;
  if (words <= 8) return true;
  if (words > 30) return false;
  const m = ERROR_PHRASE.exec(t);
  if (!m) return false;
  const before = t.slice(0, m.index);
  return before.trim() === '' || /[.!:]\s*$/.test(before) || /^\W*(?:oops|whoops|sorry|sorry,|error|fout|erreur|fehler)\W*$/i.test(before);
}
const BENIGN_PAGE_ERROR = /resizeobserver loop|^script error\.?$|non-error promise rejection captured|^cancel(l)?ed$|aborterror|the user aborted a request|^load failed$|chrome-extension:\/\//i;
const ERROR_CRITICAL_TYPES = KEY_PAGE_TYPES; // home, contact, booking, checkout

/* ------------------------------------------------------------------ visible error text */

function visibleErrorCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const groups = new Map<string, Array<{ page: PageSnapshot; viewport: Viewport; text: string; selector: string; strong: boolean }>>();
  let pagesInspected = 0, skippedNotFound = 0, skippedProse = 0;
  for (const p of ctx.loaded) {
    const views = viewsOf(p);
    if (views.length === 0) continue;
    pagesInspected++;
    const soft404 = isSoft404(p);
    const seen = new Set<string>();
    for (const [vp, v] of views) {
      for (const e of v.visibleErrorTexts) {
        const text = clean(e.text);
        if (!text) continue;
        // A page that already reads as "page not found" is reported once, under availability.pages_load.
        if (soft404 && NOT_FOUND_TEXT.test(text)) { skippedNotFound++; continue; }
        const strong = STRONG_ERROR_TEXT.test(text);
        if (!strong && !looksLikeErrorMessage(text)) { skippedProse++; continue; }
        const sig = errorSignature(text);
        if (seen.has(sig)) continue;
        seen.add(sig);
        groups.set(sig, [...(groups.get(sig) ?? []), { page: p, viewport: vp, text, selector: e.selector, strong }]);
      }
    }
  }
  const own: FindingDraft[] = [];
  for (const [sig, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const pages = uniq(hits.map((h) => h.page.url));
    const keyHit = hits.find((h) => ERROR_CRITICAL_TYPES.includes(h.page.pageType) || h.page === ctx.home);
    const h = keyHit ?? hits[0]!;
    // Confirmed only for technical error output (file paths, line numbers, SQL codes, stack traces); a message that
    // merely reads like an error ("Something went wrong", "{{ price }}") is suspected and one step less severe.
    const certain = hits.some((x) => x.strong);
    const severity: Severity = certain ? (keyHit ? 'critical' : 'high') : (keyHit ? 'high' : 'medium');
    own.push({
      checkKey: 'errors.visible_error_text', category: 'errors', fingerprintParts: ['errors.visible_error_text', sig],
      severity, confidence: certain ? 'confirmed' : 'suspected',
      title: certain ? `Visitors see an error message on ${placeOf(h.page)}: ${q(h.text, 60)}` : `${upperFirst(placeOf(h.page))} shows text that looks like an error message: ${q(h.text, 60)}`,
      explanation: `The ${pageLabel(h.page)}${pages.length > 1 ? ` and ${plural(pages.length - 1, 'other page')}` : ''} show${pages.length > 1 ? '' : 's'} the text ${q(h.text, 140)} to visitors. ${certain
        ? 'This is technical error output from the website software (it names program files, line numbers or database codes), not intended content.'
        : 'This reads like an error message from the website software rather than intended content, but the wording alone cannot prove it, so please look at the page.'}`,
      impact: keyHit
        ? 'An error message on one of your most important pages makes visitors doubt the business and can stop them from getting in touch, booking or buying. Part of the page may also be missing behind the error.'
        : 'Error messages make the site look broken and can hide the content that should be shown in their place.',
      recommendation: `Show this message to your web developer: it usually points to a broken plugin, theme or database connection. Until it is fixed, hiding the broken section may be better than showing the error. ${WHO.developer}.`,
      difficulty: 'moderate', pageUrl: h.page.url, viewport: uniq(hits.map((x) => x.viewport)).length > 1 ? 'both' : h.viewport,
      evidence: compact<Evidence>([
        { kind: 'text', label: 'Error text shown to visitors', value: clip(h.text, 300), sourceUrl: h.page.url },
        h.selector ? { kind: 'element', selector: h.selector, pageUrl: h.page.url, note: 'Element containing the error text' } : null,
        pageShot(h.page, h.viewport, 'The page showing the error message'),
        ...hits.filter((x) => x !== h).slice(0, 4).map((x): Evidence => ({ kind: 'text', label: 'Same error on another page', value: clip(x.text, 200), sourceUrl: x.page.url })),
      ]),
      reproSteps: [`Open ${h.page.url}${h.viewport === 'mobile' ? ' on a phone' : ''}.`, `Look for the text ${q(h.text, 80)}${h.selector ? '' : ' on the page'}.`],
      affectedCount: pages.length,
    });
  }
  const findings = capFindings(own, (rest) => ({
    checkKey: 'errors.visible_error_text', category: 'errors', fingerprintParts: ['errors.visible_error_text', 'more'],
    severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
    title: `${plural(rest.length, 'more error message')} are visible on your pages`,
    explanation: `Besides the errors listed separately, ${plural(rest.length, 'further error message')} were visible to visitors. They are listed in the evidence.`,
    impact: 'Each visible error makes the site look broken.',
    recommendation: `Share the list with your web developer. ${WHO.developer}.`,
    difficulty: 'moderate', viewport: 'both',
    evidence: rest.map((f) => f.evidence[0]!).slice(0, 15),
    reproSteps: ['Open each page listed in the evidence.', 'Look for the error text quoted there.'],
    affectedCount: rest.length,
  }));
  const details = { pagesInspected, distinctErrors: groups.size, notFoundTextsReportedUnderAvailability: skippedNotFound, errorWordsInOrdinaryTextIgnored: skippedProse };
  const check = pagesInspected === 0
    ? mkCheck('errors.visible_error_text', 'untested', 'No rendered page view was captured, so visible error messages could not be looked for.', details)
    : own.length
      ? mkCheck('errors.visible_error_text', statusFromFindings(own), `${plural(groups.size, 'error message')} visible on ${plural(uniq(Array.from(groups.values()).flat().map((h) => h.page.url)).length, 'page')}${own.some((f) => f.confidence === 'confirmed') ? '' : ' (wording only, not confirmed)'}.`, details)
      : mkCheck('errors.visible_error_text', 'passed', `No error messages were visible on the ${plural(pagesInspected, 'page')} we rendered.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ uncaught script errors */

function deadImportantControls(p: PageSnapshot): Array<{ viewport: Viewport; control: InteractiveRef }> {
  const nav = new Set(p.links.filter((l) => l.inNav).map((l) => l.selector));
  const out: Array<{ viewport: Viewport; control: InteractiveRef }> = [];
  for (const [vp, v] of viewsOf(p)) {
    for (const c of v.interactive) {
      if (c.visible && !c.disabled && c.deadControlHint && (c.purpose !== 'other' || c.isPrimaryCta || nav.has(c.selector))) out.push({ viewport: vp, control: c });
    }
  }
  return out;
}

function sourceOf(message: string): string | undefined {
  // The collector appends the script location of the first stack frame as "    at <url>:<line>:<col>".
  const frame = /\n\s*at\s+\(?(https?:\/\/[^\s()'"]+?)(?::\d+){1,2}\)?\s*$/m.exec(message);
  if (frame) return frame[1];
  const m = /(https?:\/\/[^\s)'"]+?)(?::\d+){1,2}(?=[\s)]|$)/.exec(message) ?? /(https?:\/\/[^\s)'"]+)/.exec(message);
  return m ? m[1] : undefined;
}

function scriptErrorCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const groups = new Map<string, Array<{ page: PageSnapshot; viewport: Viewport; message: string; sourceUrl?: string; afterOurBlock: boolean }>>();
  let pagesInspected = 0, ignored = 0;
  for (const p of ctx.loaded) {
    const views = viewsOf(p);
    if (views.length === 0) continue;
    pagesInspected++;
    const seen = new Set<string>();
    for (const [vp, v] of views) {
      // When our own safety guard refused a script, data request or connection the page asked for, a later crash
      // ("X is not defined", "Failed to fetch") may be our doing, not the site's.
      const afterOurBlock = v.failedRequests.some((r) => r.blockedByGuard && ['script', 'xhr', 'fetch', 'websocket', 'other'].includes(r.resourceType));
      for (const raw of v.pageErrors) {
        const message = clean(raw);
        const firstLine = clean(String(raw).split('\n')[0]);
        const src = sourceOf(String(raw));
        if (!message || BENIGN_PAGE_ERROR.test(firstLine) || isNoiseHost(src)) { ignored++; continue; }
        const sig = errorSignature(firstLine);
        if (seen.has(sig)) continue;
        seen.add(sig);
        groups.set(sig, [...(groups.get(sig) ?? []), { page: p, viewport: vp, message: firstLine, ...(src ? { sourceUrl: src } : {}), afterOurBlock }]);
      }
    }
  }
  const own: FindingDraft[] = [];
  for (const [sig, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const pages = uniq(hits.map((h) => h.page.url));
    // Prefer an occurrence our guard had nothing to do with, on the home page when possible.
    const clean0 = hits.filter((x) => !x.afterOurBlock);
    const pool = clean0.length ? clean0 : hits;
    const h = pool.find((x) => x.page === ctx.home) ?? pool[0]!;
    const dead = deadImportantControls(h.page)[0];
    const third = h.sourceUrl && !ctx.isInternal(h.sourceUrl) ? hostOf(h.sourceUrl) : null;
    // The site's own code (a script file on the site, or a script written into the page) crashed: that is a
    // defect we observed directly, whatever its visible effect. Errors from third-party services, errors whose
    // origin the browser did not report, and errors that followed a request our guard refused stay suspected.
    // A control without detectable action on the same page is context only: two weak signals do not make a
    // confirmed one.
    const ownCode = !!h.sourceUrl && ctx.isInternal(h.sourceUrl) && !h.afterOurBlock;
    const keyPage = ERROR_CRITICAL_TYPES.includes(h.page.pageType);
    own.push({
      checkKey: 'errors.console_errors', category: 'errors', fingerprintParts: ['errors.console_errors', sig],
      severity: ownCode && (keyPage || dead) ? 'medium' : 'low', confidence: ownCode ? 'confirmed' : 'suspected',
      title: ownCode
        ? `A script on ${pages.length > 1 ? `${pages.length} pages` : placeOf(h.page)} stops with an error while loading`
        : `A script on ${pages.length > 1 ? `${pages.length} pages` : placeOf(h.page)} reported an error while loading`,
      explanation: `While loading ${listUrls(pages)} the browser reported an uncaught script error: ${q(h.message, 160)}${third ? ` (from ${third}, a third-party service)` : ownCode ? ` (in your site's own code, ${shortUrl(h.sourceUrl!)})` : ''}. `
        + (h.afterOurBlock ? 'Our scanner had refused one of the requests this page made (we never contact private or forbidden addresses), which may have caused this error, so we do not count it as confirmed. ' : '')
        + (dead
          ? `On the same page the control ${q(dead.control.text || dead.control.selector, 60)} has no destination and no action we could detect; the crashed script may be what should have made it work, but we did not press it to check.`
          : `When a script stops like this, the rest of it does not run, so whatever it was meant to do on the page (for example a switch, menu, form or slider) may not work. ${ownCode ? 'The error itself is certain; which feature it affects is not visible to our scanner, because we did not click anything.' : 'A crashed script does not always affect visitors, and we did not click anything to confirm the effect.'}`),
      impact: dead
        ? 'Visitors who press that control may find that nothing happens, and leave.'
        : 'If the script drives something visitors use, such as a price switch, menu, form or booking widget, that feature may not work for them.',
      recommendation: `Send this error message and the page address to your web developer${third ? `, or to the provider of ${third}` : ''}; they can see it in the browser's developer console. ${WHO.developer}.`,
      difficulty: 'moderate', pageUrl: h.page.url, viewport: uniq(hits.map((x) => x.viewport)).length > 1 ? 'both' : h.viewport,
      evidence: compact<Evidence>([
        { kind: 'console', level: 'error', message: clip(h.message, 500), pageUrl: h.page.url, ...(h.sourceUrl ? { sourceUrl: h.sourceUrl } : {}) },
        ...hits.filter((x) => x !== h).slice(0, 3).map((x): Evidence => ({ kind: 'console', level: 'error', message: clip(x.message, 300), pageUrl: x.page.url, ...(x.sourceUrl ? { sourceUrl: x.sourceUrl } : {}) })),
        dead ? controlShot(h.page, dead.viewport, dead.control, `The control ${q(dead.control.text || dead.control.selector, 40)} that appears to do nothing`) : null,
        dead ? { kind: 'element', selector: dead.control.selector, pageUrl: h.page.url, note: `Control without destination or detectable action: ${clip(dead.control.text, 60) || '(no text)'}` } : null,
      ]),
      reproSteps: compact([
        `Open ${h.page.url} in Chrome or Edge.`,
        'Open the developer console (press F12, then the "Console" tab) and reload the page.',
        `Look for the red error ${q(h.message, 80)}.`,
        dead ? `Then press ${q(dead.control.text || 'the control', 40)} and check whether anything happens.` : null,
      ]),
      affectedCount: pages.length,
    });
  }
  const findings = capFindings(own, (rest) => ({
    checkKey: 'errors.console_errors', category: 'errors', fingerprintParts: ['errors.console_errors', 'more'],
    severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
    title: `${plural(rest.length, 'more script error')} occurred while pages loaded`,
    explanation: `Besides the errors listed separately, ${plural(rest.length, 'further script error')} were reported by the browser. They are listed in the evidence.`,
    impact: 'Script errors can break menus, forms and widgets.',
    recommendation: `Share the list with your web developer. ${WHO.developer}.`,
    difficulty: 'moderate', viewport: 'both',
    evidence: rest.map((f) => f.evidence[0]!).slice(0, 15),
    reproSteps: ['Open each page listed in the evidence with the developer console open (F12).', 'Look for the red error messages.'],
    affectedCount: rest.length,
  }));
  const details = { pagesInspected, distinctErrors: groups.size, ignoredBenignOrThirdPartyTracking: ignored };
  const confirmed = own.some((f) => f.confidence === 'confirmed');
  const check = pagesInspected === 0
    ? mkCheck('errors.console_errors', 'untested', 'No rendered page view was captured, so script errors could not be recorded.', details)
    : own.length
      ? mkCheck('errors.console_errors', confirmed ? 'failed' : 'suspected', `${plural(groups.size, 'distinct script error')} recorded on ${plural(uniq(Array.from(groups.values()).flat().map((h) => h.page.url)).length, 'page')}${confirmed ? ' (at least one in the site\'s own code)' : ' (none confirmed in the site\'s own code)'}.`, details)
      : mkCheck('errors.console_errors', 'passed', `No uncaught script errors were recorded on the ${plural(pagesInspected, 'page')} we rendered.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ failed requests */

const RELEVANT_TYPES = ['script', 'stylesheet', 'xhr', 'fetch'];
const RESOURCE_WORDS: Record<string, string> = { script: 'script file', stylesheet: 'style sheet (design file)', xhr: 'data request', fetch: 'data request' };
/** Data requests answering these are usually "please log in" or rate limiting, not a broken site. */
const DATA_SKIP_STATUS = new Set([401, 403, 407, 429]);

export function isReportableFailedRequest(r: FailedRequest): boolean {
  if (!r.sameOrigin || r.blockedByGuard || isNoiseHost(r.url) || !RELEVANT_TYPES.includes(r.resourceType)) return false;
  if (r.status === null || r.status < 400 || r.status === 999) return false;
  if ((r.resourceType === 'xhr' || r.resourceType === 'fetch') && DATA_SKIP_STATUS.has(r.status)) return false;
  return true;
}

function failedRequestCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const groups = new Map<string, Array<{ page: PageSnapshot; viewport: Viewport; r: FailedRequest }>>();
  let pagesInspected = 0, ignored = 0;
  for (const p of ctx.loaded) {
    const views = viewsOf(p);
    if (views.length === 0) continue;
    pagesInspected++;
    const seen = new Set<string>();
    for (const [vp, v] of views) {
      for (const r of v.failedRequests) {
        if (!isReportableFailedRequest(r)) { ignored++; continue; }
        const k = `${r.resourceType === 'fetch' ? 'xhr' : r.resourceType}|${pathOf(r.url).split('?')[0]}`;
        if (seen.has(k)) continue;
        seen.add(k);
        groups.set(k, [...(groups.get(k) ?? []), { page: p, viewport: vp, r }]);
      }
    }
  }
  const own: FindingDraft[] = [];
  for (const [k, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const h = hits.find((x) => x.page === ctx.home) ?? hits[0]!;
    const pages = uniq(hits.map((x) => x.page.url));
    const type = h.r.resourceType;
    const status = h.r.status as number;
    const data = type === 'xhr' || type === 'fetch';
    // A script or style sheet the page links to that is missing, or a server error, is a defect whatever its visible
    // effect. A data request answered "not found" is often harmless (feature detection, an optional add-on, an empty
    // result), so that stays suspected and one step less severe.
    const certain = !data || status >= 500;
    const severity: Severity = !certain ? 'low' : type === 'script' || type === 'stylesheet' || status >= 500 ? 'high' : 'medium';
    const word = RESOURCE_WORDS[type] ?? 'file';
    own.push({
      checkKey: 'errors.failed_requests', category: 'errors', fingerprintParts: ['errors.failed_requests', k],
      severity, confidence: certain ? 'confirmed' : 'suspected',
      title: !certain ? `A data request on your pages answered "not found" (${status})`
        : data ? `A data request made by your pages fails with error ${status}`
          : status === 404 || status === 410 ? `A ${word} your pages use is missing (error ${status})` : `A ${word} your pages use answers with error ${status}`,
      explanation: `While loading ${listUrls(pages)} the browser requested ${shortUrl(h.r.url)} from your own website and the server answered with error ${status}. ${type === 'stylesheet'
        ? 'Missing style sheets can leave parts of the page unstyled or laid out wrongly.'
        : type === 'script' ? 'A missing script can stop menus, sliders, forms or widgets from working.'
          : certain ? 'A failed data request can leave part of the page empty or stop a feature such as a form or booking calendar from working.'
            : 'Pages sometimes ask for data that is allowed to be missing, so this may have no visible effect; if part of the page stays empty or a feature does not work, this is the likely cause.'}`,
      impact: 'Visitors may see a page that looks or behaves differently from what you intended, without any visible error to explain it.',
      recommendation: (type === 'xhr' || type === 'fetch') && status >= 500
        ? `Ask your web developer to look up this address in the server's error log: a data address that answers with a server error is usually a fault in the website software, a plugin, or a service it relies on. ${WHO.developer}.`
        : `Check whether the file still exists on the server, or remove the reference to it from the page template. This often happens after a plugin or theme update. ${WHO.developer}.`,
      difficulty: 'moderate', pageUrl: h.page.url, viewport: uniq(hits.map((x) => x.viewport)).length > 1 ? 'both' : h.viewport,
      evidence: hits.slice(0, 5).map((x): Evidence => ({ kind: 'http', url: x.r.url, method: 'GET', status: x.r.status, error: x.r.failure, foundOn: x.page.url })),
      reproSteps: [`Open ${h.page.url} in Chrome or Edge.`, 'Open the developer tools (F12), go to the "Network" tab and reload the page.', `Find ${clip(h.r.url.split('/').pop() || h.r.url, 60)}: it is shown in red with status ${status}.`],
      affectedCount: pages.length,
    });
  }
  const findings = capFindings(own, (rest) => ({
    checkKey: 'errors.failed_requests', category: 'errors', fingerprintParts: ['errors.failed_requests', 'more'],
    severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
    title: `${plural(rest.length, 'more file')} from your site answered with an error`,
    explanation: `Besides the files listed separately, ${plural(rest.length, 'further file')} from your own website answered with an error. They are listed in the evidence.`,
    impact: 'Missing files can break the look or behaviour of your pages.',
    recommendation: `Share the list with your web developer. ${WHO.developer}.`,
    difficulty: 'moderate', viewport: 'both',
    evidence: rest.map((f) => f.evidence[0]!).slice(0, 20),
    reproSteps: ['Open each page listed in the evidence with the developer tools open (F12, "Network" tab).', 'Look for the requests shown in red.'],
    affectedCount: rest.length,
  }));
  const details = { pagesInspected, failingFiles: groups.size, ignoredThirdPartyBlockedOrOther: ignored };
  const check = pagesInspected === 0
    ? mkCheck('errors.failed_requests', 'untested', 'No rendered page view was captured, so file requests could not be recorded.', details)
    : own.length
      ? mkCheck('errors.failed_requests', statusFromFindings(own), `${plural(groups.size, 'file')} from your own site answered with an error (scripts, styles or data).`, details)
      : mkCheck('errors.failed_requests', 'passed', `All scripts, styles and data requests to your own site loaded on the ${plural(pagesInspected, 'page')} we rendered (third-party services are not judged).`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ mixed content */

function mixedContentCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const https = ctx.loaded.filter((p) => parseUrl(p.finalUrl || p.url)?.protocol === 'https:');
  if (ctx.loaded.length === 0) return { check: mkCheck('errors.mixed_content', 'untested', 'No page loaded, so insecure content could not be looked for.'), findings: [] };
  if (https.length === 0) return { check: mkCheck('errors.mixed_content', 'not_applicable', 'No page was served over HTTPS, so mixed content does not apply (see "Secure connection").'), findings: [] };
  type Item = { page: PageSnapshot; what: string; url: string; active: boolean; selector?: string };
  const items: Item[] = [];
  for (const p of https) {
    const seen = new Set<string>();
    const add = (it: Item) => { const k = `${it.active}|${normUrl(it.url)}`; if (!seen.has(k)) { seen.add(k); items.push(it); } };
    for (const [, v] of viewsOf(p)) {
      for (const c of v.consoleErrors) {
        if (!/mixed content/i.test(c.text)) continue;
        // Pictures and media the browser quietly upgraded to https load normally: there is nothing for visitors to see.
        if (/automatically upgraded/i.test(c.text)) continue;
        const url = /['"](http:\/\/[^'"]+)['"]/.exec(c.text)?.[1] ?? /(http:\/\/\S+)/.exec(c.text)?.[1] ?? '';
        add({ page: p, what: /image|video|audio/i.test(c.text) ? 'picture or media file' : 'resource', url: url || '(address not shown)', active: !/image|video|audio/i.test(c.text) });
      }
      for (const r of v.failedRequests) if (/^http:\/\//i.test(r.url) && !r.blockedByGuard && !isNoiseHost(r.url)) add({ page: p, what: r.resourceType === 'image' ? 'picture' : r.resourceType, url: r.url, active: r.resourceType !== 'image' && r.resourceType !== 'media' });
    }
    // An http:// picture that displays was upgraded to https by the browser (current browsers do this for pictures),
    // so only pictures that failed to display are a visible consequence.
    for (const img of p.images) if (/^http:\/\//i.test(img.src) && img.visible && !img.loaded) add({ page: p, what: 'picture', url: img.src, active: false, selector: img.selector });
    for (const f of p.forms) if (f.action && /^http:\/\//i.test(f.action)) add({ page: p, what: 'form', url: f.action, active: true, selector: f.selector });
  }
  const findings: FindingDraft[] = [];
  for (const active of [true, false]) {
    const list = items.filter((i) => i.active === active);
    if (!list.length) continue;
    const pages = uniq(list.map((i) => i.page.url));
    const top = list.find((i) => i.page === ctx.home) ?? list[0]!;
    const form = list.some((i) => i.what === 'form');
    findings.push({
      checkKey: 'errors.mixed_content', category: 'errors', fingerprintParts: ['errors.mixed_content', active ? 'active' : 'passive'],
      severity: active ? 'medium' : 'low', confidence: 'confirmed',
      title: active
        ? (form ? 'A form on a secure page is set to send its contents over an insecure connection' : 'Secure pages request scripts or other files over an insecure connection')
        : 'Pictures with insecure (http://) addresses do not display on secure pages',
      explanation: `${plural(pages.length, 'page')} served over HTTPS (${listUrls(pages)}) ${active ? 'use' : 'ask for'} ${plural(list.length, `insecure (http://) ${active ? 'address' : 'picture'}`, `insecure (http://) ${active ? 'addresses' : 'pictures'}`)}, for example ${shortUrl(top.url)}. ${active ? `Browsers block or warn about insecure parts of a secure page${form ? ' and show a warning before a form is sent insecurely' : ''}.` : 'The browser could not show them: pictures on a secure page must also come over a secure connection.'}`,
      impact: active
        ? 'Blocked parts may stop features from working, and a browser warning can put visitors off before they send you their details.'
        : 'Browsers refuse to show these pictures over an insecure connection, so visitors see an empty space instead.',
      recommendation: `Change the listed addresses from http:// to https:// (most hosts and content tools serve both). ${WHO.developer}.`,
      difficulty: 'easy', pageUrl: top.page.url, viewport: 'both',
      evidence: compact<Evidence>([
        ...list.slice(0, 6).map((i): Evidence => (i.selector
          ? { kind: 'element', selector: i.selector, pageUrl: i.page.url, note: `Insecure ${i.what} address: ${clip(i.url, 160)}` }
          : { kind: 'text', label: `Insecure ${i.what} address`, value: clip(i.url, 200), sourceUrl: i.page.url })),
      ]),
      reproSteps: [`Open ${top.page.url} in Chrome.`, 'Open the developer console (F12) and reload the page.', 'Look for "Mixed Content" warnings, or click the padlock icon next to the address.'],
      affectedCount: pages.length,
    });
  }
  const details = { httpsPages: https.length, insecureItems: items.length };
  return {
    check: findings.length
      ? mkCheck('errors.mixed_content', 'failed', `${plural(items.length, 'insecure (http://) resource')} found on ${plural(uniq(items.map((i) => i.page.url)).length, 'secure page')}.`, details)
      : mkCheck('errors.mixed_content', 'passed', `No insecure content was found on the ${plural(https.length, 'secure page')} we visited.`, details),
    findings,
  };
}

export const errorsDetector: Detector = {
  id: 'errors',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const parts = [visibleErrorCheck(ctx), scriptErrorCheck(ctx), failedRequestCheck(ctx), mixedContentCheck(ctx)];
    return { checks: parts.map((p) => p.check), findings: parts.flatMap((p) => p.findings) };
  },
};
