import type { CheckResult, ControlPurpose, Detector, Evidence, FindingDraft, InteractiveRef, PageSnapshot, Rect, Severity, ViewSnapshot, Viewport } from '../../types';
import {
  WHO, capFindings, clean, clip, cmpStr, compact, controlShot, every, getCtx, listPlaces, listUrls, mkCheck, normUrl, pageShot, placeOf, plural, q, uniq, upperFirst, verb, worst, type Ctx,
} from '../util';

const CRITICAL_PURPOSES: ControlPurpose[] = ['booking', 'checkout', 'quote', 'contact'];
const PURPOSE_GOAL: Record<string, string> = { booking: 'book', quote: 'ask for a quote', checkout: 'pay', contact: 'get in touch', call: 'call you', email: 'email you', menu: 'open the menu' };

/** Describe the covering element in words a site owner recognises, e.g. "a fixed banner containing the text 'We use cookies…'". */
export function describeCover(o: NonNullable<InteractiveRef['obstruction']>): { short: string; long: string; dismissible: boolean } {
  const text = clean(o.byText);
  const sel = o.bySelector.toLowerCase();
  const hay = `${text} ${sel}`.toLowerCase();
  const pos = /fixed/i.test(o.byPosition) ? 'fixed ' : /sticky/i.test(o.byPosition) ? 'sticky ' : '';
  let short: string; let noun: string;
  if (/cookie|consent|gdpr|privacy|cookiebot|onetrust/.test(hay)) { short = 'the cookie banner'; noun = 'banner'; }
  else if (/chat|messenger|whatsapp|intercom|tawk|crisp|livechat|zendesk|drift/.test(hay)) { short = 'the chat widget'; noun = 'chat widget'; }
  else if (/newsletter|subscribe|sign up|signup|popup|pop-up|modal|overlay|lightbox|dialog/.test(hay)) { short = 'a pop-up'; noun = 'pop-up'; }
  else if (/\bheader\b|navbar|\bnav\b|top-?bar|masthead/.test(sel)) { short = `the ${pos}header bar`; noun = 'header bar'; }
  else if (/\bfooter\b|bottom-?bar|sticky-?bar|\bbar\b/.test(sel)) { short = `a ${pos}bar at the bottom of the screen`; noun = 'bar'; }
  else { short = pos ? `a ${pos}element` : 'another element'; noun = 'element'; }
  const article = /^[aeiou]/.test(`${pos}${noun}`) ? 'an' : 'a';
  const long = text ? `${article} ${pos}${noun} containing the text ${q(text, 70)}` : `${article} ${pos}${noun} with no text (${clip(o.bySelector, 60)})`;
  // Cookie banners and pop-ups go away once the visitor answers them; headers, bars and widgets stay.
  return { short, long, dismissible: noun === 'banner' || noun === 'pop-up' };
}

function coverageWords(o: NonNullable<InteractiveRef['obstruction']>): string {
  // The collector reports a control as obstructed when its centre, or at least 3 of 5 test points, is covered.
  return o.testedPoints > 0 && o.coveredPoints >= o.testedPoints ? 'all tested points' : `${o.coveredPoints} of ${o.testedPoints} tested points`;
}

interface CoveredHit { p: PageSnapshot; c: InteractiveRef }

/** The covering element contains a visible control with the same destination, or the same (non-generic) purpose. */
export function coverOffersSameAction(view: ViewSnapshot, c: InteractiveRef): boolean {
  const by = c.obstruction?.bySelector;
  if (!by) return false;
  const dest = clean(c.href);
  return view.interactive.some((x) => x !== c && x.visible && !x.disabled && x.selector !== c.selector && x.selector.startsWith(by)
    && ((!!dest && /^https?:|^tel:|^mailto:/i.test(dest) && !!clean(x.href) && normUrl(clean(x.href)) === normUrl(dest)) || (x.purpose === c.purpose && x.purpose !== 'other' && x.purpose !== 'menu')));
}

const DISMISS_TEXT = /^(?:[×✕x]$|(?=.{1,40}$).*\b(?:accept|aanvaard|accepteer|akkoord|agree|allow|toestaan|accepter|j['’]accepte|akzeptier|zustimm|einverstanden|got it|ok(?:ay)?|close|dismiss|sluiten|fermer|schlie(?:ss|ß)|reject|decline|weiger|refuse|refuser|ablehnen|(?:only|enkel|alleen|uniquement|nur) (?:the )?(?:necessary|essential|noodzakelijke?|nécessaires?|notwendige?)))/i;
/** The covering banner shows a visible accept / close button (inside it, judging by the selector, or anywhere on the page). */
function hasDismissButton(view: ViewSnapshot, o: NonNullable<InteractiveRef['obstruction']>): boolean {
  return view.interactive.some((x) => x.visible && !x.disabled && DISMISS_TEXT.test(clean(x.text))
    && (x.selector.startsWith(o.bySelector) || /cookie|consent|gdpr|privacy|banner|modal|popup|dialog/i.test(x.selector) || /cookie|consent/i.test(o.byText)));
}

/** "a picture", "a table"... for the last element of a CSS selector, so an owner knows what to look for. */
export function elementWords(selector: string): string {
  const last = (selector.split(/\s*[> +~]\s*/).pop() ?? '').toLowerCase();
  const tag = /^[a-z][a-z0-9-]*/.exec(last)?.[0] ?? '';
  const words: Record<string, string> = {
    img: 'a picture', picture: 'a picture', svg: 'an image', video: 'a video', iframe: 'an embedded frame (for example a map or video)', table: 'a table',
    pre: 'a block of preformatted text', code: 'a block of code', input: 'a form field', textarea: 'a form field', select: 'a drop-down list', form: 'a form',
    nav: 'the menu', header: 'the header', footer: 'the footer', ul: 'a list', ol: 'a list', a: 'a link', button: 'a button', canvas: 'a graphic',
  };
  return words[tag] ?? 'a block on the page';
}

const contains = (a: Rect, b: Rect) => a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.width >= b.x + b.width - 0.5 && a.y + a.height >= b.y + b.height - 0.5;
/**
 * WCAG 2.5.8 (target size, minimum) with its spacing exception: an undersized target fails only when a 24 px
 * diameter circle centred on it intersects another target, or the 24 px circle of another undersized target.
 * Nested controls (a link inside a clickable card) are not counted as neighbours.
 */
export function crowdedTarget(c: InteractiveRef, all: InteractiveRef[]): boolean {
  const cx = c.rect.x + c.rect.width / 2, cy = c.rect.y + c.rect.height / 2;
  for (const o of all) {
    if (o === c || !o.visible || o.rect.width <= 0 || o.rect.height <= 0) continue;
    if (o.selector === c.selector || contains(o.rect, c.rect) || contains(c.rect, o.rect)) continue;
    const nx = Math.max(o.rect.x, Math.min(cx, o.rect.x + o.rect.width)), ny = Math.max(o.rect.y, Math.min(cy, o.rect.y + o.rect.height));
    if (Math.hypot(nx - cx, ny - cy) < 12) return true;
    if (o.smallTapTarget && Math.hypot(o.rect.x + o.rect.width / 2 - cx, o.rect.y + o.rect.height / 2 - cy) < 24) return true;
  }
  return false;
}

/**
 * Covered controls. Main call-to-action buttons get one finding each (grouped across pages by purpose and
 * text). Other covered controls (menu, call and email links...) are folded into one finding per covering
 * element, because one banner usually covers many of them and one fix solves all.
 */
function obstructionCheck(ctx: Ctx, viewport: Viewport, key: 'mobile.cta_obstructed' | 'layout.cta_obstructed'): { check: CheckResult; findings: FindingDraft[] } {
  const views = ctx.loaded.filter((p) => p.views[viewport]).map((p) => ({ p, v: p.views[viewport] as ViewSnapshot }));
  const device = viewport === 'mobile' ? 'phones' : 'desktop screens';
  const category = viewport === 'mobile' ? 'mobile' as const : 'navigation' as const;
  const screen = viewport === 'mobile' ? 'a phone-size screen (390 px wide)' : 'a desktop screen (1366 px wide)';
  if (views.length === 0) {
    return { check: mkCheck(key, 'untested', `No ${viewport === 'mobile' ? 'phone-size' : 'desktop'} view was captured, so we could not test whether buttons are covered.`), findings: [] };
  }
  const main = new Map<string, CoveredHit[]>();
  const minor = new Map<string, CoveredHit[]>();
  let tested = 0, equivalentCover = 0;
  for (const { p, v } of views) {
    for (const c of v.interactive) {
      if (!c.visible || c.disabled || !(c.isPrimaryCta || c.purpose !== 'other')) continue;
      tested++;
      if (!c.obstruction || c.obstruction.coveredPoints <= 0) continue;
      // A sticky bar or header that itself offers the same action ("Book now" in a sticky booking bar over an in-page
      // "Book now") does not stop the visitor: they press the one on top.
      if (coverOffersSameAction(v, c)) { equivalentCover++; continue; }
      const isMain = c.isPrimaryCta || CRITICAL_PURPOSES.includes(c.purpose);
      const k = isMain ? `${c.purpose}|${clean(c.text).toLowerCase()}` : describeCover(c.obstruction).short;
      const target = isMain ? main : minor;
      const g = target.get(k); if (g) g.push({ p, c }); else target.set(k, [{ p, c }]);
    }
  }
  const reproFor = (url: string, name: string, coverShort: string) => [
    viewport === 'mobile' ? `Open ${url} on a phone, or in a browser window 390 px wide, in a private window so banners appear as for a new visitor.` : `Open ${url} in a desktop browser window about 1366 px wide, in a private window so banners appear as for a new visitor.`,
    `Scroll until ${name} is on screen. Do not dismiss any banner.`,
    `Try to ${viewport === 'mobile' ? 'tap' : 'click'} the middle of it: ${coverShort} is in the way.`,
  ];
  const fixFor = (coverShort: string, what: string, many = false) => `Move or shrink the covering element so it does not overlap ${what}${/cookie|chat|pop-up/.test(coverShort) ? ` (most ${coverShort.replace(/^(the|a) /, '')} tools have a position or size setting)` : ''}, or add space so ${what} ${many ? 'sit' : 'sits'} clear of it. ${WHO.developer}; position settings of banner and chat tools can often be changed by the site owner.`;

  const own: FindingDraft[] = [];
  for (const [, hits] of Array.from(main.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const { p, c } = hits.find((x) => x.p === ctx.home) ?? hits[0]!;
    const o = c.obstruction!;
    const cover = describeCover(o);
    const pagesOn = uniq(hits.map((x) => x.p.url));
    const text = clean(c.text);
    const name = text ? q(text) : `The ${c.purpose === 'other' ? 'main' : c.purpose} button`;
    // A banner the visitor can dismiss blocks the button until they answer it: a real obstacle on a first visit,
    // but not a dead end, so it is one step below an element that stays on top of the button, and two steps below
    // when the banner shows an obvious accept or close button (one tap and the way is clear).
    const base: Severity = CRITICAL_PURPOSES.includes(c.purpose) ? 'critical' : c.purpose !== 'other' ? 'high' : 'medium';
    const easyToDismiss = cover.dismissible && hasDismissButton(p.views[viewport]!, o);
    const severity: Severity = !cover.dismissible ? base : easyToDismiss ? (base === 'critical' ? 'medium' : 'low') : (base === 'critical' ? 'high' : 'medium');
    own.push({
      checkKey: key, category, fingerprintParts: [key, c.purpose, text],
      severity, confidence: 'confirmed',
      title: cover.dismissible ? `${name} is covered by ${cover.short} on ${device} until the visitor closes it` : `${name} is covered by ${cover.short} on ${device}`,
      explanation: `On ${screen} we scrolled ${name} into view on ${listPlaces(hits.map((x) => x.p))} and asked the browser what sits on top of it: ${cover.long} covers ${coverageWords(o)} of the button. This was tested as the page looks right after loading, ${cover.dismissible ? `as a first-time visitor sees it: the button stays covered until the visitor accepts or closes ${cover.short}.` : 'and the covering element stays in place while the page is used.'}`,
      impact: cover.dismissible
        ? `A first-time visitor who tries to ${PURPOSE_GOAL[c.purpose] ?? 'use this button'} taps ${cover.short} instead and has to ${easyToDismiss ? 'accept or close it' : 'deal with it'} first. Most will, but some may give up, especially if they do not notice why the button does not respond.`
        : `A visitor who tries to ${PURPOSE_GOAL[c.purpose] ?? 'use this button'} taps the covering element instead. Some will find a way around it; others will assume the button is broken and leave.`,
      recommendation: fixFor(cover.short, 'the button'),
      difficulty: 'moderate', pageUrl: p.url, viewport,
      evidence: compact<Evidence>([
        controlShot(p, viewport, c, `${name} with ${cover.short} on top (${viewport} view)`),
        // The close-up shows only what is on top; the page view with the button's position marked shows where it is.
        c.elementScreenshot ? pageShot(p, viewport, `Where ${name} sits on the page (outlined), as the page looks on first load`, c.rect) : null,
        { kind: 'element', selector: c.selector, pageUrl: p.url, note: `The covered button: ${clip(text, 80) || '(no text)'}` },
        { kind: 'element', selector: o.bySelector, pageUrl: p.url, note: `Covering element (${clip(o.byPosition, 30) || 'position unknown'}): ${clip(o.byText, 120) || '(no text)'}; covers ${o.coveredPoints}/${o.testedPoints} tested points.` },
      ]),
      reproSteps: reproFor(p.url, name, cover.short),
      affectedCount: pagesOn.length,
    });
  }
  for (const [coverShort, hits] of Array.from(minor.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    // One entry per distinct control (purpose + text), home page first.
    const byControl = new Map<string, CoveredHit[]>();
    for (const h of [...hits].sort((a, b) => Number(b.p === ctx.home) - Number(a.p === ctx.home))) {
      const k = `${h.c.purpose}|${clean(h.c.text).toLowerCase() || h.c.selector}`;
      byControl.set(k, [...(byControl.get(k) ?? []), h]);
    }
    const controls = Array.from(byControl.values()).map((g) => g[0]!);
    const first = controls[0]!;
    const cover = describeCover(first.c.obstruction!);
    const names = controls.map((x) => (clean(x.c.text) ? q(x.c.text, 40) : `a ${x.c.purpose} link`));
    const named = names.length <= 3 ? `${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names[names.length - 1]}` : `${names.slice(0, 2).join(', ')} and ${names.length - 2} other buttons and links`;
    const pagesOn = uniq(hits.map((x) => x.p.url));
    const goals = uniq(controls.map((x) => PURPOSE_GOAL[x.c.purpose]).filter(Boolean)).slice(0, 3);
    own.push({
      checkKey: key, category, fingerprintParts: [key, 'covered_controls', coverShort],
      // Only controls with a purpose (menu, call, email...) reach this bucket; main buttons are reported above.
      severity: cover.dismissible ? 'medium' : 'high', confidence: 'confirmed',
      title: `${named} ${controls.length === 1 ? 'is' : 'are'} covered by ${cover.short} on ${device}${cover.dismissible ? ' until the visitor closes it' : ''}`,
      explanation: `On ${screen} we scrolled each control into view on ${listPlaces(hits.map((x) => x.p))} and asked the browser what sits on top of it: ${cover.long} covers ${controls.length === 1 ? coverageWords(first.c.obstruction!) : `${plural(controls.length, 'control')}`} (${named}). This was tested as the page looks right after loading${cover.dismissible ? `, as a first-time visitor sees it, before ${cover.short} is accepted or closed` : ''}.`,
      impact: `Visitors who try to ${goals.length ? goals.join(' or ') : 'use these links'} tap the covering element instead, and may assume the site is broken.`,
      recommendation: fixFor(cover.short, controls.length === 1 ? 'the link' : 'these links', controls.length > 1),
      difficulty: 'moderate', pageUrl: first.p.url, viewport,
      evidence: compact<Evidence>([
        controlShot(first.p, viewport, first.c, `${clean(first.c.text) ? q(first.c.text) : 'A control'} with ${cover.short} on top (${viewport} view)`),
        { kind: 'element', selector: first.c.obstruction!.bySelector, pageUrl: first.p.url, note: `Covering element (${clip(first.c.obstruction!.byPosition, 30) || 'position unknown'}): ${clip(first.c.obstruction!.byText, 120) || '(no text)'}` },
        ...controls.slice(0, 6).map((x): Evidence => ({ kind: 'element', selector: x.c.selector, pageUrl: x.p.url, note: `Covered ${x.c.purpose === 'other' ? 'control' : `${x.c.purpose} link`}: ${clip(x.c.text, 60) || '(no text)'}; ${x.c.obstruction!.coveredPoints}/${x.c.obstruction!.testedPoints} tested points covered.` })),
      ]),
      reproSteps: reproFor(first.p.url, clean(first.c.text) ? q(first.c.text) : 'the covered link', cover.short),
      affectedCount: Math.max(controls.length, pagesOn.length),
    });
  }
  const findings = capFindings(own, (rest) => ({
    checkKey: key, category, fingerprintParts: [key, 'more'],
    severity: worst(rest.map((f) => f.severity)), confidence: 'confirmed',
    title: `${plural(rest.length, 'more button')} are covered by another element on ${device}`,
    explanation: `Besides the buttons listed separately, ${plural(rest.length, 'further control')} had another element on top when scrolled into view.`,
    impact: 'Covered controls are hard or impossible to use.',
    recommendation: `Usually one banner or widget causes all of these; moving it fixes them together. ${WHO.developer}.`,
    difficulty: 'moderate', viewport,
    evidence: rest.map((f) => f.evidence[0]!).slice(0, 20),
    reproSteps: ['Open each page listed in the evidence at the stated screen size.', 'Try to use the control described.'],
    affectedCount: rest.length,
  }));
  const coveredControls = main.size + Array.from(minor.values()).reduce((n, hits) => n + uniq(hits.map((h) => `${h.c.purpose}|${clean(h.c.text).toLowerCase() || h.c.selector}`)).length, 0);
  const check = tested === 0
    ? mkCheck(key, 'not_applicable', `No main buttons were found to test on ${device}.`)
    : own.length
      ? mkCheck(key, 'failed', `${plural(coveredControls, 'important control')} ${coveredControls === 1 ? 'is' : 'are'} covered by another element on ${device} (${tested} tested across pages).`, { tested, obstructed: coveredControls, mainButtonsCovered: main.size, coveredByTheSameAction: equivalentCover })
      : mkCheck(key, 'passed', `None of the ${plural(tested, 'important button')} tested on ${device} is covered by another element${equivalentCover ? ' (a few sit under a bar that offers the same action, which is fine)' : ''}.`, { tested, coveredByTheSameAction: equivalentCover });
  return { check, findings };
}

export const mobileDetector: Detector = {
  id: 'mobile',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    const mviews = ctx.loaded.filter((p) => p.views.mobile).map((p) => ({ p, v: p.views.mobile as ViewSnapshot }));
    const none = 'No phone-size view was captured in this scan';

    /* ---- viewport meta */
    {
      const known = mviews.filter((x) => x.v.hasViewportMeta !== undefined);
      const missing = known.filter((x) => x.v.hasViewportMeta === false);
      if (known.length === 0) checks.push(mkCheck('mobile.viewport_meta', 'untested', mviews.length ? 'The viewport setting was not recorded for any page.' : `${none}, so the phone display setting could not be checked.`));
      else if (missing.length === 0) checks.push(mkCheck('mobile.viewport_meta', 'passed', `${every(known.length, 'page')} checked ${verb(known.length, 'tells', 'tell')} phones to display at phone width.`, { pages: known.length }));
      else {
        const { p } = missing.find((x) => x.p === ctx.home) ?? missing[0]!;
        const wide = missing.some((x) => x.p === ctx.home) || missing.length * 2 > known.length;
        findings.push({
          checkKey: 'mobile.viewport_meta', category: 'mobile', fingerprintParts: ['mobile.viewport_meta'],
          severity: wide ? 'high' : 'medium', confidence: 'confirmed',
          title: missing.length === known.length ? 'Your site is not set up to fit phone screens' : missing.length === 1 ? `${upperFirst(placeOf(p))} is not set up to fit phone screens` : `${plural(missing.length, 'page')} are not set up to fit phone screens`,
          explanation: `${missing.length === known.length ? 'The pages we checked are' : `${plural(missing.length, 'page')} of ${known.length} ${missing.length === 1 ? 'is' : 'are'}`} missing the "viewport" setting that tells a phone to show the page at phone width (${listUrls(missing.map((x) => x.p.url))}). Without it, phones show a shrunken desktop page.`,
          impact: 'Phone visitors see tiny text and have to pinch and zoom to read or tap anything. Search engines can also rank pages lower in mobile results when they are not mobile-friendly.',
          recommendation: `Add the standard viewport tag to the page template: <meta name="viewport" content="width=device-width, initial-scale=1">. The layout may then need adjusting for narrow screens. ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: p.url, viewport: 'mobile',
          evidence: compact<Evidence>([
            { kind: 'text', label: 'Pages without a viewport setting', value: clip(missing.map((x) => x.p.url).join(', '), 600), sourceUrl: p.url },
            pageShot(p, 'mobile', 'How the page renders at phone size'),
          ]),
          reproSteps: [`Open ${p.url} on a phone.`, 'The page appears zoomed out like a small desktop page; text is too small to read without zooming.'],
          affectedCount: missing.length,
        });
        checks.push(mkCheck('mobile.viewport_meta', 'failed', `${plural(missing.length, 'page')} of ${known.length} ${missing.length === 1 ? 'lacks' : 'lack'} the setting that makes pages fit phone screens.`, { pages: known.length, missing: missing.length }));
      }
    }

    /* ---- horizontal overflow */
    if (mviews.length === 0) checks.push(mkCheck('mobile.horizontal_overflow', 'untested', `${none}, so sideways scrolling could not be measured.`));
    else {
      const over = mviews.filter((x) => x.v.horizontalOverflowPx > 8);
      const groups = new Map<string, typeof over>();
      for (const x of over) {
        const k = x.v.overflowCulprits[0]?.selector ?? '(unknown)';
        groups.set(k, [...(groups.get(k) ?? []), x]);
      }
      const own: FindingDraft[] = [];
      for (const [culprit, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
        const sorted = [...hits].sort((a, b) => b.v.horizontalOverflowPx - a.v.horizontalOverflowPx || cmpStr(a.p.url, b.p.url));
        const worstHit = sorted.find((x) => x.p === ctx.home) ?? sorted[0]!;
        const maxPx = Math.round(sorted[0]!.v.horizontalOverflowPx);
        const onHome = hits.some((x) => x.p === ctx.home);
        own.push({
          checkKey: 'mobile.horizontal_overflow', category: 'mobile', fingerprintParts: ['mobile.horizontal_overflow', culprit],
          severity: maxPx >= 100 || (onHome && maxPx >= 40) || hits.length >= 3 ? 'high' : 'medium', confidence: 'confirmed',
          title: hits.length > 1 ? `${plural(hits.length, 'page')} scroll sideways on phones` : `${upperFirst(placeOf(worstHit.p))} scrolls sideways on phones`,
          explanation: `At phone width (390 px) the page is up to ${maxPx} px wider than the screen on ${listUrls(hits.map((x) => x.p.url))}, so part of the content is cut off and the page slides sideways.${culprit !== '(unknown)' ? ` The part sticking out furthest is ${elementWords(culprit)} (technical reference for your developer: "${clip(culprit, 80)}").` : ''}`,
          impact: 'Content that runs off the edge of the screen is easy to miss, and a page that slides sideways feels broken on a phone.',
          recommendation: `Make the element that sticks out fit the screen: give wide pictures and tables a maximum width of 100%, and avoid fixed pixel widths larger than a phone screen. ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: worstHit.p.url, viewport: 'mobile',
          evidence: compact<Evidence>([
            { kind: 'metric', label: 'Page wider than the phone screen by', value: Math.round(worstHit.v.horizontalOverflowPx), unit: 'px', threshold: 8, pageUrl: worstHit.p.url },
            ...worstHit.v.overflowCulprits.slice(0, 3).map((c): Evidence => ({ kind: 'element', selector: c.selector, pageUrl: worstHit.p.url, note: `Right edge at ${Math.round(c.rightEdgePx)} px on a ${worstHit.v.width} px wide screen.` })),
            pageShot(worstHit.p, 'mobile', 'Phone-size view of the page'),
          ]),
          reproSteps: [`Open ${worstHit.p.url} on a phone, or in a browser window 390 px wide.`, 'Swipe left: the page moves sideways and shows content or blank space beyond the screen edge.'],
          affectedCount: hits.length,
        });
      }
      findings.push(...capFindings(own, (rest) => ({
        checkKey: 'mobile.horizontal_overflow', category: 'mobile', fingerprintParts: ['mobile.horizontal_overflow', 'more'],
        severity: worst(rest.map((f) => f.severity)), confidence: 'confirmed',
        title: `${plural(rest.length, 'more element')} make pages scroll sideways on phones`,
        explanation: `${plural(rest.length, 'further element')} stick out past the edge of a phone screen on other pages.`,
        impact: 'Pages that slide sideways feel broken on a phone.',
        recommendation: `Apply the same fix to each: limit the element to the width of the screen. ${WHO.developer}.`,
        difficulty: 'moderate', viewport: 'mobile',
        evidence: rest.map((f) => f.evidence[0]!).slice(0, 20),
        reproSteps: ['Open each page listed in the evidence on a phone.', 'Swipe left to see the page move sideways.'],
        affectedCount: rest.length,
      })));
      if (own.length) checks.push(mkCheck('mobile.horizontal_overflow', 'failed', `${plural(over.length, 'page')} of ${mviews.length} ${over.length === 1 ? 'is' : 'are'} wider than a phone screen.`, { pages: mviews.length, overflowing: over.length, maxOverflowPx: Math.max(...over.map((x) => Math.round(x.v.horizontalOverflowPx))) }));
      else checks.push(mkCheck('mobile.horizontal_overflow', 'passed', `${every(mviews.length, 'page')} checked ${verb(mviews.length, 'fits', 'fit')} the width of a phone screen.`, { pages: mviews.length }));
    }

    /* ---- obstruction (phone + desktop) */
    for (const [vp, key] of [['mobile', 'mobile.cta_obstructed'], ['desktop', 'layout.cta_obstructed']] as const) {
      const r = obstructionCheck(ctx, vp, key);
      checks.push(r.check);
      findings.push(...r.findings);
    }

    /* ---- tap targets */
    if (mviews.length === 0) checks.push(mkCheck('mobile.tap_targets', 'untested', `${none}, so button sizes could not be measured.`));
    else {
      let total = 0, spaced = 0;
      const small: Array<{ p: PageSnapshot; c: InteractiveRef; important: boolean }> = [];
      for (const { p, v } of mviews) {
        const nav = new Set(p.links.filter((l) => l.inNav).map((l) => l.selector));
        const visible = v.interactive.filter((c) => c.visible);
        for (const c of visible) {
          total++;
          if (!c.smallTapTarget) continue;
          // WCAG 2.5.8 spacing exception: an undersized target passes when a 24 px circle centred on it touches
          // no other target (and no other undersized target's circle). Breadcrumbs and spaced-out text links pass.
          if (!crowdedTarget(c, visible)) { spaced++; continue; }
          small.push({ p, c, important: c.isPrimaryCta || c.purpose === 'menu' || nav.has(c.selector) });
        }
      }
      const important = small.filter((x) => x.important);
      const ratio = total ? small.length / total : 0;
      const details = { controls: total, small: small.length, smallButWellSpaced: spaced, smallShare: Math.round(ratio * 100) / 100, smallMainButtonsOrMenu: important.length };
      if (total === 0) checks.push(mkCheck('mobile.tap_targets', 'not_applicable', 'No buttons or links were found to measure.'));
      else if (important.length === 0 && ratio <= 0.3) checks.push(mkCheck('mobile.tap_targets', 'passed', small.length ? `${small.length} of ${total} buttons and links are smaller than 24 x 24 px and too close to others, none of them main buttons or menu items.` : `${every(total, 'button or link', 'buttons and links')} measured ${verb(total, 'is', 'are')} at least 24 x 24 px or ${verb(total, 'has', 'have')} enough space around ${total === 1 ? 'it' : 'them'} (WCAG 2.5.8).`, details));
      else {
        const sample = (important.length ? important : small);
        const distinct = Array.from(new Map(sample.map((x) => [clean(x.c.text).toLowerCase() || x.c.selector, x])).values()).slice(0, 5);
        const first = distinct[0]!;
        const cta = important.some((x) => x.c.isPrimaryCta);
        findings.push({
          checkKey: 'mobile.tap_targets', category: 'mobile', fingerprintParts: ['mobile.tap_targets'],
          severity: cta ? 'medium' : 'low', confidence: 'confirmed',
          title: important.length ? `Some ${cta ? 'main buttons' : 'menu or footer links'} are too small and too close together to tap comfortably on phones` : 'Many links and buttons are too small to tap comfortably on phones',
          explanation: `At phone size, ${small.length} of ${total} buttons and links measure less than 24 x 24 px and sit so close to other links that a fingertip can easily hit the wrong one (the WCAG 2.2 target-size rule)${important.length ? `, including ${distinct.map((x) => q(x.c.text || x.c.selector, 30)).join(', ')}` : ''}. Small links with enough space around them are not counted.`,
          impact: 'Small targets lead to mis-taps and frustration, especially for people with larger fingers or reduced dexterity.',
          recommendation: `Increase the size or padding of these controls so each is at least 24 x 24 px (44 px is more comfortable). ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: first.p.url, viewport: 'mobile',
          evidence: compact<Evidence>([
            { kind: 'metric', label: 'Share of controls smaller than 24 x 24 px', value: Math.round(ratio * 100), unit: '%', threshold: 30, pageUrl: first.p.url },
            ...distinct.map((x): Evidence => ({ kind: 'element', selector: x.c.selector, pageUrl: x.p.url, note: `${clip(x.c.text, 60) || '(no text)'}: ${Math.round(x.c.rect.width)} x ${Math.round(x.c.rect.height)} px` })),
            controlShot(first.p, 'mobile', first.c, `Small tap target ${q(first.c.text || first.c.selector)}`),
          ]),
          reproSteps: [`Open ${first.p.url} on a phone.`, `Try to tap ${q(first.c.text || 'the small links')} with your thumb.`, 'Notice how precisely you have to aim.'],
          affectedCount: small.length,
        });
        checks.push(mkCheck('mobile.tap_targets', 'failed', `${small.length} of ${total} buttons and links are smaller than 24 x 24 px and too close to other links${important.length ? `, including ${plural(important.length, 'main button or menu item')}` : ''}.`, details));
      }
    }

    /* ---- text size */
    {
      const known = mviews.filter((x) => typeof x.v.smallTextRatio === 'number');
      const bad = known.filter((x) => (x.v.smallTextRatio as number) > 0.3).sort((a, b) => (b.v.smallTextRatio as number) - (a.v.smallTextRatio as number) || cmpStr(a.p.url, b.p.url));
      if (known.length === 0) checks.push(mkCheck('mobile.text_size', 'untested', mviews.length ? 'Text size was not measured for any page.' : `${none}, so text size could not be measured.`));
      else if (bad.length === 0) checks.push(mkCheck('mobile.text_size', 'passed', `${every(known.length, 'page')} checked ${verb(known.length, 'has', 'have')} mostly readable text at phone size (under 30% of text below 12 px).`, { pages: known.length }));
      else {
        const top = bad[0]!;
        findings.push({
          checkKey: 'mobile.text_size', category: 'mobile', fingerprintParts: ['mobile.text_size'],
          severity: 'low', confidence: 'suspected',
          title: 'A lot of text may be too small to read on phones',
          explanation: `On ${listUrls(bad.map((x) => x.p.url))}, more than 30% of the text is rendered smaller than 12 px at phone size (up to ${Math.round((top.v.smallTextRatio as number) * 100)}%). This is a share-of-text measurement, so small print in a long footer can raise it: please check on a phone.`,
          impact: 'Visitors may need to zoom to read, and some will not bother.',
          recommendation: `Set body text to at least 16 px and avoid anything below 12 px on phones. ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: top.p.url, viewport: 'mobile',
          evidence: compact<Evidence>([
            ...bad.slice(0, 5).map((x): Evidence => ({ kind: 'metric', label: 'Share of text smaller than 12 px', value: Math.round((x.v.smallTextRatio as number) * 100), unit: '%', threshold: 30, pageUrl: x.p.url })),
            pageShot(top.p, 'mobile', 'Phone-size view of the page'),
          ]),
          reproSteps: [`Open ${top.p.url} on a phone.`, 'Check whether you can read the text comfortably without zooming.'],
          affectedCount: bad.length,
        });
        checks.push(mkCheck('mobile.text_size', 'suspected', `${plural(bad.length, 'page')} of ${known.length} ${bad.length === 1 ? 'has' : 'have'} more than 30% of text under 12 px at phone size.`, { pages: known.length, affected: bad.length }));
      }
    }

    return { checks, findings };
  },
};
