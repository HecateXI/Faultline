import type { CheckResult, Detector, Evidence, FindingDraft, FormPurpose, InteractiveRef, PageSnapshot, Viewport } from '../../types';
import {
  WHO, clean, clip, cmpStr, compact, controlShot, ctaCandidates, getCtx, isLoaded, isSoft404, isTemporaryStatus, listPlaces, mkCheck, navErrorWords, normUrl, pageShot, parseUrl, placeOf,
  pathOf, plural, q, shortUrl, statusFromFindings, uniq, verb, viewsOf, type Ctx,
} from '../util';
import { isNonSectionFragment, mailtoProblem, telProblem } from './links';

const FORM_PURPOSES: FormPurpose[] = ['contact', 'quote', 'booking', 'checkout'];
/** Field types for which a browser sends the form when Enter is pressed (HTML "implicit submission"). */
const IMPLICIT_SUBMIT_TYPES = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'date', 'month', 'week', 'time', 'datetime-local', 'number']);
const CONTACT_WORDS = /\bcontact|get in touch|reach us|enquir|inquir|kontakt/i;
const PURPOSE_GOAL: Record<string, string> = { booking: 'book', quote: 'ask for a quote', checkout: 'pay', contact: 'get in touch' };

/** Messaging apps a customer can write to directly (WhatsApp, Messenger, Telegram, Signal, SMS). */
const MESSAGING_LINK = /^(?:sms|whatsapp|viber|signal|tg):|^https?:\/\/(?:www\.)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|m\.me|t\.me|signal\.me)\//i;

interface ContactMethods { phones: number; emails: number; links: number; messaging: number; forms: number }
function hasContactMethod(p: PageSnapshot): ContactMethods {
  return {
    phones: p.facts.phones.length,
    emails: p.facts.emails.length,
    links: p.links.filter((l) => (l.kind === 'tel' && !telProblem(l.rawHref ?? l.href)) || (l.kind === 'mailto' && !mailtoProblem(l.rawHref ?? l.href))).length,
    messaging: p.links.filter((l) => MESSAGING_LINK.test(clean(l.rawHref ?? l.href)) || MESSAGING_LINK.test(clean(l.href))).length,
    // A form only counts as a way to get in touch when a visitor can send it (or it is an embedded form tool).
    forms: p.forms.filter((f) => !!f.embeddedProvider || (FORM_PURPOSES.includes(f.purpose) && f.hasSubmitControl)).length,
  };
}
const total = (m: ContactMethods) => m.phones + m.emails + m.links + m.messaging + m.forms;

function contactChecks(ctx: Ctx, checks: CheckResult[], findings: FindingDraft[]) {
  const home = ctx.home;
  const perPage = ctx.loaded.map((p) => ({ p, m: hasContactMethod(p) }));
  const withMethod = perPage.filter((x) => total(x.m) > 0);
  // A street address is a way to find the business, not to ask it something: it does not pass this check, but it
  // does mean "no way to contact you at all" would overstate what we found.
  const withAddress = ctx.loaded.filter((p) => p.facts.addresses.length > 0);

  /* ---- contact_method_present */
  if (ctx.loaded.length === 0) {
    checks.push(mkCheck('journeys.contact_method_present', 'untested', 'No page loaded, so we could not look for contact details.'));
  } else if (withMethod.length > 0) {
    const sum = withMethod.reduce((a, x) => ({ phones: a.phones + x.m.phones, emails: a.emails + x.m.emails, links: a.links + x.m.links, messaging: a.messaging + x.m.messaging, forms: a.forms + x.m.forms }), { phones: 0, emails: 0, links: 0, messaging: 0, forms: 0 });
    const kinds = compact([sum.phones || sum.links ? 'phone' : null, sum.emails ? 'email' : null, sum.messaging ? 'messaging app' : null, sum.forms ? 'form' : null]);
    checks.push(mkCheck('journeys.contact_method_present', 'passed', `We found a way to get in touch (${kinds.join(', ') || 'call or email link'}) on ${plural(withMethod.length, 'page')}.`,
      { pagesWithContactMethod: withMethod.length, phoneMentions: sum.phones, emailMentions: sum.emails, callOrEmailLinks: sum.links, messagingLinks: sum.messaging, forms: sum.forms }));
  } else {
    const limited = ctx.snapshot.limitsHit.length > 0;
    findings.push({
      checkKey: 'journeys.contact_method_present', category: 'journeys', fingerprintParts: ['journeys.contact_method_present'],
      severity: 'high', confidence: 'suspected',
      title: withAddress.length ? 'We could not find a phone number, email address or contact form on your site' : 'We could not find any way for a customer to contact you',
      explanation: `On the ${plural(ctx.loaded.length, 'page')} we visited we found no phone number, no email address, no call, email or messaging link and no contact or booking form that can be sent${withAddress.length ? ` (we did find a street address, on ${listPlaces(withAddress)}, so visitors can find you, but not ask you anything before they come)` : ''}.${limited ? ' The scan reached its page limit, so contact details may exist on pages we did not visit.' : ''} Details shown only inside a picture, and forms embedded from a service we do not recognise, cannot be read by our scanner, so please check by eye.`,
      impact: 'A visitor who wants to ask a question or buy has no obvious way to reach you and may turn to a competitor.',
      recommendation: `Add your phone number and email address as text (not only as a picture) to the header or footer, and link a contact page from the menu. ${WHO.editor}.`,
      difficulty: 'easy', ...(home ? { pageUrl: home.url } : {}), viewport: 'both',
      evidence: compact<Evidence>([
        { kind: 'text', label: 'Pages searched for contact details', value: clip(ctx.loaded.map((p) => shortUrl(p.url)).join(', '), 600) },
        home ? pageShot(home, undefined, 'Home page as scanned') : null,
      ]),
      reproSteps: [`Open ${home?.url ?? ctx.snapshot.target.url}.`, 'Look in the header, footer and menu for a phone number, email address or contact form.'],
      affectedCount: 1,
    });
    checks.push(mkCheck('journeys.contact_method_present', 'suspected', `No phone number, email address or contact form was found on ${plural(ctx.loaded.length, 'page')}.`, { pagesSearched: ctx.loaded.length }));
  }

  /* ---- contact_reachable */
  if (!home) {
    checks.push(mkCheck('journeys.contact_reachable', 'untested', 'The home page did not load, so we could not follow the path to your contact details.'));
    return;
  }
  const contactPages = ctx.pages.filter((p) => p.pageType === 'contact' && p !== home);
  const okContact = contactPages.filter((p) => isLoaded(p) && !isSoft404(p));
  const homeLinks = new Set(home.links.filter((l) => l.kind === 'http').map((l) => normUrl(l.href)));
  const homeNorm = normUrl(home.url);
  const linkedFromHome = (p: PageSnapshot) => homeLinks.has(normUrl(p.url)) || homeLinks.has(normUrl(p.finalUrl || p.url))
    || (!!p.discoveredFrom && normUrl(p.discoveredFrom) === homeNorm) || p.depth <= 1;
  const homeMethod = total(hasContactMethod(home)) > 0 || home.pageType === 'contact';
  const reachable = okContact.filter(linkedFromHome);
  const details = { contactPages: contactPages.map((p) => ({ url: p.url, status: p.status })), contactDetailsOnHomePage: homeMethod };

  if (reachable.length > 0) {
    checks.push(mkCheck('journeys.contact_reachable', 'passed', `The contact page (${shortUrl(reachable[0]!.url)}) loads and is linked from the home page.`, details));
    return;
  }
  if (homeMethod) {
    checks.push(mkCheck('journeys.contact_reachable', 'passed', 'Contact details are shown on the home page itself.', details));
    return;
  }
  // Contact links on the home page (by wording, address or control purpose) that lead to an error.
  const contactControls = new Set(viewsOf(home).flatMap(([, v]) => v.interactive.filter((c) => c.purpose === 'contact').map((c) => c.selector)));
  const brokenLinks = home.links.filter((l) => l.kind === 'http' && l.internal
    && (CONTACT_WORDS.test(l.text) || CONTACT_WORDS.test(pathOf(l.href)) || contactControls.has(l.selector))
    && ctx.resolve(l.href, true).state === 'broken');
  const brokenPages = contactPages.filter((p) => !isLoaded(p) && ctx.resolve(p.url, true).state === 'broken');
  if (brokenLinks.length > 0 || brokenPages.length > 0) {
    const destUrl = brokenPages[0]?.url ?? brokenLinks[0]!.href;
    const r = ctx.resolve(destUrl, true);
    const link = brokenLinks.find((l) => normUrl(l.href) === normUrl(destUrl)) ?? brokenLinks[0];
    // "Temporarily unavailable" or no answer at all can be a passing outage: suspected, not a confirmed dead end.
    const uncertain = r.status === null || isTemporaryStatus(r.status);
    findings.push({
      checkKey: 'journeys.contact_reachable', category: 'journeys', fingerprintParts: ['journeys.contact_reachable'],
      severity: uncertain ? 'high' : 'critical', confidence: uncertain ? 'suspected' : 'confirmed',
      title: uncertain ? 'Your contact page did not open when we tried it' : 'Customers cannot reach your contact page: it shows an error',
      explanation: `The contact page at ${shortUrl(destUrl)} ${r.status !== null ? `answered with error ${r.status}` : `could not be opened: ${navErrorWords(r.error)}`}${link ? ` when reached through the link ${q(link.text || 'contact')} on the home page` : ''}. We also found no phone number, email address or form on the home page itself.${uncertain ? ' This kind of failure can be temporary, so please open the contact page yourself.' : ''}`,
      impact: 'A visitor who wants to get in touch follows the contact link and hits a dead end, with no other contact details in sight. Enquiries may be lost without you ever knowing.',
      recommendation: `Restore the contact page or point the menu link at the right address, and consider adding your phone number and email to the footer so they are on every page. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: home.url, viewport: 'both',
      evidence: compact<Evidence>([
        { kind: 'http', url: destUrl, method: r.method, status: r.status, error: r.error, foundOn: home.url, ...(link?.text ? { linkText: clip(link.text, 100) } : {}) },
        pageShot(home, undefined, 'Home page, where the journey starts'),
      ]),
      reproSteps: [`Open ${home.url}.`, link ? `Click ${q(link.text || 'the contact link')}.` : `Open ${destUrl}.`, 'An error appears instead of the contact page.'],
      affectedCount: 1,
    });
    checks.push(mkCheck('journeys.contact_reachable', uncertain ? 'suspected' : 'failed', `The contact page linked from the home page ${uncertain ? 'did not open when we tried it' : 'shows an error'}, and the home page has no contact details of its own.`, details));
    return;
  }
  if (contactPages.some((p) => !isLoaded(p))) {
    checks.push(mkCheck('journeys.contact_reachable', 'untested', 'The contact page answered in a way we could not judge (for example blocked or timed out).', details));
    return;
  }
  if (withMethod.length === 0 && okContact.length === 0) {
    checks.push(mkCheck('journeys.contact_reachable', 'untested', 'No contact page or contact details were found on the pages visited, so there was no path to follow (see "A way to get in touch exists").', details));
    return;
  }
  const where = okContact[0] ?? withMethod[0]!.p;
  const deeper = okContact.length > 0 ? `A contact page does exist deeper in the site (${shortUrl(where.url)})` : `Contact details do exist deeper in the site (for example on ${shortUrl(where.url)})`;
  findings.push({
    checkKey: 'journeys.contact_reachable', category: 'journeys', fingerprintParts: ['journeys.contact_reachable'],
    severity: 'medium', confidence: 'suspected',
    title: 'We found no path from your home page to your contact details',
    explanation: `The home page shows no phone number, email address or form, and we found no link from it to a contact page. ${deeper}. Menus that only open after a click can hide links from our scanner, so please check by eye.`,
    impact: 'Visitors who cannot see how to reach you within a few seconds often leave rather than search for it.',
    recommendation: `Add a clearly named "Contact" link to the main menu and put your phone number or email in the header or footer. ${WHO.editor}.`,
    difficulty: 'easy', pageUrl: home.url, viewport: 'both',
    evidence: compact<Evidence>([
      { kind: 'text', label: okContact.length ? 'Contact page found (not linked from the home page)' : 'Where contact details were found', value: clip(uniq([...okContact.map((p) => p.url), ...withMethod.map((x) => x.p.url)]).map((u) => shortUrl(u)).join(', '), 400), sourceUrl: where.url },
      pageShot(home, undefined, 'Home page: no contact details or contact link detected'),
    ]),
    reproSteps: [`Open ${home.url}.`, 'Without using search, try to find a phone number, email address or a link to a contact page.'],
    affectedCount: 1,
  });
  checks.push(mkCheck('journeys.contact_reachable', 'suspected', 'Contact details exist on the site but we found no path to them from the home page.', details));
}

type CtaState = 'ok' | 'broken' | 'dead' | 'unverified';
interface CtaHit { page: PageSnapshot; viewport: Viewport; control: InteractiveRef; state: CtaState; dest: string | null; status: number | null; error: string | null; method: string; why: string }

function judgeCta(ctx: Ctx, p: PageSnapshot, c: InteractiveRef): Omit<CtaHit, 'page' | 'viewport' | 'control'> {
  const none = { dest: null, status: null, error: null, method: 'GET' };
  const href = clean(c.href);
  if (!href || /^javascript:/i.test(href)) {
    return c.deadControlHint ? { ...none, state: 'dead', why: 'has no destination and no action we could detect' } : { ...none, state: 'unverified', why: 'works through a script; we do not click buttons' };
  }
  if (/^tel:/i.test(href)) return { ...none, state: telProblem(href) ? 'unverified' : 'ok', why: 'call link' };
  if (/^mailto:/i.test(href)) return { ...none, state: mailtoProblem(href) ? 'unverified' : 'ok', why: 'email link' };
  const abs = parseUrl(href, p.finalUrl || p.url);
  if (!abs || !/^https?:$/.test(abs.protocol)) return { ...none, state: c.deadControlHint ? 'dead' : 'unverified', why: 'has a destination we could not read' };
  const samePage = normUrl(abs.href) === normUrl(p.finalUrl || p.url) || normUrl(abs.href) === normUrl(p.url);
  if (samePage) {
    if (abs.hash && abs.hash !== '#') {
      const anchor = p.links.find((l) => l.kind === 'anchor' && (l.rawHref ?? l.href).endsWith(abs.hash));
      if (anchor && anchor.anchorTargetExists === false && !isNonSectionFragment(abs.hash)) return { ...none, dest: abs.href, state: 'dead', why: `jumps to "${clip(abs.hash, 40)}", a section that is not on the page, so nothing visible happens` };
      return { ...none, dest: abs.href, state: anchor?.anchorTargetExists ? 'ok' : 'unverified', why: 'jumps to a section of the same page' };
    }
    // A button that points at the page it is on works as long as that page loads (it did: we are on it).
    return c.deadControlHint ? { ...none, state: 'dead', why: 'only points back to the page it is on (an empty "#" link), so pressing it takes the visitor nowhere' } : { ...none, dest: abs.href, status: p.status, method: 'BROWSER', state: 'ok', why: 'links to this page, which loads' };
  }
  const r = ctx.resolve(abs.href, ctx.isInternal(abs.href));
  const base = { dest: abs.href, status: r.status, error: r.error, method: r.method };
  if (r.state === 'ok') {
    const target = ctx.pageByUrl.get(normUrl(abs.href));
    return { ...base, state: 'ok', why: target && isSoft404(target) ? 'loads (but may be a "not found" page)' : 'destination loads' };
  }
  if (r.state === 'broken') return { ...base, state: 'broken', why: r.status !== null ? `destination answered with error ${r.status}` : 'destination could not be opened' };
  return { ...base, state: 'unverified', why: r.state === 'unknown' ? 'destination was not checked within the scan limits' : 'destination could not be judged (blocked or timed out)' };
}

function ctaCheck(ctx: Ctx, checks: CheckResult[], findings: FindingDraft[]) {
  // Prominent call-to-action buttons; any booking/quote/checkout/contact link when none is marked prominent.
  const ctas = ctaCandidates(ctx);
  if (ctas.length === 0) {
    const anyViews = ctx.loaded.some((p) => viewsOf(p).length > 0);
    checks.push(mkCheck('journeys.primary_cta_works', anyViews ? 'not_applicable' : 'untested',
      anyViews ? 'No booking, quote, checkout or contact buttons were found on the pages visited.' : 'No rendered page view was captured, so call-to-action buttons could not be inspected.'));
    return;
  }
  const groups = new Map<string, CtaHit[]>();
  for (const x of ctas) {
    const j = judgeCta(ctx, x.page, x.control);
    const k = `${x.control.purpose}|${clean(x.control.text).toLowerCase()}|${j.dest ? normUrl(j.dest) : ''}|${j.state}`;
    const hit = { ...x, ...j };
    const g = groups.get(k); if (g) g.push(hit); else groups.set(k, [hit]);
  }
  const own: FindingDraft[] = [];
  const counts: Record<CtaState, number> = { ok: 0, broken: 0, dead: 0, unverified: 0 };
  const seenFp = new Set<string>();
  for (const [, hits] of Array.from(groups.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const h = hits[0]!;
    counts[h.state]++;
    if (h.state !== 'broken' && h.state !== 'dead') continue;
    const fpKey = `${h.control.purpose}|${clean(h.control.text).toLowerCase()}`;
    if (seenFp.has(fpKey)) continue;
    seenFp.add(fpKey);
    const pagesOn = uniq(hits.map((x) => x.page.url));
    const text = clean(h.control.text);
    const goal = PURPOSE_GOAL[h.control.purpose] ?? 'continue';
    const viewport: Viewport | 'both' = uniq(hits.map((x) => x.viewport)).length > 1 ? 'both' : h.viewport;
    const shot = controlShot(h.page, h.viewport, h.control, `The ${q(text)} button`);
    if (h.state === 'broken') {
      // Certain only when the answer is a definite error a customer would get too. A checkout step is opened by us
      // with an empty basket (we never add products), "temporarily unavailable" is temporary by definition, and a
      // destination that did not answer at all may have been briefly down: those are suspected.
      const target = h.dest ? ctx.pageByUrl.get(normUrl(h.dest)) : undefined;
      const emptyBasket = (h.control.purpose === 'checkout' || target?.pageType === 'checkout') && h.status !== null && h.status >= 500;
      const temporary = isTemporaryStatus(h.status);
      const noAnswer = h.status === null;
      const uncertain = emptyBasket || temporary || noAnswer;
      const answer = h.status !== null ? `the server answered with error ${h.status}` : `it could not be opened: ${navErrorWords(h.error)}`;
      own.push({
        checkKey: 'journeys.primary_cta_works', category: 'journeys', fingerprintParts: ['journeys.primary_cta_works', h.control.purpose, text],
        severity: uncertain ? 'high' : 'critical', confidence: uncertain ? 'suspected' : 'confirmed',
        title: uncertain
          ? `${q(text)} led to ${h.status !== null ? `an error page (${h.status})` : 'a page that did not open'} when we tried it`
          : `${q(text)} leads to ${h.status !== null ? `an error page (${h.status})` : 'a page that does not open'}`,
        explanation: `The ${q(text)} button on ${listPlaces(hits.map((x) => x.page))} points to ${shortUrl(h.dest ?? '')}. When we requested that address ${answer}. We followed the link only; nothing was submitted.`
          + (emptyBasket ? ' We never add anything to a basket during a scan, so we opened this step with an empty basket; a customer with items in the basket may or may not get the same error, so please test a purchase yourself.'
            : temporary ? ' This answer means the server could not deliver the page at that moment, which is often temporary, so please try the button yourself.'
              : noAnswer ? ' A destination that does not answer at all can be a temporary outage, so please try the button yourself.' : ''),
        impact: uncertain
          ? `This is the button customers press when they are ready to ${goal}. If they get the same error, they cannot continue, and some will not try again.`
          : `This is the button customers press when they are ready to ${goal}. Each one who presses it reaches an error instead, and some will not try again.`,
        recommendation: emptyBasket
          ? `Put a product in the basket and press ${q(text)} yourself, on a phone and a computer. If the error appears, ask your web developer to check the shop's error log; if it only happens with an empty basket, consider sending visitors back to the basket instead of showing an error. ${WHO.developer}.`
          : `Point the button at the correct, working address, or restore the page it should open. Then press it yourself on a phone and a computer to confirm. ${WHO.editor}.`,
        difficulty: 'easy', pageUrl: h.page.url, viewport,
        evidence: compact<Evidence>([
          { kind: 'http', url: h.dest ?? '', method: h.method, status: h.status, error: h.error, foundOn: h.page.url, linkText: clip(text, 100) },
          shot,
        ]),
        reproSteps: [`Open ${h.page.url} on ${h.viewport === 'mobile' ? 'a phone (or a 390 px wide browser window)' : 'a desktop browser'}.`, ...(emptyBasket ? ['Add a product to the basket first.'] : []), `Press ${q(text)}.`, uncertain ? 'Check whether the next step appears or an error page is shown.' : 'An error page appears instead of the next step.'],
        affectedCount: pagesOn.length,
      });
    } else {
      own.push({
        checkKey: 'journeys.primary_cta_works', category: 'journeys', fingerprintParts: ['journeys.primary_cta_works', h.control.purpose, text],
        severity: 'high', confidence: 'suspected',
        title: `${q(text)} does not appear to lead anywhere`,
        explanation: `The ${q(text)} button on ${listPlaces(hits.map((x) => x.page))} ${h.why}. We never press buttons that could change something during a public scan, and a script we cannot see could still handle the press, so we cannot be certain: please try it yourself.`,
        impact: `This is the button customers press when they are ready to ${goal}. If nothing happens, they are likely to give up.`,
        recommendation: `Press the button yourself. If nothing happens, set its destination to your ${h.control.purpose === 'contact' ? 'contact' : h.control.purpose} page or tool. ${WHO.editor}; if it should open a booking widget or pop-up, ${WHO.developer.charAt(0).toLowerCase()}${WHO.developer.slice(1)}.`,
        difficulty: 'easy', pageUrl: h.page.url, viewport,
        evidence: compact<Evidence>([
          shot,
          { kind: 'element', selector: h.control.selector, pageUrl: h.page.url, note: `Button text: ${clip(text, 80)}; it ${h.why}.` },
        ]),
        reproSteps: [`Open ${h.page.url} on ${h.viewport === 'mobile' ? 'a phone (or a 390 px wide browser window)' : 'a desktop browser'}.`, `Press ${q(text)}.`, 'Check whether anything happens.'],
        affectedCount: pagesOn.length,
      });
    }
  }
  findings.push(...own);
  const details = { callToActions: groups.size, working: counts.ok, broken: counts.broken, noDestination: counts.dead, notVerified: counts.unverified, partiallyUntested: counts.unverified > 0 };
  const unv = counts.unverified ? `; ${plural(counts.unverified, 'button')} could not be verified without clicking` : '';
  if (own.length > 0) {
    const problems = compact([
      counts.broken ? `${plural(counts.broken, 'main button')} of ${groups.size} ${verb(counts.broken, 'leads', 'lead')} to an error` : null,
      counts.dead ? `${plural(counts.dead, 'main button')}${counts.broken ? '' : ` of ${groups.size}`} ${verb(counts.dead, 'appears', 'appear')} to lead nowhere` : null,
    ]);
    checks.push(mkCheck('journeys.primary_cta_works', statusFromFindings(own), `${problems.join('; ')}${unv}.`, details));
  } else if (counts.ok === 0) {
    checks.push(mkCheck('journeys.primary_cta_works', 'untested', `We found ${plural(groups.size, 'main button')} but could not verify where ${groups.size === 1 ? 'it leads' : 'they lead'} without clicking.`, details));
  } else {
    checks.push(mkCheck('journeys.primary_cta_works', 'passed', `${plural(counts.ok, 'main button')} lead${counts.ok === 1 ? 's' : ''} to a page that loads${unv}.`, details));
  }
}

function formChecks(ctx: Ctx, checks: CheckResult[], findings: FindingDraft[]) {
  const forms = ctx.loaded.flatMap((p) => p.forms.map((f) => ({ p, f })));
  const distinct = new Map<string, typeof forms>();
  for (const x of forms) {
    const k = `${x.f.purpose}|${x.f.selector}|${x.f.action ? pathOf(parseUrl(x.f.action, x.p.url)?.href ?? x.f.action) : ''}|${x.f.embeddedProvider ?? ''}`;
    distinct.set(k, [...(distinct.get(k) ?? []), x]);
  }
  /* ---- forms_submission: never tested in public scans */
  checks.push(mkCheck('journeys.forms_submission', 'untested',
    distinct.size === 0
      ? 'No forms were found; form submissions are never tested in public scans and are only tested in authorized journey tests.'
      : `${plural(distinct.size, 'form')} found. We did not submit ${distinct.size === 1 ? 'it' : 'them'}: submissions are only tested in authorized journey tests, never in a public scan.`,
    { formsFound: distinct.size, purposes: uniq(forms.map((x) => x.f.purpose)).sort(), reason: 'public scans are passive' }));

  /* ---- form_integrity */
  const key = Array.from(distinct.entries()).filter(([, g]) => FORM_PURPOSES.includes(g[0]!.f.purpose)).sort((a, b) => cmpStr(a[0], b[0]));
  if (key.length === 0) {
    checks.push(mkCheck('journeys.form_integrity', ctx.loaded.length ? 'not_applicable' : 'untested', ctx.loaded.length ? 'No contact, quote, booking or checkout forms were found.' : 'No page loaded, so forms could not be inspected.'));
    return;
  }
  const own: FindingDraft[] = [];
  for (const [, g] of key) {
    const { p, f } = g[0]!;
    const pagesOn = uniq(g.map((x) => x.p.url));
    const name = `${f.purpose} form`;
    const fieldNote = `Fields: ${clip(f.fields.map((x) => x.label || x.name || x.type).join(', '), 160) || 'none detected'}`;
    if (!f.hasSubmitControl && !f.embeddedProvider) {
      // Browsers only send a form with the Enter key when it has exactly one text-like field. With no button or
      // other clickable control in the form at all (the collector looks for script-driven "send" controls too)
      // and zero or several text-like fields, a visitor has no way to send it: confirmed.
      const enterFields = f.fields.filter((x) => IMPLICIT_SUBMIT_TYPES.has(x.type.toLowerCase())).length;
      const certain = enterFields !== 1 && f.fields.length >= 2;
      own.push({
        checkKey: 'journeys.form_integrity', category: 'journeys', fingerprintParts: ['journeys.form_integrity', 'no_submit', f.purpose, pathOf(p.url)],
        severity: 'high', confidence: certain ? 'confirmed' : 'suspected',
        title: certain ? `The ${name} on ${placeOf(p)} has no send button` : `We could not find a send button for the ${name} on ${placeOf(p)}`,
        explanation: certain
          ? `We found a ${name} with ${plural(f.fields.length, 'field')} (${clip(f.fields.map((x) => x.label || x.name || x.type).join(', '), 120)}) but no button or other control to send it, and a form like this cannot be sent with the Enter key either. A visitor who fills it in has no way to send it. We did not submit anything.`
          : `We found a ${name} with ${plural(f.fields.length, 'field')} but could not detect any button to send it. ${enterFields === 1 ? 'A visitor could still send it by pressing Enter in the field, but few people know that. ' : ''}Some forms send in unusual ways our scanner cannot see, so please check it by eye. We did not submit anything.`,
        impact: 'If visitors fill in the form and then find no way to send it, the enquiry is lost and they may not try another route.',
        recommendation: `Open the form and check a clearly labelled send button is visible on both phone and computer. If it is missing, add it back in the form settings. ${WHO.editor}.`,
        difficulty: 'easy', pageUrl: p.url, viewport: 'both',
        evidence: compact<Evidence>([
          { kind: 'element', selector: f.selector, pageUrl: p.url, note: `${fieldNote}. No submit control detected.` },
          pageShot(p, undefined, `Page containing the ${name}`),
        ]),
        reproSteps: [`Open ${p.url}.`, `Scroll to the ${name}.`, 'Look for a button to send it.'],
        affectedCount: pagesOn.length,
      });
      continue;
    }
    const action = f.action ? parseUrl(f.action, p.finalUrl || p.url) : null;
    if (action && /^https?:$/.test(action.protocol) && ctx.isInternal(action.href) && normUrl(action.href) !== normUrl(p.url)) {
      const r = ctx.resolve(action.href, true);
      if (r.state === 'broken') {
        // We only ever open the address (GET). A form that sends with GET does exactly that, so the error is what a
        // visitor gets. A POST form is handled by different server code: many form handlers answer a plain visit with
        // "not found" or an error and still accept the real submission, so that case stays suspected.
        const sameRequest = f.method.toLowerCase() === 'get' && !isTemporaryStatus(r.status) && r.status !== null;
        own.push({
          checkKey: 'journeys.form_integrity', category: 'journeys', fingerprintParts: ['journeys.form_integrity', 'action', f.purpose, pathOf(action.href)],
          severity: sameRequest ? 'high' : 'medium', confidence: sameRequest ? 'confirmed' : 'suspected',
          title: sameRequest ? `The ${name} on ${placeOf(p)} sends to an address that returns an error` : `The ${name} on ${placeOf(p)} may send to an address that does not work`,
          explanation: sameRequest
            ? `The form is set to send its contents to ${shortUrl(action.href)} in the address itself (a "GET" form). When we opened that address (without submitting anything) the server answered with error ${r.status}, which is what a visitor who sends the form would get. We did not submit the form.`
            : `The form is set to send its contents to ${shortUrl(action.href)}. When we opened that address (without submitting anything) ${r.status !== null ? `the server answered with error ${r.status}` : 'it could not be opened'}. Many form handlers answer a plain visit like this and still accept a real submission, so this is a signal, not proof: please send a test message.`,
          impact: 'Visitors may fill in the form and see an error, or believe it was sent when nothing arrives. Lost enquiries like this are easy to miss.',
          recommendation: `Send a test message through the form yourself and confirm it arrives. If it does not, correct the form's destination in its settings. ${WHO.developer}.`,
          difficulty: 'moderate', pageUrl: p.url, viewport: 'both',
          evidence: compact<Evidence>([
            { kind: 'http', url: action.href, method: r.method, status: r.status, error: r.error, foundOn: p.url },
            { kind: 'element', selector: f.selector, pageUrl: p.url, note: `Form destination: ${clip(f.action, 120)}. ${fieldNote}.` },
          ]),
          reproSteps: [`Open ${p.url}.`, `Fill in the ${name} with a test message and send it.`, 'Check whether a confirmation appears and whether the message arrives.'],
          affectedCount: pagesOn.length,
        });
      }
    }
  }
  findings.push(...own);
  if (own.length) checks.push(mkCheck('journeys.form_integrity', statusFromFindings(own), `${plural(own.length, 'form')} of ${key.length} inspected ${own.length === 1 ? 'looks' : 'look'} incomplete or send${own.length === 1 ? 's' : ''} to a broken address.`, { formsInspected: key.length, problems: own.length }));
  else checks.push(mkCheck('journeys.form_integrity', 'passed', `${plural(key.length, 'form')} inspected: each has a send button and no known-broken destination (nothing was submitted).`, { formsInspected: key.length }));
}

export const journeysDetector: Detector = {
  id: 'journeys',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const checks: CheckResult[] = [];
    const findings: FindingDraft[] = [];
    contactChecks(ctx, checks, findings);
    ctaCheck(ctx, checks, findings);
    formChecks(ctx, checks, findings);
    return { checks, findings };
  },
};
