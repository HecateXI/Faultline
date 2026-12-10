import type { CheckResult, ControlPurpose, Detector, Evidence, FindingDraft, InteractiveRef, PageSnapshot, ViewSnapshot, Viewport } from '../../types';
import {
  WHO, capFindings, clean, clip, cmpStr, compact, controlShot, ctaCandidates, destIdentity, findControl, getCtx, hostOf, isKeyPage, listUrls, mkCheck, navErrorWords,
  every, normUrl, pathOf, placeOf, plural, q, reportedAsBrokenLink, shortUrl, statusFromFindings, uniq, verb, viewsOf, worst, type Ctx, type DestResult,
} from '../util';

interface Source { pageUrl: string; text: string; selector: string; inNav: boolean }
interface Dest { url: string; internal: boolean; sources: Source[] }

const KEY_PURPOSES: ControlPurpose[] = ['booking', 'quote', 'checkout', 'contact'];

/** Every distinct http(s) destination linked from the site, with where it is linked from. */
export function collectDestinations(ctx: Ctx): Dest[] {
  const map = new Map<string, Dest>();
  const add = (url: string, internal: boolean, src: Source | null) => {
    const n = normUrl(url);
    let d = map.get(n);
    if (!d) { d = { url, internal, sources: [] }; map.set(n, d); }
    if (src && !d.sources.some((s) => s.pageUrl === src.pageUrl && s.selector === src.selector)) d.sources.push(src);
  };
  for (const p of ctx.loaded) {
    for (const l of p.links) {
      if (l.kind !== 'http') continue;
      add(l.href, l.internal, { pageUrl: p.url, text: clean(l.text), selector: l.selector, inNav: l.inNav });
    }
  }
  // Buttons and other rendered controls with an address are links too (a CTA may not be a plain <a>).
  for (const p of ctx.loaded) {
    for (const [, v] of viewsOf(p)) {
      for (const c of v.interactive) {
        const href = clean(c.href);
        if (!href || !/^https?:/i.test(href)) continue;
        add(href, ctx.isInternal(href), { pageUrl: p.url, text: clean(c.text), selector: c.selector, inNav: false });
      }
    }
  }
  for (const lc of ctx.snapshot.linkChecks) {
    if (lc.kind === 'image') continue;
    add(lc.url, lc.internal, null);
    for (const s of lc.sources) add(lc.url, lc.internal, { pageUrl: s.pageUrl, text: clean(s.text), selector: s.selector, inNav: false });
  }
  for (const p of ctx.pages) {
    if (p.discoveredFrom && p !== ctx.start) add(p.url, true, map.get(normUrl(p.url))?.sources.length ? null : { pageUrl: p.discoveredFrom, text: '', selector: '', inNav: false });
  }
  return Array.from(map.values());
}

function mainText(sources: Source[]): string {
  const counts = new Map<string, number>();
  for (const s of sources) if (s.text) counts.set(s.text, (counts.get(s.text) ?? 0) + 1);
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || cmpStr(a[0], b[0]))[0]?.[0] ?? '';
}

function brokenLinkFinding(ctx: Ctx, key: 'links.internal_broken' | 'links.external_broken', d: Dest, r: DestResult, ctaTexts: string[]): FindingDraft {
  const pagesFrom = uniq(d.sources.map((s) => s.pageUrl));
  const text = mainText(d.sources);
  const inNav = d.sources.some((s) => s.inNav);
  const onHome = !!ctx.home && pagesFrom.includes(ctx.home.url);
  const missing = r.status === 404 || r.status === 410;
  // No HTTP answer at all (refused, DNS, reset): real at the time of the scan, but network failures can be
  // temporary, so these stay suspected and are worded as "did not respond when we tried".
  const noAnswer = r.status === null;
  const target = d.internal ? ctx.pageByUrl.get(normUrl(d.url)) : undefined;
  const keyTarget = !!target && isKeyPage(target);
  const what = r.status !== null ? (missing ? 'a page that does not exist' : `an error page (${r.status})`) : 'an address that did not respond';
  const severity = d.internal ? (keyTarget || inNav || onHome || pagesFrom.length >= 3 ? 'high' : 'medium') : (inNav || pagesFrom.length >= 3 ? 'medium' : 'low');
  const evidence: Evidence[] = [];
  for (const s of d.sources.slice(0, 5)) {
    evidence.push({ kind: 'http', url: d.url, method: r.method, status: r.status, error: r.error, foundOn: s.pageUrl, ...(s.text ? { linkText: clip(s.text, 100) } : {}) });
  }
  if (evidence.length === 0) evidence.push({ kind: 'http', url: d.url, method: r.method, status: r.status, error: r.error });
  const first = d.sources.find((s) => s.selector);
  if (first) {
    const page = ctx.pageByUrl.get(normUrl(first.pageUrl));
    const found = page ? findControl(page, first.selector) : null;
    const shot = page && found ? controlShot(page, found.viewport, found.control, `Where the link ${q(first.text || d.url)} appears`) : null;
    if (shot) evidence.push(shot);
    else evidence.push({ kind: 'element', selector: first.selector, pageUrl: first.pageUrl, note: 'The link element' });
  }
  const from = pagesFrom[0];
  return {
    checkKey: key, category: 'navigation', fingerprintParts: [key, destIdentity(d.url, d.internal)],
    severity, confidence: noAnswer ? 'suspected' : 'confirmed',
    title: noAnswer
      ? (text ? `The link ${q(text)} did not respond when we tried it` : `A link to ${shortUrl(d.url, 50)} did not respond when we tried it`)
      : text
        ? `The link ${q(text)} leads to ${d.internal ? what : `${what} on ${hostOf(d.url)}`}`
        : `A link to ${shortUrl(d.url, 50)} leads to ${what}`,
    explanation: `We requested ${shortUrl(d.url)} and ${r.status !== null ? (missing ? `the server replied that the page does not exist (error ${r.status})` : `the server answered with an error (status ${r.status})`) : `got no answer: ${navErrorWords(r.error)}`}. `
      + (noAnswer ? 'A server that does not answer at all can be a temporary outage, so please try the link yourself. ' : '')
      + (keyTarget && target ? `This is the address of ${placeOf(target)}. ` : '')
      + (pagesFrom.length ? `The link appears on ${plural(pagesFrom.length, 'page')}: ${listUrls(pagesFrom)}.` : 'We found this address while scanning your site, but could not tell which page links to it.')
      + (ctaTexts.length ? ` It is also where the ${ctaTexts.map((t) => q(t, 40)).join(' and ')} button leads, which is reported separately under call-to-action buttons; one fix solves both.` : '')
      + (d.internal ? '' : ' External sites change without notice, so this can break without anything changing on your side.'),
    impact: noAnswer
      ? 'If the other site is not just briefly down, visitors who click this link get an error from their browser instead of the page they wanted.'
      : d.internal
        ? `Visitors who click this link reach a dead end instead of the information they wanted${inNav ? ', and because it sits in your menu or footer it is on show throughout the site' : ''}.`
        : 'Visitors who click this link land on an error at another website, which makes your site look out of date.',
    recommendation: d.internal
      ? `Either restore the missing page or change the link to point to the right address${pagesFrom.length > 1 ? ' (a menu or footer link usually only needs changing once)' : ''}. ${WHO.editor}.`
      : `Find the current address of the page you meant to link to and update the link, or remove it. ${WHO.editor}.`,
    difficulty: 'easy', ...(from ? { pageUrl: from } : {}), viewport: 'both', evidence,
    reproSteps: compact([
      from ? `Open ${from}.` : null,
      text ? `Click the link ${q(text)}.` : `Open ${d.url} directly.`,
      missing ? 'A "not found" page appears.' : noAnswer ? 'Check whether the page opens or the browser reports that the site cannot be reached.' : 'An error appears instead of the page.',
    ]),
    affectedCount: Math.max(1, pagesFrom.length),
  };
}

function summarizeBroken(key: 'links.internal_broken' | 'links.external_broken', rest: FindingDraft[]): FindingDraft {
  const internal = key === 'links.internal_broken';
  return {
    checkKey: key, category: 'navigation', fingerprintParts: [key, 'more'],
    severity: worst(rest.map((f) => f.severity)), confidence: rest.some((f) => f.confidence === 'confirmed') ? 'confirmed' : 'suspected',
    title: `${plural(rest.length, 'more broken link')} to ${internal ? 'pages on your site' : 'other websites'}`,
    explanation: `In addition to the broken links listed separately, ${plural(rest.length, 'more link target')} answered with an error when we requested ${rest.length === 1 ? 'it' : 'them'}. Each is listed in the evidence with the page it was found on.`,
    impact: 'A site with many dead links feels neglected, and visitors give up on finding what they came for.',
    recommendation: `Go through the list and fix or remove each link. If many point into one old section, a redirect from the old addresses to the new ones fixes them in one go. ${WHO.developer} for redirects; single links can be fixed in the site editor.`,
    difficulty: 'moderate', viewport: 'both',
    evidence: compact<Evidence>(rest.map((f) => f.evidence.find((e) => e.kind === 'http'))).slice(0, 25),
    reproSteps: ['Open each "found on" page listed in the evidence.', 'Click the link named there.', 'An error or "not found" page appears.'],
    affectedCount: rest.length,
  };
}

/* ------------------------------------------------------------------ in-page anchors and menus */

/**
 * Fragments that are not section names, so "no element with that id" proves nothing: hash-router routes
 * ("#/shop", "#!/shop"), page-builder actions ("#elementor-action:action=popup:open..."), text fragments
 * ("#:~:text=") and "#top", which browsers scroll to without any target.
 */
export function isNonSectionFragment(fragment: string): boolean {
  let f = fragment.replace(/^#/, '');
  try { f = decodeURIComponent(f); } catch { /* keep raw */ }
  f = f.trim();
  return f === '' || /^top$/i.test(f) || /^[/!]/.test(f) || /[=:&?/\s]/.test(f) || /^(?:elementor-action|popup|modal|lightbox)\b/i.test(f);
}
/** "Skip to content" links: keyboard helpers that are hidden until focused, not something visitors click. */
export const SKIP_LINK_TEXT = /^(?:skip|jump) (?:to|naar)\b|^skip navigation|^(?:ga|spring) naar (?:de )?(?:inhoud|hoofdinhoud)|^aller au contenu|^(?:zum|direkt zum) (?:haupt)?inhalt/i;

/**
 * A menu item that only opens a sub-menu: an empty or "#" menu link directly followed in the page by a menu link
 * that is not visible until the item is hovered or pressed. Classic CSS drop-down menus work this way, without any
 * click handler we could detect.
 */
export function opensSubmenu(p: PageSnapshot, view: ViewSnapshot, c: InteractiveRef): boolean {
  if (c.tag !== 'a') return false;
  const i = p.links.findIndex((l) => l.selector === c.selector);
  const next = i >= 0 ? p.links[i + 1] : undefined;
  if (!next || !next.inNav || next.kind !== 'http') return false;
  return !view.interactive.some((x) => x.visible && x.selector === next.selector);
}

/* ------------------------------------------------------------------ mailto / tel syntax */

export function mailtoProblem(raw: string): string | null {
  let body = raw.replace(/^mailto:/i, '').split('?')[0] ?? '';
  try { body = decodeURIComponent(body); } catch { /* keep raw */ }
  body = body.trim();
  if (body === '') return /\?.*\b(to|bcc|cc)=/i.test(raw) ? null : 'no email address after "mailto:"';
  for (const addr of body.split(/[,;]/).map((a) => a.trim()).filter(Boolean)) {
    if (!/^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>().]{2,}$/.test(addr)) return `"${clip(addr, 60)}" is not a valid email address`;
  }
  return null;
}
/** The dialled number of a tel: address: RFC 3966 parameters (;ext=12), pauses and post-dial digits (,12 p12 w12) removed. */
export function telNumberPart(raw: string): string {
  let body = raw.replace(/^tel:/i, '');
  try { body = decodeURIComponent(body); } catch { /* keep raw */ }
  body = body.split(';')[0]!.trim();
  return body.replace(/(?<=\d)\s*(?:[,pw]|ext\.?|x)\s*[\d*#,pw]*$/i, '').trim();
}
/** "1-800-FLOWERS": a number written with keypad letters, which phone diallers translate. Not reported. */
const VANITY_NUMBER = /^\+?[\d\s().-]*\d[\d\s().-]*[a-z][a-z\d\s().-]*$/i;

export function telProblem(raw: string): string | null {
  const body = telNumberPart(raw);
  if (body === '') return 'no phone number after "tel:"';
  if (/[a-z]/i.test(body)) {
    const alnum = body.replace(/[^a-z\d]/gi, '');
    if (VANITY_NUMBER.test(body) && alnum.length >= 7 && alnum.length <= 15 && (alnum.match(/\d/g) ?? []).length >= 3) return null;
    return `"${clip(body, 40)}" contains letters`;
  }
  if (!/^\+?[\d\s().\-*#,/]+$/.test(body)) return `"${clip(body, 40)}" contains characters a phone cannot dial`;
  const digits = body.replace(/\D/g, '');
  if (digits.length < 3) return `"${clip(body, 40)}" is too short to be a phone number`;
  if (digits.length > 17) return `"${clip(body, 40)}" is too long to be a phone number`;
  return null;
}

/* ------------------------------------------------------------------ detector */

export const linksDetector: Detector = {
  id: 'links',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    // Without a single loaded page we do not know whether the site has links at all: untested, never "not applicable".
    if (ctx.loaded.length === 0) {
      for (const key of ['links.internal_broken', 'links.external_broken', 'links.dead_controls', 'links.anchor_missing', 'links.contact_links_valid'] as const) {
        checks.push(mkCheck(key, 'untested', 'No page loaded, so links and buttons could not be inspected.'));
      }
      return { checks, findings };
    }

    /* ---- broken internal / external links */
    const dests = collectDestinations(ctx);
    const ctaByDest = new Map<string, string[]>();
    for (const x of ctaCandidates(ctx)) {
      const href = clean(x.control.href);
      if (!/^https?:/i.test(href)) continue;
      const k = normUrl(href);
      ctaByDest.set(k, uniq([...(ctaByDest.get(k) ?? []), clean(x.control.text)].filter(Boolean)));
    }
    for (const key of ['links.internal_broken', 'links.external_broken'] as const) {
      const internal = key === 'links.internal_broken';
      const mine = dests.filter((d) => d.internal === internal);
      const own: FindingDraft[] = [];
      let ok = 0, inconclusive = 0, unchecked = 0, elsewhere = 0;
      const inconclusiveSamples: string[] = [];
      for (const d of mine) {
        const r = ctx.resolve(d.url, d.internal);
        if (r.state === 'ok') ok++;
        else if (r.state === 'unknown') unchecked++;
        else if (r.state === 'inconclusive') { inconclusive++; if (inconclusiveSamples.length < 10) inconclusiveSamples.push(d.url); }
        else {
          const page = r.via === 'page' ? ctx.pageByUrl.get(normUrl(d.url)) : undefined;
          // Crawled pages with server errors are reported once, under availability.pages_load.
          if (page && !reportedAsBrokenLink(page)) { elsewhere++; continue; }
          own.push(brokenLinkFinding(ctx, key, d, r, ctaByDest.get(normUrl(d.url)) ?? []));
        }
      }
      const out = capFindings(own, (rest) => summarizeBroken(key, rest));
      findings.push(...out);
      const judged = ok + own.length;
      const details = { destinations: mine.length, ok, broken: own.length, inconclusive, notChecked: unchecked, reportedUnderAvailability: elsewhere, partiallyUntested: inconclusive + unchecked > 0, inconclusiveSamples };
      const where = internal ? 'links within the site' : 'links to other websites';
      const partial = compact([
        inconclusive ? `${plural(inconclusive, 'target')} could not be judged (blocked, rate-limited or timed out) and ${inconclusive === 1 ? 'is' : 'are'} not counted` : null,
        unchecked ? `${plural(unchecked, 'target')} ${unchecked === 1 ? 'was' : 'were'} not checked within the scan limits` : null,
      ]).join('; ');
      if (mine.length === 0) checks.push(mkCheck(key, 'not_applicable', `No ${where} were found on the pages we visited.`, details));
      else if (own.length > 0) checks.push(mkCheck(key, statusFromFindings(own), `${plural(own.length, 'link target')} of ${judged} checked ${own.length === 1 ? 'is' : 'are'} broken or did not respond${partial ? `; ${partial}` : ''}.`, details));
      else if (judged === 0) checks.push(mkCheck(key, 'untested', `None of the ${plural(mine.length, 'link target')} could be judged${partial ? `: ${partial}` : ''}.`, details));
      else checks.push(mkCheck(key, 'passed', `${every(ok, 'checked link target')} for ${where} responded normally${partial ? `; ${partial}` : ''}.`, details));
    }

    /* ---- dead controls */
    {
      interface Hit { page: PageSnapshot; viewport: Viewport | null; control: InteractiveRef | null; selector: string; text: string; purpose: string; primary: boolean; nav: boolean }
      const groups = new Map<string, Hit[]>();
      let evaluated = 0, ctaSkipped = 0;
      const push = (k: string, h: Hit) => { const g = groups.get(k); if (g) g.push(h); else groups.set(k, [h]); };
      // Call-to-action controls are judged (once) by journeys.primary_cta_works.
      const ctas = new Set(ctaCandidates(ctx).map((x) => `${x.page.url}|${x.control.selector}`));
      for (const p of ctx.loaded) {
        const seenSelectors = new Set<string>();
        const navSelectors = new Set(p.links.filter((l) => l.inNav).map((l) => l.selector));
        for (const [vp, view] of viewsOf(p)) {
          for (const c of view.interactive) {
            if (!c.visible || c.disabled) continue;
            const nav = navSelectors.has(c.selector) || c.purpose === 'menu';
            if (!(c.purpose !== 'other' || c.isPrimaryCta || nav)) continue;
            if (ctas.has(`${p.url}|${c.selector}`)) { if (!seenSelectors.has(c.selector)) ctaSkipped++; seenSelectors.add(c.selector); continue; }
            if (seenSelectors.has(c.selector)) continue; // same control in the other viewport
            seenSelectors.add(c.selector);
            evaluated++;
            if (!c.deadControlHint) continue;
            // A "#" menu item whose sub-menu opens on hover or tap is working as designed.
            if (nav && !KEY_PURPOSES.includes(c.purpose) && !c.isPrimaryCta && opensSubmenu(p, view, c)) continue;
            push(`${c.purpose}|${clean(c.text).toLowerCase()}`, { page: p, viewport: vp, control: c, selector: c.selector, text: clean(c.text), purpose: c.purpose, primary: c.isPrimaryCta, nav });
          }
        }
        // Menu links that were not rendered as visible controls (collapsed sub-menus, hidden mobile menus) are
        // not judged: we cannot tell whether a visitor could ever press them.
      }
      const own: FindingDraft[] = [];
      for (const [, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
        const h = hits[0]!;
        const pagesOn = uniq(hits.map((x) => x.page.url));
        const important = hits.some((x) => x.primary) || KEY_PURPOSES.includes(h.purpose as ControlPurpose);
        const name = h.text ? q(h.text) : 'A button without a label';
        const shotHit = hits.find((x) => x.control && x.viewport);
        const shot = shotHit ? controlShot(shotHit.page, shotHit.viewport!, shotHit.control!, `The control ${q(h.text)} that appears to do nothing`) : null;
        own.push({
          checkKey: 'links.dead_controls', category: 'navigation', fingerprintParts: ['links.dead_controls', h.purpose, h.text],
          severity: important ? 'high' : 'medium', confidence: 'suspected',
          title: `${name} ${h.nav && !important ? 'in your menu ' : ''}does not appear to do anything when clicked`,
          explanation: `The ${h.control?.tag === 'button' ? 'button' : 'link'} ${q(h.text)} on ${listUrls(pagesOn)} has no destination address and we could not detect any action attached to it. We do not click buttons during a public scan, so this is a strong signal rather than proof: please try it yourself.`,
          impact: important
            ? 'If it really does nothing, visitors who are ready to act press it, nothing happens, and they may leave.'
            : 'If it really does nothing, visitors cannot reach that part of the site from here.',
          recommendation: `Click it yourself on the listed page. If nothing happens, give it the correct destination (link address) in your site editor, or remove it. ${WHO.editor}; if it is meant to open a pop-up or widget, ${WHO.developer.charAt(0).toLowerCase()}${WHO.developer.slice(1)}.`,
          difficulty: 'easy', pageUrl: h.page.url, viewport: h.viewport ?? 'both',
          evidence: compact<Evidence>([
            shot,
            { kind: 'element', selector: h.selector, pageUrl: h.page.url, note: `Text: ${clip(h.text, 80) || '(none)'}; no usable link address and no detectable click action.` },
          ]),
          reproSteps: [`Open ${h.page.url}${h.viewport ? ` on ${h.viewport === 'mobile' ? 'a phone (or a 390 px wide browser window)' : 'a desktop browser'}` : ''}.`, `Find ${q(h.text)}${h.nav ? ' in the menu, header or footer' : ''}.`, 'Click it and check whether anything happens.'],
          affectedCount: pagesOn.length,
        });
      }
      const out = capFindings(own, (rest) => ({
        checkKey: 'links.dead_controls', category: 'navigation', fingerprintParts: ['links.dead_controls', 'more'],
        severity: worst(rest.map((f) => f.severity)), confidence: 'suspected',
        title: `${plural(rest.length, 'more button or link')} may do nothing when clicked`,
        explanation: `Besides the controls listed separately, ${plural(rest.length, 'further control')} had no destination and no detectable action. They are listed in the evidence.`,
        impact: 'Controls that do nothing make the site feel broken.',
        recommendation: `Try each one; fix its destination or remove it. ${WHO.editor}.`,
        difficulty: 'easy', viewport: 'both',
        evidence: compact<Evidence>(rest.map((f) => f.evidence.find((e) => e.kind === 'element'))).slice(0, 20),
        reproSteps: ['Open each page listed in the evidence.', 'Click the control described there and check whether anything happens.'],
        affectedCount: rest.length,
      }));
      findings.push(...out);
      const anyViews = ctx.loaded.some((p) => viewsOf(p).length > 0);
      const ctaNote = ctaSkipped ? ' Call-to-action buttons are checked separately under "Main call-to-action buttons lead somewhere".' : '';
      const details = { inspected: evaluated, suspectedDead: own.length, callToActionsCheckedUnderJourneys: ctaSkipped };
      if (evaluated === 0) checks.push(mkCheck('links.dead_controls', anyViews ? 'not_applicable' : 'untested', anyViews ? `No menu links or other important controls were found to inspect.${ctaNote}` : 'No rendered page view was captured, so controls could not be inspected.', details));
      else if (own.length) checks.push(mkCheck('links.dead_controls', 'suspected', `${plural(own.length, 'control')} of ${evaluated} inspected ${own.length === 1 ? 'has' : 'have'} no destination and no detectable action.${ctaNote}`, details));
      else checks.push(mkCheck('links.dead_controls', 'passed', `${every(evaluated, 'menu link or important control', 'menu links and important controls')} inspected ${verb(evaluated, 'has', 'have')} a destination or an action.${ctaNote}`, details));
    }

    /* ---- missing anchors */
    {
      const groups = new Map<string, Array<{ page: PageSnapshot; text: string; selector: string; inNav: boolean; raw: string }>>();
      let evaluated = 0, unknown = 0;
      for (const p of ctx.loaded) {
        for (const l of p.links) {
          if (l.kind !== 'anchor') continue;
          const raw = clean(l.rawHref ?? l.href);
          if (raw === '#' || raw === '') continue;
          // Routes, builder actions and "#top" are not jumps to a named section, so a missing id proves nothing.
          const fragAt = raw.indexOf('#');
          if (isNonSectionFragment(fragAt >= 0 ? raw.slice(fragAt) : raw)) continue;
          if (l.anchorTargetExists === undefined) { unknown++; continue; }
          // A keyboard "Skip to content" link is hidden until focused: a missing target is an accessibility detail,
          // not a link visitors click that does nothing. Working ones still count as checked.
          if (l.anchorTargetExists === false && SKIP_LINK_TEXT.test(clean(l.text))) continue;
          evaluated++;
          if (l.anchorTargetExists) continue;
          const hash = raw.indexOf('#');
          const frag = hash >= 0 ? raw.slice(hash) : `#${raw}`;
          const k = `${pathOf(p.url)}|${frag.toLowerCase()}`;
          const entry = { page: p, text: clean(l.text), selector: l.selector, inNav: l.inNav, raw: frag };
          const g = groups.get(k); if (g) g.push(entry); else groups.set(k, [entry]);
        }
      }
      // The same menu anchor missing on many pages is one problem: merge by fragment when it is a nav link.
      const merged = new Map<string, Array<{ page: PageSnapshot; text: string; selector: string; inNav: boolean; raw: string }>>();
      for (const [k, g] of groups) {
        const mk = g.every((x) => x.inNav) ? `nav|${g[0]!.raw.toLowerCase()}` : k;
        merged.set(mk, [...(merged.get(mk) ?? []), ...g]);
      }
      const own: FindingDraft[] = [];
      for (const [k, g] of Array.from(merged.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
        const h = g[0]!;
        const pagesOn = uniq(g.map((x) => x.page.url));
        const found = findControl(h.page, h.selector);
        own.push({
          checkKey: 'links.anchor_missing', category: 'navigation', fingerprintParts: ['links.anchor_missing', k],
          severity: h.inNav ? 'medium' : 'low', confidence: 'confirmed',
          title: `The link ${q(h.text || h.raw)} jumps to a section that is not on the page`,
          explanation: `The link points to "${clip(h.raw, 60)}" but no section with that name exists on ${listUrls(pagesOn)}, so clicking it does nothing visible.`,
          impact: 'Visitors click expecting to be taken to a section and nothing happens, which is confusing.',
          recommendation: `Rename the section's anchor (id) to match the link, or point the link at the right section. ${WHO.editor}.`,
          difficulty: 'easy', pageUrl: h.page.url, viewport: 'both',
          evidence: compact<Evidence>([
            { kind: 'element', selector: h.selector, pageUrl: h.page.url, note: `Link to ${clip(h.raw, 80)}; no element with that id or name exists on the page.` },
            found ? controlShot(h.page, found.viewport, found.control, `The link ${q(h.text || h.raw)}`) : null,
          ]),
          reproSteps: [`Open ${h.page.url}.`, `Click ${q(h.text || h.raw)}.`, 'The page does not move to a section.'],
          affectedCount: pagesOn.length,
        });
      }
      const out = capFindings(own, (rest) => ({
        checkKey: 'links.anchor_missing', category: 'navigation', fingerprintParts: ['links.anchor_missing', 'more'],
        severity: worst(rest.map((f) => f.severity)), confidence: 'confirmed',
        title: `${plural(rest.length, 'more jump link')} point to sections that do not exist`,
        explanation: `${plural(rest.length, 'further in-page link')} had no matching section on the page.`,
        impact: 'Clicking them does nothing visible.',
        recommendation: `Fix each link or the anchor name of the section it should jump to. ${WHO.editor}.`,
        difficulty: 'easy', viewport: 'both',
        evidence: rest.map((f) => f.evidence[0]!).slice(0, 20),
        reproSteps: ['Open each page listed in the evidence.', 'Click the link described there.'],
        affectedCount: rest.length,
      }));
      findings.push(...out);
      if (evaluated === 0) checks.push(mkCheck('links.anchor_missing', unknown > 0 ? 'untested' : 'not_applicable', unknown > 0 ? 'In-page jump links were found but their targets could not be inspected.' : 'No in-page jump links were found.'));
      else if (own.length) checks.push(mkCheck('links.anchor_missing', 'failed', `${plural(own.length, 'jump link')} of ${evaluated} point to a section that does not exist.`, { evaluated, missing: own.length }));
      else checks.push(mkCheck('links.anchor_missing', 'passed', `${every(evaluated, 'jump link')} ${verb(evaluated, 'has', 'have')} a matching section.`, { evaluated }));
    }

    /* ---- malformed mailto / tel */
    {
      const groups = new Map<string, { kind: 'mailto' | 'tel'; problem: string; raw: string; hits: Array<{ page: PageSnapshot; text: string; selector: string; inNav: boolean }> }>();
      let evaluated = 0;
      for (const p of ctx.loaded) {
        for (const l of p.links) {
          if (l.kind !== 'mailto' && l.kind !== 'tel') continue;
          evaluated++;
          const raw = clean(l.rawHref ?? l.href);
          const problem = l.kind === 'mailto' ? mailtoProblem(raw) : telProblem(raw);
          if (!problem) continue;
          const k = raw.toLowerCase();
          const g = groups.get(k) ?? { kind: l.kind, problem, raw, hits: [] };
          g.hits.push({ page: p, text: clean(l.text), selector: l.selector, inNav: l.inNav });
          groups.set(k, g);
        }
      }
      const own: FindingDraft[] = [];
      for (const [k, g] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
        const h = g.hits[0]!;
        const pagesOn = uniq(g.hits.map((x) => x.page.url));
        const prominent = g.hits.some((x) => x.inNav || x.page.pageType === 'contact' || x.page.pageType === 'home');
        const found = findControl(h.page, h.selector);
        const isTel = g.kind === 'tel';
        own.push({
          checkKey: 'links.contact_links_valid', category: 'navigation', fingerprintParts: ['links.contact_links_valid', k],
          severity: prominent ? 'high' : 'medium', confidence: 'confirmed',
          title: isTel ? `The tap-to-call link ${q(h.text || g.raw)} does not contain a dialable number` : `The email link ${q(h.text || g.raw)} does not contain a valid address`,
          explanation: `The link's address is "${clip(g.raw, 80)}": ${g.problem}. It appears on ${listUrls(pagesOn)}.`,
          impact: isTel
            ? 'Visitors on a phone who tap to call get an error or an empty dialler instead of your number.'
            : 'Visitors who click to email you get an empty or unusable message window, so the enquiry may never be sent.',
          recommendation: isTel
            ? `Edit the link so its address is "tel:" followed by your number in digits only, with country code (for example tel:+441234567890). ${WHO.editor}.`
            : `Edit the link so its address is "mailto:" followed by your full email address. ${WHO.editor}.`,
          difficulty: 'easy', pageUrl: h.page.url, viewport: isTel ? 'mobile' : 'both',
          evidence: compact<Evidence>([
            { kind: 'element', selector: h.selector, pageUrl: h.page.url, note: `Link address: ${clip(g.raw, 120)} (${g.problem})` },
            found ? controlShot(h.page, found.viewport, found.control, `The link ${q(h.text || g.raw)}`) : null,
          ]),
          reproSteps: [`Open ${h.page.url}${isTel ? ' on a phone' : ''}.`, `${isTel ? 'Tap' : 'Click'} ${q(h.text || g.raw)}.`, isTel ? 'The phone does not offer to call a valid number.' : 'The email window opens without a valid recipient, or nothing happens.'],
          affectedCount: pagesOn.length,
        });
      }
      findings.push(...own);
      if (evaluated === 0) checks.push(mkCheck('links.contact_links_valid', 'not_applicable', 'No tap-to-call or email links were found.'));
      else if (own.length) checks.push(mkCheck('links.contact_links_valid', 'failed', `${plural(own.length, 'call or email link')} ${own.length === 1 ? 'is' : 'are'} malformed (format check only; we never call or email).`, { evaluated, malformed: own.length }));
      else checks.push(mkCheck('links.contact_links_valid', 'passed', `${every(evaluated, 'call or email link', 'call and email links')} ${verb(evaluated, 'is', 'are')} well-formed (format check only; we never call or email).`, { evaluated }));
    }

    return { checks, findings };
  },
};
