/**
 * Business-information consistency: does the site tell customers two different things?
 * Every finding here is 'suspected': we compare what pages say, we never know which value is correct,
 * and the wording always asks the owner to check rather than claiming one value is wrong.
 */
import type { CheckResult, Detector, Evidence, FactMention, FindingDraft, OpeningHoursMention, PageSnapshot, PriceMention } from '../../types';
import {
  WHO, clean, clip, cmpStr, compact, getCtx, isKeyPage, levenshtein, listPlaces, listUrls, mkCheck, pageShot, placeOf, plural, q, uniq, upperFirst, type Ctx,
} from '../util';
import { telNumberPart } from './links';

/* ------------------------------------------------------------------ shared helpers */

/** header / footer when the selector says so; 'template' for links the collector saw inside nav/header/footer. */
type Region = 'header' | 'footer' | 'template';
type FactSource = FactMention['source'];
interface Fact { page: PageSnapshot; key: string; display: string; context: string; source: FactSource; selector?: string; region: Region | null }

const STRUCTURED: FactSource[] = ['jsonld', 'meta'];
const isStructured = (f: Fact) => STRUCTURED.includes(f.source);

export function regionOf(selector: string | undefined | null): Exclude<Region, 'template'> | null {
  const s = (selector ?? '').toLowerCase();
  if (!s) return null;
  if (/footer|site-?info|colophon|bottom/.test(s)) return 'footer';
  if (/header|\bnav\b|navbar|top-?bar|masthead/.test(s)) return 'header';
  return null;
}

/**
 * Region of a fact on its page. Collector selectors are short unique paths that often do not name the
 * footer, so a fact found in a link the collector flagged as inside nav/header/footer counts as 'template'.
 */
function factRegion(p: PageSnapshot, selector: string | undefined): Region | null {
  const named = regionOf(selector);
  if (named || !selector) return named;
  return p.links.some((l) => l.inNav && l.selector === selector) ? 'template' : null;
}

const REGION_WORDS: Record<Region, string> = {
  header: 'the header at the top of your pages', footer: 'the footer at the bottom of your pages', template: 'the header, menu or footer of your pages',
};
const REGION_NAME: Record<Region, string> = { header: 'header', footer: 'footer', template: 'header or footer' };

/** String values of `field` anywhere inside JSON-LD blocks (bounded walk; content is untrusted). */
export function jsonLdValues(blocks: unknown[], field: string): string[] {
  const out: string[] = [];
  let budget = 2000;
  const walk = (node: unknown, depth: number) => {
    if (budget-- <= 0 || depth > 10 || node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const x of node) walk(x, depth + 1); return; }
    const rec = node as Record<string, unknown>;
    const v = rec[field];
    if (typeof v === 'string') out.push(v);
    else if (Array.isArray(v)) for (const x of v) if (typeof x === 'string') out.push(x);
    for (const [k, child] of Object.entries(rec)) if (k !== field && child && typeof child === 'object') walk(child, depth + 1);
  };
  for (const b of blocks ?? []) walk(b, 0);
  return uniq(out.map((x) => clean(x)).filter(Boolean)).slice(0, 20);
}

function fold(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Pages P, Q (P != Q) whose value sets do not overlap at all: the plainest form of "two pages disagree". */
function hasDisjointPair(sets: Array<Set<string>>): boolean {
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      const a = sets[i]!, b = sets[j]!;
      if (![...a].some((x) => b.has(x))) return true;
    }
  }
  return false;
}

/** Same digits except two neighbours swapped ("0123" vs "0132"). */
export function adjacentSwap(a: string, b: string): boolean {
  if (a.length !== b.length || a === b) return false;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
  return diff.length === 2 && diff[1] === diff[0]! + 1 && a[diff[0]!] === b[diff[1]!] && a[diff[1]!] === b[diff[0]!];
}

function hamming(a: string, b: string): number {
  if (a.length !== b.length) return Number.POSITIVE_INFINITY;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/** One comparison value per distinct key: the first page it appears on, with the other pages named in the context. */
function comparisonValues(groups: Array<{ facts: Fact[] }>, describe?: (f: Fact) => string): Array<{ value: string; sourceUrl: string; context: string }> {
  return groups.map(({ facts }) => {
    const f = facts[0]!;
    const pages = uniq(facts.map((x) => x.page.url));
    const where = isStructured(f) ? 'structured data for search engines' : describe ? describe(f) : '';
    const others = pages.length > 1 ? ` (also on ${listUrls(pages.slice(1), 3)})` : '';
    return { value: clip(f.display, 80), sourceUrl: f.page.url, context: clip(`${where ? `${where}: ` : ''}${clean(f.context) || clip(f.display, 80)}${others}`, 240) };
  });
}

function groupByKey(facts: Fact[]): Array<{ key: string; facts: Fact[] }> {
  const m = new Map<string, Fact[]>();
  for (const f of facts) m.set(f.key, [...(m.get(f.key) ?? []), f]);
  return Array.from(m.entries()).map(([key, fs]) => ({ key, facts: fs })).sort((a, b) => b.facts.length - a.facts.length || cmpStr(a.key, b.key));
}

/** `region` is the display name ("footer", "header or footer"). */
interface Conflict { kind: string; groups: Array<{ key: string; facts: Fact[] }>; note: string; region: string }

/**
 * Pages P, Q whose template values do not overlap AND where neither page shows the other's value anywhere
 * visible. The second condition matters because the collector keeps one mention per value per page: a footer
 * that lists two labelled numbers ("Shop", "Catering") on every page can look like "only one number in the
 * footer" on a page where the other number was first seen in the body.
 */
function pagesDisagree(byPage: Map<string, Set<string>>, visibleOnPage: Map<string, Set<string>>): boolean {
  const entries = Array.from(byPage.entries());
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [pu, a] = entries[i]!, [qu, b] = entries[j]!;
      if ([...a].some((x) => b.has(x))) continue;
      const onQ = visibleOnPage.get(qu) ?? new Set<string>(), onP = visibleOnPage.get(pu) ?? new Set<string>();
      if ([...a].some((x) => onQ.has(x)) || [...b].some((x) => onP.has(x))) continue;
      return true;
    }
  }
  return false;
}

/**
 * Branch or location pages: every value is shown on pages that state their own street address, and no two values
 * share an address. A header that shows the Gent number on the Gent page and the Brugge number on the Brugge page
 * is doing its job.
 */
function separateLocations(groups: Array<{ key: string; facts: Fact[] }>): boolean {
  const addressesOf = (g: { facts: Fact[] }) => new Set(g.facts.flatMap((f) => f.page.facts.addresses.map((a) => clean(a.normalized || a.raw).toLowerCase())).filter((a) => a.length >= 8));
  const sets = groups.map(addressesOf);
  if (sets.some((x) => x.size === 0)) return false;
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) if ([...sets[i]!].some((a) => sets[j]!.has(a))) return false;
  return true;
}

/** Same place on the page template (header or footer) shows different values on different pages. */
function regionConflicts(facts: Fact[]): Conflict[] {
  const out: Conflict[] = [];
  const visibleOnPage = new Map<string, Set<string>>();
  for (const f of facts) {
    if (isStructured(f)) continue;
    const s = visibleOnPage.get(f.page.url) ?? new Set<string>(); s.add(f.key); visibleOnPage.set(f.page.url, s);
  }
  const run = (region: Region, inRegion: Fact[]) => {
    const byPage = new Map<string, Set<string>>();
    for (const f of inRegion) { const s = byPage.get(f.page.url) ?? new Set<string>(); s.add(f.key); byPage.set(f.page.url, s); }
    if (byPage.size < 2) return;
    const groups = groupByKey(inRegion);
    if (groups.length < 2 || !pagesDisagree(byPage, visibleOnPage)) return;
    if (separateLocations(groups)) return;
    out.push({ kind: `region_${region}`, region: REGION_NAME[region], groups, note: `in ${REGION_WORDS[region]}` });
  };
  for (const region of ['header', 'footer'] as const) run(region, facts.filter((f) => f.region === region && !isStructured(f)));
  // Coarser comparison over everything in the page template, for selectors that do not name the region.
  if (out.length === 0) run('template', facts.filter((f) => f.region !== null && !isStructured(f)));
  return out;
}

/* ------------------------------------------------------------------ phones */

/** Comparison key: the last 8 digits, which ignores +country / leading-0 differences between notations. */
export function phoneKey(raw: string): string | null {
  // Extensions and post-dial digits ("ext. 12", ";ext=12", ",12") belong to the same line, not to another number.
  const number = /^tel:/i.test(raw) ? telNumberPart(raw) : raw.replace(/(?<=\d)\s*(?:ext\.?|extension|x|toestel|poste|durchwahl)\s*\.?\s*\d{1,6}\s*$/i, '');
  const s = number.replace(/\(\s*0\s*\)/g, '');
  const d = s.replace(/\D/g, '');
  if (d.length < 7 || d.length > 16) return null;
  return d.slice(-8);
}
export function isPlaceholderPhone(raw: string): boolean {
  const d = raw.replace(/\D/g, '');
  return /^(?:1)?555\d{7}$|^(?:0|1)?5550\d{3}$|1234567890|0123456789|^0+$|^(\d)\1{6,}$/.test(d) || /\b555[-. ]01\d\d\b/.test(raw);
}
const PHONE_ROLE = /\b(fax|sales|verkoop|vente|vertrieb|support|service|helpdesk|bookings?|reservations?|reservaties|emergency|spoed|urgence|notfall|mobile|mobiel|gsm|handy|portable|whats ?app|office|kantoor|bureau|shop|store|winkel|magasin|warehouse|magazijn|kitchen|keuken|reception|onthaal|accounts?|billing|facturatie|after ?hours)\b/gi;
function roles(context: string): Set<string> { return new Set(Array.from(fold(context).matchAll(PHONE_ROLE), (m) => m[1]!.replace(/\s/g, ''))); }
function rolesDiffer(a: Fact, b: Fact): boolean {
  const ra = roles(a.context), rb = roles(b.context);
  return ra.size > 0 && rb.size > 0 && ![...ra].some((x) => rb.has(x));
}

function gatherPhones(ctx: Ctx): Fact[] {
  const out: Fact[] = [];
  for (const p of ctx.loaded) {
    const seen = new Set<string>();
    for (const m of p.facts.phones) {
      const key = phoneKey(m.normalized || m.raw);
      if (!key || isPlaceholderPhone(m.normalized || m.raw)) continue;
      // Tap-to-call facts carry the dialled digits as raw and the link text as context: show what visitors read.
      const shown = m.source === 'link' ? phoneCandidates(m.context).find((c) => phoneKey(c) === key) ?? '' : '';
      out.push({ page: p, key, display: shown || clean(m.raw) || m.normalized, context: m.context, source: m.source, selector: m.selector, region: factRegion(p, m.selector) });
      seen.add(`${m.source}|${key}`);
    }
    for (const t of jsonLdValues(p.jsonLd, 'telephone')) {
      const key = phoneKey(t);
      if (!key || isPlaceholderPhone(t) || seen.has(`jsonld|${key}`)) continue;
      seen.add(`jsonld|${key}`);
      out.push({ page: p, key, display: t, context: 'telephone', source: 'jsonld', region: null });
    }
  }
  return out;
}

/** Phone-number-shaped substrings of a text (7-16 digits), as written. */
function phoneCandidates(text: string): string[] {
  return Array.from(clean(text).matchAll(/(?:\+|00)?\(?\d[\d\s().\-/]{5,20}\d/g), (m) => m[0].trim()).filter((c) => { const n = c.replace(/\D/g, '').length; return n >= 7 && n <= 16; });
}

/** Numbers shown as link text that differ from the number the link actually dials. */
function telLinkMismatches(ctx: Ctx): Array<{ page: PageSnapshot; shown: string; dials: string; selector?: string }> {
  const out: Array<{ page: PageSnapshot; shown: string; dials: string; selector?: string }> = [];
  for (const p of ctx.loaded) {
    for (const l of p.links) {
      if (l.kind !== 'tel') continue;
      const hrefKey = phoneKey(l.rawHref ?? l.href);
      if (!hrefKey) continue;
      const candidates = phoneCandidates(l.text);
      if (candidates.length === 0 || candidates.some((c) => phoneKey(c) === hrefKey)) continue;
      out.push({ page: p, shown: candidates[0]!, dials: clean(l.rawHref ?? l.href).replace(/^tel:/i, ''), selector: l.selector });
    }
  }
  return out;
}

/** Visible numbers that differ by one or two digits and never appear together on one page (likely a typo). */
function nearDuplicates(facts: Fact[]): Array<[{ key: string; facts: Fact[] }, { key: string; facts: Fact[] }]> {
  const visible = groupByKey(facts.filter((f) => !isStructured(f)));
  const pairs: Array<[{ key: string; facts: Fact[] }, { key: string; facts: Fact[] }]> = [];
  for (let i = 0; i < visible.length; i++) {
    for (let j = i + 1; j < visible.length; j++) {
      const a = visible[i]!, b = visible[j]!;
      const d = hamming(a.key, b.key);
      if (d < 1 || d > 2) continue;
      const pagesA = new Set(a.facts.map((f) => f.page.url));
      // Shown side by side usually means deliberately different lines (…45 67 and …45 68), except for two swapped
      // neighbouring digits (…01 23 vs …01 32), the classic typo: a footer number and a body number on the same
      // contact page can disagree that way (docs/ACCURACY_NOTES.md, Harbour Lane Dental).
      if (b.facts.some((f) => pagesA.has(f.page.url)) && !adjacentSwap(a.key, b.key)) continue;
      if (rolesDiffer(a.facts[0]!, b.facts[0]!)) continue;        // labelled as different lines (fax, sales, ...)
      pairs.push([a, b]);
    }
  }
  return pairs;
}

function phoneCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const facts = gatherPhones(ctx);
  const findings: FindingDraft[] = [];
  const visible = facts.filter((f) => !isStructured(f));
  const structured = facts.filter(isStructured);
  const visibleKeys = new Set(visible.map((f) => f.key));
  const common = {
    checkKey: 'consistency.phone', category: 'consistency' as const, confidence: 'suspected' as const, difficulty: 'easy' as const,
    impact: 'Customers who use the wrong number cannot reach you, and may not try again. A number that differs between pages also makes the business look less reliable.',
  };

  /* tel: link shows one number but dials another */
  const mism = telLinkMismatches(ctx);
  if (mism.length) {
    const pages = uniq(mism.map((m) => m.page.url));
    const m = mism.find((x) => isKeyPage(x.page)) ?? mism[0]!;
    findings.push({
      ...common, fingerprintParts: ['consistency.phone', 'tel_link_mismatch'], severity: 'high',
      title: `The call button shows ${q(m.shown, 30)} but dials ${q(m.dials, 30)}`,
      explanation: `A tap-to-call link displays one number while its link address contains a different one, on ${listUrls(pages)}. A visitor who taps it calls the number in the address, not the one they read. Please check which number is correct.`,
      recommendation: `Edit the link so the number shown and the number in the "tel:" address are the same. ${WHO.editor}.`,
      pageUrl: m.page.url, viewport: 'mobile',
      evidence: compact<Evidence>([
        { kind: 'comparison', label: 'Tap-to-call link: number shown vs number dialled', values: mism.slice(0, 6).flatMap((x) => [
          { value: clip(x.shown, 40), sourceUrl: x.page.url, context: 'Number shown in the link text' },
          { value: clip(x.dials, 40), sourceUrl: x.page.url, context: 'Number in the link address (what the phone dials)' },
        ]) },
        m.selector ? { kind: 'element', selector: m.selector, pageUrl: m.page.url, note: `Link text: ${clip(m.shown, 40)}; link address: tel:${clip(m.dials, 40)}` } : null,
      ]),
      reproSteps: [`Open ${m.page.url} on a phone.`, `Tap the number ${q(m.shown, 30)}.`, `The phone offers to call ${q(m.dials, 30)} instead.`],
      affectedCount: pages.length,
    });
  }

  /* header / footer show a different number on different pages */
  const regionKeys = new Set<string>();
  for (const c of regionConflicts(facts)) {
    const pages = uniq(c.groups.flatMap((g) => g.facts.map((f) => f.page.url)));
    const keys = c.groups.map((g) => g.key);
    keys.forEach((k) => regionKeys.add(k));
    const typo = keys.some((a, i) => keys.slice(i + 1).some((b) => { const d = hamming(a, b); return d >= 1 && d <= 2; }));
    findings.push({
      ...common, fingerprintParts: ['consistency.phone', c.kind], severity: 'medium',
      title: `Your ${c.region} shows a different phone number on some pages`,
      explanation: `We found ${plural(c.groups.length, 'different phone number')} ${c.note}: ${c.groups.map((g) => `${q(g.facts[0]!.display, 30)} on ${plural(uniq(g.facts.map((f) => f.page.url)).length, 'page')}`).join(', ')}. The same part of the page normally shows the same number everywhere, so one of them may be out of date${typo ? '; the numbers differ by only one or two digits, which often means a typo' : ''}. Please check which is correct.`,
      recommendation: `Decide which number is current and use it in the ${c.region} of every page. If your site uses a shared ${c.region}, a page may have an old copy or a cached version. ${WHO.editor}.`,
      pageUrl: c.groups[c.groups.length - 1]!.facts[0]!.page.url, viewport: 'both',
      evidence: [{ kind: 'comparison', label: `Phone number in the ${c.region}`, values: comparisonValues(c.groups) }],
      reproSteps: [...c.groups.slice(0, 3).map((g) => `Open ${g.facts[0]!.page.url} and look at the phone number in the ${c.region}: ${clip(g.facts[0]!.display, 30)}.`), 'Compare the numbers.'],
      affectedCount: pages.length,
    });
  }

  /* structured data number not shown anywhere */
  const hiddenStructured = groupByKey(structured.filter((f) => !visibleKeys.has(f.key)));
  if (hiddenStructured.length && visible.length) {
    const vis = groupByKey(visible).slice(0, 3);
    const near = hiddenStructured.some((h) => vis.some((v) => { const d = hamming(h.key, v.key); return d >= 1 && d <= 2; }));
    const f = hiddenStructured[0]!.facts[0]!;
    findings.push({
      ...common, fingerprintParts: ['consistency.phone', 'structured_data'], severity: 'medium',
      title: 'Search engines are given a phone number that your pages do not show',
      explanation: `Your pages include structured data (hidden information read by Google and other services) with the number ${q(f.display, 30)}, but that number does not appear in the visible text of the pages we visited, which show ${vis.map((g) => q(g.facts[0]!.display, 30)).join(', ')}.${near ? ' The numbers differ by only one or two digits, which often means a typo.' : ''} Search results and maps may show the number from the structured data. Please check which is correct.`,
      recommendation: `Update the telephone number in your site's structured data (often set in an SEO plugin or the theme's business settings) so it matches the number on your pages. ${WHO.developer} if you cannot find the setting.`,
      pageUrl: f.page.url, viewport: 'both',
      evidence: [{ kind: 'comparison', label: 'Phone number: structured data vs visible text', values: comparisonValues([...hiddenStructured, ...vis]) }],
      reproSteps: [`Open https://search.google.com/test/rich-results and enter ${f.page.url}.`, `Look for the telephone value: ${clip(f.display, 30)}.`, `Compare it with the number shown on the page.`],
      affectedCount: uniq(hiddenStructured.flatMap((g) => g.facts.map((x) => x.page.url))).length,
    });
  }

  /* near-identical numbers (likely typo), unless the header/footer comparison already reported them */
  const pairs = nearDuplicates(facts).filter(([a, b]) => !(regionKeys.has(a.key) && regionKeys.has(b.key)));
  if (pairs.length) {
    const [a, b] = pairs[0]!;
    findings.push({
      ...common, fingerprintParts: ['consistency.phone', 'near_duplicate'], severity: 'medium',
      title: `Two phone numbers on your site differ by only one or two digits`,
      explanation: `${q(a.facts[0]!.display, 30)} (on ${listUrls(a.facts.map((f) => f.page.url), 2)}) and ${q(b.facts[0]!.display, 30)} (on ${listUrls(b.facts.map((f) => f.page.url), 2)}) are almost the same number and never appear together on one page. This often means one was mistyped.${pairs.length > 1 ? ` We found ${plural(pairs.length, 'such pair')} in total.` : ''} If they really are two different lines, you can ignore this; otherwise please check which is correct.`,
      recommendation: `Call both numbers or compare them with your phone contract, then correct the wrong one on every page where it appears. ${WHO.editor}.`,
      pageUrl: b.facts[0]!.page.url, viewport: 'both',
      evidence: pairs.slice(0, 3).map(([x, y]): Evidence => ({ kind: 'comparison', label: 'Phone numbers that differ by one or two digits', values: comparisonValues([x, y]) })),
      reproSteps: [`Open ${a.facts[0]!.page.url} and note the phone number ${clip(a.facts[0]!.display, 30)}.`, `Open ${b.facts[0]!.page.url} and note the phone number ${clip(b.facts[0]!.display, 30)}.`, 'Compare the digits.'],
      affectedCount: uniq(pairs.flatMap(([x, y]) => [...x.facts, ...y.facts].map((f) => f.page.url))).length,
    });
  }

  const details = { distinctVisibleNumbers: visibleKeys.size, structuredDataNumbers: uniq(structured.map((f) => f.key)).length, pagesWithNumbers: uniq(facts.map((f) => f.page.url)).length, conflicts: findings.length };
  let check: CheckResult;
  if (ctx.loaded.length === 0) check = mkCheck('consistency.phone', 'untested', 'No page loaded, so phone numbers could not be compared.');
  else if (findings.length) check = mkCheck('consistency.phone', 'suspected', `${plural(findings.length, 'phone number difference')} found between pages or between pages and structured data; we cannot know which value is correct.`, details);
  else if (facts.length === 0) check = mkCheck('consistency.phone', 'not_applicable', 'No phone number was found on the pages visited, so there was nothing to compare.', details);
  else check = mkCheck('consistency.phone', 'passed', `${plural(visibleKeys.size || uniq(facts.map((f) => f.key)).length, 'phone number')} found; where the same place on different pages shows a number, it is the same number.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ emails */

export function isPlaceholderEmail(email: string): boolean {
  const e = email.toLowerCase().trim();
  const [local = '', domain = ''] = e.split('@');
  return /^(?:[\w-]+\.)?example\.(?:com|org|net)$|^(?:your|my)?(?:domain|company|website|site|business)\.(?:com|org|net)$|^test\.(?:com|org|net)$|^email\.example$/.test(domain)
    || /^(?:test|your(?:name|email|\.?name)?|name|email|youremail|you|someone|user|john\.?doe|jane\.?doe)$/.test(local);
}

function gatherEmails(ctx: Ctx): Fact[] {
  const out: Fact[] = [];
  for (const p of ctx.loaded) {
    const seen = new Set<string>();
    for (const m of p.facts.emails) {
      const key = clean(m.normalized || m.raw).toLowerCase();
      if (!key.includes('@') || isPlaceholderEmail(key)) continue;
      out.push({ page: p, key, display: key, context: m.context, source: m.source, selector: m.selector, region: factRegion(p, m.selector) });
      seen.add(`${m.source}|${key}`);
    }
    for (const t of jsonLdValues(p.jsonLd, 'email')) {
      const key = t.replace(/^mailto:/i, '').trim().toLowerCase();
      if (!key.includes('@') || isPlaceholderEmail(key) || seen.has(`jsonld|${key}`)) continue;
      seen.add(`jsonld|${key}`);
      out.push({ page: p, key, display: key, context: 'email', source: 'jsonld', region: null });
    }
  }
  return out;
}

/** "Email", "E-mail:", "Mail", "Courriel"... directly in front of the address: the generic label, naming no department or branch. */
const GENERIC_EMAIL_LABEL = /(?:^|[\s(|•·,.;])(?:e-?mail|mail|courriel|e-?mailadres|adresse e-?mail)\s*:?\s*$/i;

/** Addresses that are shown right after a generic "Email" label, with the pages where they are. */
function genericallyLabelledEmails(ctx: Ctx, visible: Fact[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const p of ctx.loaded) {
    const text = clean(p.text).toLowerCase();
    for (const key of uniq(visible.filter((f) => f.page === p).map((f) => f.key))) {
      for (let i = text.indexOf(key); i >= 0; i = text.indexOf(key, i + 1)) {
        if (!GENERIC_EMAIL_LABEL.test(text.slice(Math.max(0, i - 24), i))) continue;
        const set = out.get(key) ?? new Set<string>(); set.add(p.url); out.set(key, set);
        break;
      }
    }
  }
  return out;
}
function emailLabelContext(ctx: Ctx, key: string, pageUrl: string): string {
  const p = ctx.loaded.find((x) => x.url === pageUrl);
  const text = clean(p?.text);
  const i = text.toLowerCase().indexOf(key);
  return i < 0 ? key : text.slice(Math.max(0, i - 60), i + key.length).trim();
}
function listPlacesByUrl(ctx: Ctx, urls: string[]): string {
  return listPlaces(urls.map((u) => ctx.loaded.find((x) => x.url === u)).filter((x): x is PageSnapshot => !!x));
}

function emailNear(a: string, b: string): boolean {
  const [la = '', da = ''] = a.split('@'); const [lb = '', db = ''] = b.split('@');
  if (la === lb && da !== db) { const d = levenshtein(da, db, 2); return d >= 1 && d <= 2; }
  if (da === db && la !== lb && Math.min(la.length, lb.length) >= 4) return levenshtein(la, lb, 1) === 1;
  return false;
}

function emailCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const facts = gatherEmails(ctx);
  const findings: FindingDraft[] = [];
  const visible = facts.filter((f) => !isStructured(f));
  const structured = facts.filter(isStructured);
  const visibleKeys = new Set(visible.map((f) => f.key));
  const common = {
    checkKey: 'consistency.email', category: 'consistency' as const, confidence: 'suspected' as const, difficulty: 'easy' as const,
    impact: 'Messages sent to an outdated or mistyped address may never reach you, and the customer may think you ignored them.',
  };

  /* mailto: link shows one address but sends to another */
  const mism: Array<{ page: PageSnapshot; shown: string; sends: string; selector: string }> = [];
  for (const p of ctx.loaded) {
    for (const l of p.links) {
      if (l.kind !== 'mailto') continue;
      const sends = clean(l.rawHref ?? l.href).replace(/^mailto:/i, '').split('?')[0]!.toLowerCase();
      const shown = (clean(l.text).match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] ?? '').toLowerCase();
      if (!shown || !sends.includes('@') || sends.split(/[,;]/).map((x) => x.trim()).includes(shown)) continue;
      mism.push({ page: p, shown, sends, selector: l.selector });
    }
  }
  if (mism.length) {
    const m = mism[0]!;
    const pages = uniq(mism.map((x) => x.page.url));
    findings.push({
      ...common, fingerprintParts: ['consistency.email', 'mailto_mismatch'], severity: 'high',
      title: `The email link shows ${q(m.shown, 40)} but sends to ${q(m.sends, 40)}`,
      explanation: `An email link displays one address while its link address contains a different one, on ${listUrls(pages)}. A visitor who clicks it writes to the address in the link, not the one they read. Please check which address is correct.`,
      recommendation: `Edit the link so the address shown and the address after "mailto:" are the same. ${WHO.editor}.`,
      pageUrl: m.page.url, viewport: 'both',
      evidence: [
        { kind: 'comparison', label: 'Email link: address shown vs address used', values: mism.slice(0, 5).flatMap((x) => [
          { value: x.shown, sourceUrl: x.page.url, context: 'Address shown in the link text' },
          { value: x.sends, sourceUrl: x.page.url, context: 'Address in the link (where the message goes)' },
        ]) },
        { kind: 'element', selector: m.selector, pageUrl: m.page.url, note: `Link text: ${clip(m.shown, 60)}; link address: mailto:${clip(m.sends, 60)}` },
      ],
      reproSteps: [`Open ${m.page.url}.`, `Click the email address ${q(m.shown, 40)}.`, `Your email program opens a message to ${q(m.sends, 40)} instead.`],
      affectedCount: pages.length,
    });
  }

  const regionKeys = new Set<string>();
  for (const c of regionConflicts(facts)) {
    const pages = uniq(c.groups.flatMap((g) => g.facts.map((f) => f.page.url)));
    c.groups.forEach((g) => regionKeys.add(g.key));
    findings.push({
      ...common, fingerprintParts: ['consistency.email', c.kind], severity: 'medium',
      title: `Your ${c.region} shows a different email address on some pages`,
      explanation: `We found ${plural(c.groups.length, 'different email address', 'different email addresses')} ${c.note}: ${c.groups.map((g) => `${q(g.key, 40)} on ${plural(uniq(g.facts.map((f) => f.page.url)).length, 'page')}`).join(', ')}. The same part of the page normally shows the same address everywhere, so one may be out of date. Please check which is correct.`,
      recommendation: `Use the current address in the ${c.region} of every page and make sure the other mailbox still forwards to you. ${WHO.editor}.`,
      pageUrl: c.groups[c.groups.length - 1]!.facts[0]!.page.url, viewport: 'both',
      evidence: [{ kind: 'comparison', label: `Email address in the ${c.region}`, values: comparisonValues(c.groups) }],
      reproSteps: [...c.groups.slice(0, 3).map((g) => `Open ${g.facts[0]!.page.url} and look at the email address in the ${c.region}: ${clip(g.key, 40)}.`), 'Compare the addresses.'],
      affectedCount: pages.length,
    });
  }

  const hidden = groupByKey(structured.filter((f) => !visibleKeys.has(f.key)));
  if (hidden.length && visible.length) {
    const vis = groupByKey(visible).slice(0, 3);
    const f = hidden[0]!.facts[0]!;
    const near = hidden.some((h) => vis.some((v) => emailNear(h.key, v.key)));
    findings.push({
      ...common, fingerprintParts: ['consistency.email', 'structured_data'], severity: 'medium',
      title: 'Search engines are given an email address that your pages do not show',
      explanation: `Your structured data (hidden information read by search engines) lists ${q(f.key, 40)}, but the pages we visited show ${vis.map((g) => q(g.key, 40)).join(', ')} instead.${near ? ' The addresses are nearly identical, which often means a typo.' : ''} Please check which address is correct.`,
      recommendation: `Update the email address in your structured data (often in an SEO plugin or the theme's business settings). ${WHO.developer} if you cannot find the setting.`,
      pageUrl: f.page.url, viewport: 'both',
      evidence: [{ kind: 'comparison', label: 'Email address: structured data vs visible text', values: comparisonValues([...hidden, ...vis]) }],
      reproSteps: [`Open https://search.google.com/test/rich-results and enter ${f.page.url}.`, `Look for the email value: ${clip(f.key, 40)}.`, 'Compare it with the address shown on the page.'],
      affectedCount: uniq(hidden.flatMap((g) => g.facts.map((x) => x.page.url))).length,
    });
  }

  const groups = groupByKey(visible);
  const pairs: Array<[typeof groups[number], typeof groups[number]]> = [];
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    const a = groups[i]!, b = groups[j]!;
    if (!emailNear(a.key, b.key) || (regionKeys.has(a.key) && regionKeys.has(b.key))) continue;
    const pagesA = new Set(a.facts.map((f) => f.page.url));
    if (b.facts.some((f) => pagesA.has(f.page.url))) continue;
    pairs.push([a, b]);
  }
  if (pairs.length) {
    const [a, b] = pairs[0]!;
    findings.push({
      ...common, fingerprintParts: ['consistency.email', 'near_duplicate'], severity: 'medium',
      title: `Two email addresses on your site are spelled almost the same`,
      explanation: `${q(a.key, 40)} (on ${listUrls(a.facts.map((f) => f.page.url), 2)}) and ${q(b.key, 40)} (on ${listUrls(b.facts.map((f) => f.page.url), 2)}) differ by only one or two characters. This often means one was mistyped, and mail to a mistyped address is lost. Please check which is correct.`,
      recommendation: `Send a test message to both addresses, then correct the wrong one everywhere it appears. ${WHO.editor}.`,
      pageUrl: b.facts[0]!.page.url, viewport: 'both',
      evidence: pairs.slice(0, 3).map(([x, y]): Evidence => ({ kind: 'comparison', label: 'Email addresses that differ by one or two characters', values: comparisonValues([x, y]) })),
      reproSteps: [`Open ${a.facts[0]!.page.url} and note the address ${a.key}.`, `Open ${b.facts[0]!.page.url} and note the address ${b.key}.`, 'Compare the spelling.'],
      affectedCount: uniq([...a.facts, ...b.facts].map((f) => f.page.url)).length,
    });
  }

  /* two different addresses, each presented simply as "Email", on different pages and never together */
  const labelled = genericallyLabelledEmails(ctx, visible);
  const shownOn = new Map<string, Set<string>>();
  for (const f of visible) { const set = shownOn.get(f.key) ?? new Set<string>(); set.add(f.page.url); shownOn.set(f.key, set); }
  const nearKeys = new Set(pairs.flatMap(([a, b]) => [a.key, b.key]));
  const generic: Array<[string, string]> = [];
  const addrs = Array.from(labelled.keys()).sort();
  for (let i = 0; i < addrs.length; i++) for (let j = i + 1; j < addrs.length; j++) {
    const a = addrs[i]!, b = addrs[j]!;
    if (a.split('@')[1] !== b.split('@')[1] || (regionKeys.has(a) && regionKeys.has(b)) || (nearKeys.has(a) && nearKeys.has(b))) continue;
    const pa = shownOn.get(a) ?? new Set<string>(), pb = shownOn.get(b) ?? new Set<string>();
    if ([...pa].some((u) => pb.has(u))) continue; // listed side by side: deliberately different mailboxes
    generic.push([a, b]);
  }
  if (generic.length) {
    // The address on the contact page is the reference; the finding points at the page with the other one.
    const onContact = (k: string) => Array.from(shownOn.get(k) ?? []).some((u) => ctx.pageType(u) === 'contact');
    const [a, b] = onContact(generic[0]![1]) && !onContact(generic[0]![0]) ? [generic[0]![1], generic[0]![0]] : generic[0]!;
    const where = (k: string) => listPlacesByUrl(ctx, Array.from(labelled.get(k) ?? []));
    const firstPage = (k: string) => Array.from(labelled.get(k) ?? [])[0]!;
    findings.push({
      ...common, fingerprintParts: ['consistency.email', 'generic_label'], severity: 'low',
      impact: 'If one of the mailboxes is no longer read, customers who use it may wait for an answer that never comes.',
      title: 'Your site gives two different email addresses, each simply labelled "Email"',
      explanation: `${q(a, 40)} (on ${where(a)}) and ${q(b, 40)} (on ${where(b)}) are both presented simply as "Email", and never appear together on one page. A visitor cannot tell whether they are two mailboxes or one old address. If both are read, there is nothing to fix; if one is old or unmonitored, messages sent to it may be missed. Please check.`,
      recommendation: `If both addresses are in use, label them (for example "Reservations" and "General questions"); if one is old, replace it everywhere with the current one. ${WHO.editor}.`,
      pageUrl: firstPage(b), viewport: 'both',
      evidence: [{ kind: 'comparison', label: 'Email address given as "Email"', values: [a, b].map((k) => ({ value: k, sourceUrl: firstPage(k), context: clip(emailLabelContext(ctx, k, firstPage(k)), 200) })) }],
      reproSteps: [`Open ${firstPage(a)} and note the email address: ${a}.`, `Open ${firstPage(b)} and note the email address: ${b}.`, 'Check that both mailboxes are read.'],
      affectedCount: uniq([...(shownOn.get(a) ?? []), ...(shownOn.get(b) ?? [])]).length,
    });
  }

  const details = { distinctVisibleAddresses: visibleKeys.size, structuredDataAddresses: uniq(structured.map((f) => f.key)).length, conflicts: findings.length };
  let check: CheckResult;
  if (ctx.loaded.length === 0) check = mkCheck('consistency.email', 'untested', 'No page loaded, so email addresses could not be compared.');
  else if (findings.length) check = mkCheck('consistency.email', 'suspected', `${plural(findings.length, 'email address difference')} found; we cannot know which address is correct.`, details);
  else if (facts.length === 0) check = mkCheck('consistency.email', 'not_applicable', 'No email address was found on the pages visited, so there was nothing to compare.', details);
  else check = mkCheck('consistency.email', 'passed', `${plural(uniq(facts.map((f) => f.key)).length, 'email address', 'email addresses')} found, with no conflicting or near-identical spellings.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ addresses */

const ADDRESS_NOISE = new Set(['be', 'belgium', 'belgie', 'belgique', 'belgien', 'nl', 'nederland', 'netherlands', 'the', 'fr', 'france', 'de', 'deutschland', 'germany', 'uk', 'gb', 'united', 'kingdom', 'us', 'usa', 'lu', 'luxembourg', 'bus', 'box', 'bte', 'suite', 'ste', 'unit', 'apt']);
export function addressParts(normalized: string): { alpha: Set<string>; nums: Set<string> } {
  const tokens = fold(normalized).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
  const alpha = new Set(tokens.filter((t) => !/\d/.test(t) && t.length >= 2 && !ADDRESS_NOISE.has(t)));
  const nums = new Set(tokens.filter((t) => /\d/.test(t)));
  return { alpha, nums };
}
const subset = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));
/** Same street and place, different house number or postcode. */
export function addressesConflict(a: string, b: string): boolean {
  const A = addressParts(a), B = addressParts(b);
  const shared = [...A.alpha].filter((x) => B.alpha.has(x));
  if (shared.length < 2 || !shared.some((x) => x.length >= 4)) return false;
  if (!subset(A.alpha, B.alpha) && !subset(B.alpha, A.alpha)) return false;
  if (A.nums.size === 0 || B.nums.size === 0) return false;
  return !subset(A.nums, B.nums) && !subset(B.nums, A.nums);
}

function addressCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const facts: Fact[] = [];
  for (const p of ctx.loaded) for (const m of p.facts.addresses) {
    const key = clean(m.normalized || m.raw).toLowerCase();
    if (key.length >= 8) facts.push({ page: p, key, display: clean(m.raw), context: m.context, source: m.source, selector: m.selector, region: regionOf(m.selector) });
  }
  const groups = groupByKey(facts);
  const pairs: Array<[typeof groups[number], typeof groups[number]]> = [];
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
    const a = groups[i]!, b = groups[j]!;
    if (!addressesConflict(a.key, b.key)) continue;
    // Both versions inside the visible text of one page is usually two locations listed side by side.
    const textPagesA = new Set(a.facts.filter((f) => !isStructured(f)).map((f) => f.page.url));
    const allSamePage = b.facts.filter((f) => !isStructured(f)).every((f) => textPagesA.has(f.page.url)) && b.facts.some((f) => !isStructured(f));
    if (allSamePage && a.facts.every((f) => !isStructured(f))) continue;
    pairs.push([a, b]);
  }
  const findings: FindingDraft[] = [];
  if (pairs.length) {
    const [a, b] = pairs[0]!;
    const pages = uniq(pairs.flatMap(([x, y]) => [...x.facts, ...y.facts].map((f) => f.page.url)));
    findings.push({
      checkKey: 'consistency.address', category: 'consistency', fingerprintParts: ['consistency.address', 'differs'],
      severity: 'medium', confidence: 'suspected',
      title: 'Your address is written differently on different pages',
      explanation: `${q(a.facts[0]!.display, 60)} (${isStructured(a.facts[0]!) ? 'structured data for search engines' : `on ${listUrls(a.facts.map((f) => f.page.url), 2)}`}) and ${q(b.facts[0]!.display, 60)} (${isStructured(b.facts[0]!) ? 'structured data for search engines' : `on ${listUrls(b.facts.map((f) => f.page.url), 2)}`}) look like the same street with a different house number or postcode. Address detection is approximate and businesses with several locations are common, so please check whether one of them is out of date.`,
      impact: 'Visitors who use the wrong address may go to the wrong place, and maps and search engines may show conflicting locations.',
      recommendation: `Decide which address is current and use it everywhere, including your structured data and your map listing. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: b.facts[0]!.page.url, viewport: 'both',
      evidence: pairs.slice(0, 3).map(([x, y]): Evidence => ({ kind: 'comparison', label: 'Address as written on different pages', values: comparisonValues([x, y]) })),
      reproSteps: [`Open ${a.facts[0]!.page.url} and note the address.`, `Open ${b.facts[0]!.page.url} and note the address.`, 'Compare the house number and postcode.'],
      affectedCount: pages.length,
    });
  }
  const details = { distinctAddresses: groups.length, conflicts: pairs.length };
  let check: CheckResult;
  if (ctx.loaded.length === 0) check = mkCheck('consistency.address', 'untested', 'No page loaded, so addresses could not be compared.');
  else if (findings.length) check = mkCheck('consistency.address', 'suspected', `${plural(pairs.length, 'pair')} of near-identical addresses with a different number or postcode found.`, details);
  else if (facts.length === 0) check = mkCheck('consistency.address', 'not_applicable', 'No street address was recognised on the pages visited, so there was nothing to compare.', details);
  else check = mkCheck('consistency.address', 'passed', `${plural(groups.length, 'address', 'addresses')} recognised, with no near-identical versions that differ in number or postcode.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ opening hours */

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const DAY_NAME: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
/** Hours that legitimately differ from the regular ones (seasons, departments, delivery...). */
const SPECIAL_HOURS = /\b(summer|winter|season|seasonal|holiday|holidays|christmas|xmas|easter|kitchen|keuken|zomer|vakantie|feestdag|kerst|ete|hiver|vacances|sommer|ferien|feiertag|terrace|terras|delivery|levering|pickup|pick-up|afhaal|takeaway|take-away|brunch|lunch|dinner|diner|ontbijt|breakfast|phone|telefoon|telephone|office|kantoor|bureau|support|helpdesk|warehouse|magazijn|showroom|pharmacy|apotheek)\b/;

export function normHours(v: string): string {
  return v.toLowerCase().split(',').map((x) => x.replace(/\s+/g, '').replace(/^24:00$/, '00:00')).filter(Boolean).sort().join(', ');
}

/**
 * Two statements of one day's hours that do not contradict each other: the same, or a summary and its detail with a
 * break ("09:00-17:00" in the footer, "09:00-12:00, 13:00-17:00" in the contact table): same opening, same closing.
 */
export function compatibleHours(a: string | undefined, b: string | undefined): boolean {
  if (a === undefined || b === undefined || a === b) return true;
  const parse = (v: string) => v.split(', ').map((x) => /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(x)).map((m) => m ? [Number(m[1]) * 60 + Number(m[2]), Number(m[3]) * 60 + Number(m[4])] as const : null);
  const A = parse(a), B = parse(b);
  if (A.some((x) => !x) || B.some((x) => !x)) return false;
  const span = (l: typeof A) => [Math.min(...l.map((x) => x![0])), Math.max(...l.map((x) => x![1]))].join('-');
  return (A.length === 1 || B.length === 1) && span(A) === span(B);
}

interface HoursSet { page: PageSnapshot; mention: OpeningHoursMention; days: Record<string, string> }
interface Schedule { sets: HoursSet[]; days: Record<string, string> }

/** Words that say "these are opening hours" without saying whose. */
const HOURS_WORDS = /^(opening|openings?uren|openingstijden|uren|hours?|times?|open|we|are|our|onze|ons|nos|notre|unsere|unser|heures?|horaires?|d|ouverture|offnungszeiten|zeiten|geoffnet|structured|data|the|de|het|la|le|les|der|die|das|of|van|du|des|and|en|et|und)$/;
/**
 * Name tokens a schedule is labelled with: the heading of a visible block when that heading is an "opening
 * hours" heading ("Opening hours Gent" -> gent), or the business name of a structured-data block.
 */
function scheduleLabel(sc: Schedule): Set<string> {
  const out = new Set<string>();
  for (const x of sc.sets) {
    const ctxText = fold(clean(x.mention.context));
    if (x.mention.source !== 'jsonld' && !/opening|openingsuren|openingstijden|hours|heures|horaires|offnungszeiten/.test(ctxText)) continue;
    for (const t of ctxText.replace(/[^a-z0-9]+/g, ' ').split(' ')) if (t.length >= 2 && !/^\d+$/.test(t) && !HOURS_WORDS.test(t)) out.add(t);
  }
  return out;
}

function hoursCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const sets: HoursSet[] = [];
  let unparsed = 0, special = 0;
  for (const p of ctx.loaded) {
    const seen = new Set<string>();
    for (const m of p.facts.openingHours) {
      if (!m.normalized || Object.keys(m.normalized).length === 0) { unparsed++; continue; }
      // Visible blocks: the heading line before the block says what the hours are for ("Kitchen", "Summer").
      // Structured data carries the business name in its context instead (a "Lunch Bar" is not lunch hours),
      // and its seasonal overrides (validFrom/validThrough) are dropped by the collector.
      if (m.source !== 'jsonld' && SPECIAL_HOURS.test(fold(`${m.context} ${m.raw.slice(0, 80)}`))) { special++; continue; }
      const days: Record<string, string> = {};
      for (const [d, v] of Object.entries(m.normalized)) if (DAY_ORDER.includes(d as typeof DAY_ORDER[number]) && clean(v)) days[d] = normHours(v);
      if (Object.keys(days).length === 0) { unparsed++; continue; }
      const sig = `${m.source}|${JSON.stringify(days)}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      sets.push({ page: p, mention: m, days });
    }
  }
  // Blocks that agree on every weekday they share describe one schedule (a footer that leaves out Sunday and a
  // contact table that lists it are the same schedule).
  const schedules: Schedule[] = [];
  for (const x of sets) {
    const into = schedules.find((sc) => Object.entries(x.days).every(([d, v]) => compatibleHours(sc.days[d], v)));
    if (into) { into.sets.push(x); for (const [d, v] of Object.entries(x.days)) into.days[d] ??= v; }
    else schedules.push({ sets: [x], days: { ...x.days } });
  }
  // Two different schedules only contradict each other when they are alternatives for the same thing. They are
  // parallel schedules (two branches, two departments) when they are always shown together, or when each is
  // labelled with its own name ("Opening hours Gent" / "Opening hours Brugge", or two named businesses in
  // structured data).
  const parallel = (a: Schedule, b: Schedule) => {
    const pa = new Set(a.sets.map((x) => x.page.url)), pb = new Set(b.sets.map((x) => x.page.url));
    if (pa.size === pb.size && [...pa].every((u) => pb.has(u))) return true;
    const la = scheduleLabel(a), lb = scheduleLabel(b);
    return la.size > 0 && lb.size > 0 && [...la].some((t) => !lb.has(t)) && [...lb].some((t) => !la.has(t));
  };
  const involved = new Map<string, Set<Schedule>>();
  for (let i = 0; i < schedules.length; i++) for (let j = i + 1; j < schedules.length; j++) {
    const a = schedules[i]!, b = schedules[j]!;
    if (parallel(a, b)) continue;
    for (const day of DAY_ORDER) {
      if (compatibleHours(a.days[day], b.days[day])) continue;
      const set = involved.get(day) ?? new Set<Schedule>(); set.add(a); set.add(b); involved.set(day, set);
    }
  }
  const conflicts: Array<{ day: string; values: Array<{ value: string; sets: HoursSet[] }> }> = [];
  for (const day of DAY_ORDER) {
    const scs = involved.get(day);
    if (!scs) continue;
    const byValue = new Map<string, HoursSet[]>();
    for (const sc of scs) for (const x of sc.sets) if (x.days[day] !== undefined) byValue.set(x.days[day]!, [...(byValue.get(x.days[day]!) ?? []), x]);
    if (byValue.size < 2) continue;
    conflicts.push({ day, values: Array.from(byValue.entries()).map(([value, ss]) => ({ value, sets: ss })).sort((a, b) => b.sets.length - a.sets.length || cmpStr(a.value, b.value)) });
  }
  const findings: FindingDraft[] = [];
  if (conflicts.length) {
    const first = conflicts[0]!;
    const describe = (s: HoursSet) => s.mention.source === 'jsonld' ? 'the structured data for search engines' : placeOf(s.page);
    /** The block shown for a value: visible text before structured data, so the evidence points at a page people see. */
    const rep = (v: { sets: HoursSet[] }) => v.sets.find((x) => x.mention.source !== 'jsonld') ?? v.sets[0]!;
    const pages = uniq(conflicts.flatMap((c) => c.values.flatMap((v) => v.sets.map((s) => s.page.url))));
    const dayList = conflicts.map((c) => DAY_NAME[c.day]!);
    const pretty = (v: string) => v === 'closed' ? 'closed' : v;
    findings.push({
      checkKey: 'consistency.opening_hours', category: 'consistency', fingerprintParts: ['consistency.opening_hours', 'differs'],
      severity: 'medium', confidence: 'suspected',
      title: `Your opening hours for ${dayList.length > 2 ? `${dayList.length} days` : dayList.join(' and ')} differ between pages`,
      explanation: `We found different ${DAY_NAME[first.day]} opening hours: ${first.values.slice(0, 3).map((v) => `${describe(rep(v))} says ${pretty(v.value)}`).join(', while ')}.${conflicts.length > 1 ? ` ${conflicts.length - 1 === 1 ? 'One more day differs' : `${conflicts.length - 1} more days differ`} too (${dayList.slice(1).join(', ')}).` : ''} We cannot tell which is correct, so please check.`,
      impact: 'Customers may arrive when you are closed or not call when you are open. Search engines and maps may also show the wrong hours.',
      recommendation: `Decide which hours are current and update every page that lists them${sets.some((s) => s.mention.source === 'jsonld') ? ', including the structured data read by search engines (often in an SEO plugin or the theme settings)' : ''}. Keep the hours in one place (for example the footer) where possible. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: rep(first.values[first.values.length - 1]!).page.url, viewport: 'both',
      evidence: compact<Evidence>([
        ...conflicts.slice(0, 4).map((c): Evidence => ({
          kind: 'comparison', label: `${DAY_NAME[c.day]} opening hours`,
          values: c.values.slice(0, 4).map((v) => {
            const s = rep(v);
            const also = uniq(v.sets.slice(1).map((x) => x.page.url)).filter((u) => u !== s.page.url);
            return { value: pretty(v.value), sourceUrl: s.page.url, context: clip(`${s.mention.source === 'jsonld' ? 'Structured data: ' : ''}${clean(s.mention.raw)}${also.length ? ` (also on ${listUrls(also, 2)})` : ''}`, 240) };
          }),
        })),
        ...uniq(first.values.map((v) => rep(v).page)).slice(0, 2).map((p) => pageShot(p, undefined, 'Page that lists opening hours')),
      ]),
      reproSteps: [...first.values.slice(0, 3).map((v) => rep(v).mention.source === 'jsonld'
        ? `Open https://search.google.com/test/rich-results with ${rep(v).page.url} and look at openingHours: ${DAY_NAME[first.day]} ${pretty(v.value)}.`
        : `Open ${rep(v).page.url} and read the ${DAY_NAME[first.day]} hours: ${pretty(v.value)}.`), 'Compare the hours.'],
      affectedCount: pages.length,
    });
  }
  const details = { hourBlocksCompared: sets.length, unreadableBlocks: unparsed, specialHoursIgnored: special, daysInConflict: conflicts.map((c) => c.day) };
  let check: CheckResult;
  if (ctx.loaded.length === 0) check = mkCheck('consistency.opening_hours', 'untested', 'No page loaded, so opening hours could not be compared.');
  else if (findings.length) check = mkCheck('consistency.opening_hours', 'suspected', `Opening hours differ for ${plural(conflicts.length, 'weekday')} between pages or structured data.`, details);
  else if (sets.length === 0) check = mkCheck('consistency.opening_hours', unparsed > 0 ? 'untested' : 'not_applicable', unparsed > 0 ? 'Opening hours were found but not in a format we could read.' : 'No opening hours were found on the pages visited.', details);
  else if (sets.length === 1) check = mkCheck('consistency.opening_hours', 'passed', 'Opening hours are stated in one place only, so they cannot contradict each other.', details);
  else {
    const pagesWithHours = uniq(sets.filter((x) => x.mention.source !== 'jsonld').map((x) => x.page.url)).length;
    const structured = sets.some((x) => x.mention.source === 'jsonld');
    check = mkCheck('consistency.opening_hours', 'passed', `Opening hours stated on ${plural(pagesWithHours, 'page')}${structured ? ' and in structured data' : ''} agree for every weekday they share.`, details);
  }
  return { check, findings };
}

/* ------------------------------------------------------------------ prices */

const FROM_WORDS = /(?:^|[^\p{L}])(from|starting at|starts at|vanaf|v\.a\.|à partir de|a partir de|dès|ab|up to|tot|jusqu'à|bis zu|min\.|max\.)(?=$|[^\p{L}])/iu;
const RANGE = /\d\s*(?:-|–|—|to|tot|à|bis)\s*(?:€|\$|£|eur|usd|gbp)?\s*\d/i;
const DISCOUNT = /(?:^|[^\p{L}])(was|now|nu|sale|korting|discount|promo|actie|solde|soldes|reduced|instead of|i\.p\.v\.|au lieu de|statt|offer|aanbieding)(?=$|[^\p{L}])|-\s?\d{1,2}\s?%|%\s?off/iu;
const UNIT = /(?:\/|\bper\b|\bp\.|\bpro\b|\bpar\b)\s?(hour|hr|h|uur|heure|stunde|day|dag|jour|tag|night|nacht|nuit|week|month|mo|maand|mois|monat|year|yr|jaar|an|jahr|person|persoon|pers|pp|kg|g|100 ?g|l|m2|m²|m|km|session|sessie|séance|class|les|lesson|item|stuk|piece|pièce|unit)\b|\bp\.p\./i;
const GENERIC_LABEL = /^(price|prices|prijs|prijzen|prix|preis|preise|total|totaal|subtotal|subtotaal|amount|bedrag|montant|betrag|only|now|nu|was|from|vanaf|cost|costs|kosten|fee|tarif|tarief|tarifs|shipping|verzending|delivery|levering|livraison|versand|vat|btw|tva|tax|deposit|borg|small|medium|large|regular|standard|basic|premium|pro|plus|monthly|yearly|annual|per month|per year|each|starting at)$/;

export function priceLabelKey(label: string): string | null {
  const l = fold(label).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (l.length < 3 || !/[a-z]/.test(l) || GENERIC_LABEL.test(l)) return null;
  return l;
}

/** Window of the context around the price itself, where qualifiers such as "from" or "per hour" live. */
function priceWindow(m: PriceMention): string {
  const ctx = clean(m.context);
  const i = ctx.indexOf(clean(m.raw));
  return i < 0 ? ctx : ctx.slice(Math.max(0, i - 30), i + clean(m.raw).length + 30);
}

export function comparablePrice(m: PriceMention): { key: string; unit: string } | null {
  if (!Number.isFinite(m.amount) || m.amount <= 0) return null;
  const label = priceLabelKey(m.label);
  if (!label) return null;
  const w = priceWindow(m);
  if (FROM_WORDS.test(w) || RANGE.test(w) || DISCOUNT.test(clean(m.context))) return null;
  const unit = (UNIT.exec(w)?.[1] ?? (/\bp\.p\./i.test(w) ? 'person' : '')).toLowerCase();
  return { key: `${label}|${m.currency.toUpperCase()}|${unit}`, unit };
}

const VAT_RATES = [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.12, 0.13, 0.14, 0.15, 0.16, 0.17, 0.18, 0.19, 0.2, 0.21, 0.22, 0.23, 0.24, 0.25, 0.27];
const TAX_WORDS = /\b(?:vat|btw|tva|mwst|ust|iva|tax|taxes|excl|incl|ex\.|inc\.|ht|ttc|netto|brutto|net|gross)\b/i;
/**
 * The same price without and with VAT ("EUR 45 excl. VAT" on one page, "EUR 54.45" on another): the higher amount is
 * the lower one plus a common VAT rate, to the cent, or within rounding when either side mentions tax.
 */
export function netAndGross(amounts: number[], contexts: string[]): boolean {
  const [lo, hi] = [...amounts].sort((a, b) => a - b) as [number, number];
  const taxMentioned = contexts.some((c) => TAX_WORDS.test(c));
  return VAT_RATES.some((r) => {
    const gross = Math.round(lo * (1 + r) * 100) / 100;
    return Math.abs(gross - hi) < 0.005 || (taxMentioned && Math.abs(gross - hi) / hi <= 0.01);
  });
}

function priceCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const byKey = new Map<string, Array<{ page: PageSnapshot; m: PriceMention }>>();
  let total = 0, ignored = 0;
  for (const p of ctx.loaded) for (const m of p.facts.prices) {
    total++;
    const c = comparablePrice(m);
    if (!c) { ignored++; continue; }
    byKey.set(c.key, [...(byKey.get(c.key) ?? []), { page: p, m }]);
  }
  const conflicts: Array<{ key: string; label: string; perPage: Map<string, { page: PageSnapshot; amounts: Set<number>; m: PriceMention }> }> = [];
  for (const [key, hits] of Array.from(byKey.entries()).sort((a, b) => cmpStr(a[0], b[0]))) {
    const perPage = new Map<string, { page: PageSnapshot; amounts: Set<number>; m: PriceMention }>();
    for (const h of hits) {
      const e = perPage.get(h.page.url) ?? { page: h.page, amounts: new Set<number>(), m: h.m };
      e.amounts.add(Math.round(h.m.amount * 100) / 100);
      perPage.set(h.page.url, e);
    }
    if (perPage.size < 2) continue;
    const distinct = new Set(hits.map((h) => Math.round(h.m.amount * 100) / 100));
    if (distinct.size < 2 || distinct.size > 4) continue; // many amounts under one label is a generic label, not a conflict
    if (distinct.size === 2 && netAndGross([...distinct], hits.map((h) => clean(h.m.context)))) continue;
    const asStrings = Array.from(perPage.values()).map((e) => new Set([...e.amounts].map(String)));
    if (!hasDisjointPair(asStrings)) continue;
    conflicts.push({ key, label: clean(hits[0]!.m.label), perPage });
  }
  const findings: FindingDraft[] = [];
  if (conflicts.length) {
    const c = conflicts[0]!;
    const fmt = (m: PriceMention, amount: number) => `${m.currency.toUpperCase()} ${amount.toFixed(Number.isInteger(amount) ? 0 : 2)}`;
    const entries = (x: typeof c) => Array.from(x.perPage.values()).sort((a, b) => cmpStr(a.page.url, b.page.url));
    const pages = uniq(conflicts.flatMap((x) => Array.from(x.perPage.keys())));
    findings.push({
      checkKey: 'consistency.prices', category: 'consistency', fingerprintParts: ['consistency.prices', 'differs'],
      severity: 'medium', confidence: 'suspected',
      title: conflicts.length === 1 ? `The price of ${q(c.label, 40)} differs between pages` : `${plural(conflicts.length, 'item')} show different prices on different pages`,
      explanation: `${q(c.label, 40)} is listed at ${entries(c).slice(0, 3).map((e) => `${[...e.amounts].sort((a, b) => a - b).map((a) => fmt(e.m, a)).join(' / ')} on ${placeOf(e.page)}`).join(' and ')}.${conflicts.length > 1 ? ` We found ${conflicts.length - 1} more item${conflicts.length - 1 === 1 ? '' : 's'} like this (${conflicts.slice(1, 4).map((x) => q(x.label, 30)).join(', ')}).` : ''} We matched items by their wording and ignored "from" prices, ranges, discounts and different units; we cannot tell which price is current, so please check.`,
      impact: 'A customer who sees two prices may not trust either, or may expect the lower one when paying, which can lead to awkward conversations or complaints.',
      recommendation: `Check which price is current and update the other page. If prices are typed in several places, consider keeping them on one page and linking to it. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: entries(c)[1]!.page.url, viewport: 'both',
      evidence: conflicts.slice(0, 5).map((x): Evidence => ({
        kind: 'comparison', label: `Price of ${clip(x.label, 60)}`,
        values: entries(x).slice(0, 5).map((e) => ({ value: [...e.amounts].sort((a, b) => a - b).map((a) => fmt(e.m, a)).join(' / '), sourceUrl: e.page.url, context: clip(e.m.context, 200) })),
      })),
      reproSteps: [...entries(c).slice(0, 3).map((e) => `Open ${e.page.url} and find ${q(c.label, 40)}: ${clip(e.m.raw, 20)}.`), 'Compare the prices.'],
      affectedCount: pages.length,
    });
  }
  const details = { pricesFound: total, ignoredFromRangesDiscountsOrGenericLabels: ignored, labelsCompared: byKey.size, labelsInConflict: conflicts.map((c) => c.label).slice(0, 10) };
  let check: CheckResult;
  if (ctx.loaded.length === 0) check = mkCheck('consistency.prices', 'untested', 'No page loaded, so prices could not be compared.');
  else if (findings.length) check = mkCheck('consistency.prices', 'suspected', `${plural(conflicts.length, 'item')} carry different prices on different pages; we cannot tell which is current.`, details);
  else if (total === 0) check = mkCheck('consistency.prices', 'not_applicable', 'No prices were found on the pages visited.', details);
  else check = mkCheck('consistency.prices', 'passed', `${plural(total, 'price')} found; no item shows different prices on different pages.`, details);
  return { check, findings };
}

/* ------------------------------------------------------------------ copyright year */

function copyrightCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  const rows = ctx.loaded.filter((p) => p.facts.copyrightYears.length > 0).map((p) => ({ p, year: Math.max(...p.facts.copyrightYears) }));
  if (ctx.loaded.length === 0) return { check: mkCheck('consistency.copyright_year', 'untested', 'No page loaded, so the copyright year could not be read.'), findings: [] };
  if (rows.length === 0) return { check: mkCheck('consistency.copyright_year', 'not_applicable', 'No copyright year was found on the pages visited.'), findings: [] };
  if (ctx.scanYear === null) return { check: mkCheck('consistency.copyright_year', 'untested', 'The scan date was not recorded, so the copyright year could not be judged.'), findings: [] };
  const limit = ctx.scanYear - 1;
  const stale = rows.filter((r) => r.year < limit).sort((a, b) => a.year - b.year || cmpStr(a.p.url, b.p.url));
  const details = { pagesWithYear: rows.length, latestYear: Math.max(...rows.map((r) => r.year)), stalePages: stale.length, scanYear: ctx.scanYear };
  if (stale.length === 0) return { check: mkCheck('consistency.copyright_year', 'passed', `The copyright year (${details.latestYear}) is current.`, details), findings: [] };
  const years = uniq(stale.map((r) => r.year)).sort((a, b) => b - a);
  const top = stale.find((r) => r.p === ctx.home) ?? stale[0]!;
  const finding: FindingDraft = {
    checkKey: 'consistency.copyright_year', category: 'consistency', fingerprintParts: ['consistency.copyright_year'],
    severity: 'low', confidence: 'suspected',
    title: `The copyright notice still says ${years[0]}`,
    explanation: `The copyright line at the bottom of ${stale.length === rows.length ? (rows.length === 1 ? 'the page' : `all ${rows.length} pages`) : `${plural(stale.length, 'page')} (${listUrls(stale.map((r) => r.p.url))})`} shows ${years.join(', ')}, while this scan ran in ${ctx.scanYear}. It is not an error in itself, but visitors can read an old year as a sign that the site, and possibly the business, is no longer looked after.`,
    impact: 'Some visitors may wonder whether the information on the site, such as prices or opening hours, is still up to date.',
    recommendation: `Update the year in the footer, or set it to update automatically (most website builders and themes have this option). ${WHO.editor}.`,
    difficulty: 'easy', pageUrl: top.p.url, viewport: 'both',
    evidence: compact<Evidence>([
      ...stale.slice(0, 5).map((r): Evidence => ({ kind: 'text', label: 'Latest copyright year shown', value: String(r.year), sourceUrl: r.p.url })),
      pageShot(top.p, undefined, 'Page with the copyright notice (bottom of the page)'),
    ]),
    reproSteps: [`Open ${top.p.url}.`, 'Scroll to the bottom of the page.', `Read the copyright line: it shows ${top.year}.`],
    affectedCount: stale.length,
  };
  return { check: mkCheck('consistency.copyright_year', 'suspected', `${plural(stale.length, 'page')} show a copyright year older than ${limit}.`, details), findings: [finding] };
}

/* ------------------------------------------------------------------ placeholder content */

interface PlaceholderRule { id: string; re: RegExp; label: string; keyPagesOnly?: boolean }

/** Words of the classic "Lorem ipsum" filler text. */
const LOREM_WORDS = new Set(('lorem ipsum dolor sit amet consectetur consectetuer adipiscing adipisicing elit sed do eiusmod tempor incididunt ut labore et '
  + 'dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in '
  + 'reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia '
  + 'deserunt mollit anim id est laborum vestibulum ante primis faucibus orci luctus ultrices posuere cubilia curae donec pellentesque habitant '
  + 'morbi tristique senectus netus malesuada fames ac turpis egestas integer nec odio praesent libero sagittis mauris massa vitae nunc '
  + 'mattis nibh at lectus tincidunt vel aliquam erat volutpat maecenas quam etiam suscipit vivamus elementum semper nisl lacinia sem').split(' '));
/** Text that talks ABOUT lorem ipsum (a design blog, a glossary) rather than being left-over filler. */
const LOREM_DISCUSSED = /lorem ipsum (?:is|was|text|generator|placeholder|filler|dummy)\b|(?:what is|called|known as|such as|like|the|use|using) ["'“‘]?lorem ipsum/i;
/**
 * Left-over filler, not a mention: a run of at least 12 consecutive "Lorem ipsum" words in the visible text,
 * on a page that does not discuss lorem ipsum as a topic.
 */
export function hasLoremFiller(text: string): boolean {
  const t = clean(text);
  if (LOREM_DISCUSSED.test(t)) return false;
  let run = 0;
  for (const w of t.toLowerCase().split(/[^a-z]+/)) {
    if (!w) continue;
    if (LOREM_WORDS.has(w)) { if (++run >= 12) return true; } else run = 0;
  }
  return false;
}
const COMING_SOON = /\b(?:coming soon|binnenkort beschikbaar|bient[ôo]t disponible|demn[äa]chst verf[üu]gbar)\b/i;
const UNDER_CONSTRUCTION = /\b(?:under construction|in opbouw|en construction|im aufbau)\b/i;
/**
 * "Coming soon" as a notice that the page or site is unfinished, not a teaser on a finished page ("New spring menu
 * coming soon!"): the title says it, the page says the site/page/shop is under construction or coming soon, or the
 * page has hardly any other text.
 */
export function comingSoonNotice(p: PageSnapshot): boolean {
  const text = clean(p.text);
  if (UNDER_CONSTRUCTION.test(text) || UNDER_CONSTRUCTION.test(p.title) || COMING_SOON.test(p.title)) return true;
  if (!COMING_SOON.test(text)) return false;
  if (text.length < 400) return true;
  return /\b(?:site|website|page|pagina|webshop|online shop|shop|store|section|content|this)\b(?:\s+(?:is|will be|wordt|est|ist))?\s+(?:coming soon|binnenkort beschikbaar|bient[ôo]t disponible|demn[äa]chst verf[üu]gbar)/i.test(text);
}

const PLACEHOLDER_RULES: PlaceholderRule[] = [
  { id: 'lorem_ipsum', re: /\blorem ipsum\b|\bdolor sit amet\b|\bconsectetur adipiscing elit\b/i, label: '"Lorem ipsum" dummy text' },
  { id: 'coming_soon', re: /\b(coming soon|under construction|binnenkort beschikbaar|in opbouw|bient[ôo]t disponible|en construction|demn[äa]chst verf[üu]gbar|im aufbau)\b/i, label: '"Coming soon" or "under construction" notice', keyPagesOnly: true },
  { id: 'template_text', re: /\b(?:company name here|your (?:company |business )?name here|insert (?:text|name|content|title) here|add your (?:own )?text here|edit this text|click (?:here )?to edit(?: this)?(?: text)?|this is (?:a )?sample (?:text|page)|this is an example page|just another wordpress site|welcome to wordpress\. this is your first post)\b|\bhello world!/i, label: 'Template text that was never replaced' },
  // Template brand leftovers, only in strong forms: in a copyright line, with a legal form, written as one word, or as
  // a whole segment of the page title. Title-case headings ("Grow Your Business") and form labels ("Your company name") are not.
  { id: 'template_brand', re: /(?:©|\([cC]\)|[cC]opyright)\s*(?:\d{4}\s*)?(?:[yY]our|[mM]y) (?:[cC]ompany|[bB]usiness|[sS]ite|[wW]ebsite|[bB]rand)\b|\b(?:YourCompany|Your Logo Here)\b|\bYour (?:Company|Business),? (?:Ltd|LLC|Inc|GmbH|B\.?V|N\.?V|BVBA|SRL|SARL)\b|(?:^|[|–—-]\s*)(?:Your|My) (?:Company|Business|Site|Website)\s*(?=[|–—-]|$)/, label: 'A template placeholder name ("Your Company")' },
];
/** Business names in structured data or site titles that are still the theme or builder default. */
const PLACEHOLDER_BUSINESS_NAME = /^(?:your|my) (?:company|business|site|website|brand)(?: name)?$|^company name$|^business name$|^site title$|^my wordpress(?: site| blog)?$|^just another wordpress site$|^lorem ipsum/i;
const PLACEHOLDER_KEY_TYPES = ['home', 'contact', 'booking', 'checkout', 'pricing', 'services'];

function snippet(text: string, re: RegExp): string | null {
  const t = clean(text);
  const m = re.exec(t);
  if (!m) return null;
  const s = Math.max(0, m.index - 50);
  return `${s > 0 ? '…' : ''}${t.slice(s, m.index + m[0].length + 50).trim()}${m.index + m[0].length + 50 < t.length ? '…' : ''}`;
}

function placeholderCheck(ctx: Ctx): { check: CheckResult; findings: FindingDraft[] } {
  if (ctx.loaded.length === 0) return { check: mkCheck('consistency.placeholder_content', 'untested', 'No page loaded, so placeholder text could not be searched for.'), findings: [] };
  const findings: FindingDraft[] = [];
  for (const rule of PLACEHOLDER_RULES) {
    const hits = ctx.loaded.map((p) => {
      if (rule.keyPagesOnly && !PLACEHOLDER_KEY_TYPES.includes(p.pageType)) return null;
      if (rule.id === 'coming_soon' && !comingSoonNotice(p)) return null;
      const s = snippet(`${p.title} — ${p.text}`, rule.re);
      return s ? { p, s } : null;
    }).filter((x): x is { p: PageSnapshot; s: string } => !!x);
    if (!hits.length) continue;
    // Paragraphs of "Lorem ipsum" filler are unmistakable; every other phrase match stays suspected.
    const filler = rule.id === 'lorem_ipsum' ? hits.filter((h) => hasLoremFiller(h.p.text)) : [];
    const top = filler[0] ?? hits.find((h) => h.p === ctx.home) ?? hits.find((h) => isKeyPage(h.p)) ?? hits[0]!;
    const important = hits.some((h) => h.p === ctx.home || isKeyPage(h.p));
    findings.push({
      checkKey: 'consistency.placeholder_content', category: 'consistency', fingerprintParts: ['consistency.placeholder_content', rule.id],
      severity: important ? 'medium' : 'low', confidence: filler.length ? 'confirmed' : 'suspected',
      title: `${rule.label} is visible on ${hits.length === 1 ? placeOf(top.p) : plural(hits.length, 'page')}`,
      explanation: filler.length
        ? `${upperFirst(placeOf(top.p))}${filler.length > 1 ? ` and ${plural(filler.length - 1, 'other page')}` : ''} ${filler.length > 1 ? 'show' : 'shows'} whole passages of "Lorem ipsum" filler text to visitors, for example ${q(top.s, 120)}. This is the dummy Latin text that page templates and designers use before the real text is written, so the page was published before its content was finished.`
        : `We found ${rule.label.charAt(0).toLowerCase()}${rule.label.slice(1)} in the visible text of ${listUrls(hits.map((h) => h.p.url))}: ${q(top.s, 120)}. This usually means a page template was published before its content was finished. We match a list of known phrases, so please check whether it is intended.`,
      impact: 'Leftover placeholder text makes a site look unfinished and can make visitors doubt that the business is active.',
      recommendation: `Replace the placeholder text with real content, or hide the section until it is ready. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: top.p.url, viewport: 'both',
      evidence: compact<Evidence>([
        ...hits.slice(0, 5).map((h): Evidence => ({ kind: 'text', label: 'Placeholder text found', value: clip(h.s, 200), sourceUrl: h.p.url })),
        pageShot(top.p, undefined, 'Page with placeholder text'),
      ]),
      reproSteps: [`Open ${top.p.url}.`, `Look for the text ${q(top.s.replace(/…/g, '').trim(), 60)}.`],
      affectedCount: hits.length,
    });
  }
  // Business name still set to the theme or site-builder default (structured data, site name).
  const names = ctx.loaded.flatMap((p) => p.facts.businessNames.map((n) => ({ p, n: clean(n) })).filter((x) => PLACEHOLDER_BUSINESS_NAME.test(x.n)));
  if (names.length && !findings.some((f) => f.fingerprintParts[1] === 'template_brand')) {
    const top = names.find((x) => x.p === ctx.home) ?? names[0]!;
    const pages = uniq(names.map((x) => x.p.url));
    findings.push({
      checkKey: 'consistency.placeholder_content', category: 'consistency', fingerprintParts: ['consistency.placeholder_content', 'template_brand'],
      severity: 'medium', confidence: 'suspected',
      title: `Your site's name is still set to the template default ${q(top.n, 40)}`,
      explanation: `The site name given to browsers, search engines and social media is ${q(top.n, 60)}, which looks like a default left by the website template (found on ${listUrls(pages)}). Search results and shared links may show this name instead of your business name. Please check whether it is intended.`,
      impact: 'People who find you in search results or see a shared link may not recognise your business, and the site can look unfinished.',
      recommendation: `Set the site name (often called "Site title" or "Business name") in your website builder or SEO settings to your real business name. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: top.p.url, viewport: 'both',
      evidence: names.slice(0, 5).map((x): Evidence => ({ kind: 'text', label: 'Site or business name read from the page data', value: clip(x.n, 120), sourceUrl: x.p.url })),
      reproSteps: [`Open https://search.google.com/test/rich-results and enter ${top.p.url}, or share the address in a chat app to see its preview.`, `Look for the name ${q(top.n, 40)}.`],
      affectedCount: pages.length,
    });
  }
  // Example / test contact details.
  const emails = ctx.loaded.flatMap((p) => p.facts.emails.filter((m) => isPlaceholderEmail(m.normalized || m.raw)).map((m) => ({ p, v: clean(m.normalized || m.raw), m })));
  const phones = ctx.loaded.flatMap((p) => p.facts.phones.filter((m) => isPlaceholderPhone(m.normalized || m.raw)).map((m) => ({ p, v: clean(m.raw), m })));
  const contacts = [...emails, ...phones];
  if (contacts.length) {
    const top = contacts.find((c) => c.p === ctx.home || isKeyPage(c.p)) ?? contacts[0]!;
    const values = uniq(contacts.map((c) => c.v));
    findings.push({
      checkKey: 'consistency.placeholder_content', category: 'consistency', fingerprintParts: ['consistency.placeholder_content', 'example_contact'],
      severity: 'medium', confidence: 'suspected',
      title: `An example ${emails.length ? 'email address' : 'phone number'} is shown as contact information`,
      explanation: `${values.slice(0, 3).map((v) => q(v, 40)).join(', ')} ${values.length === 1 ? 'looks' : 'look'} like ${values.length === 1 ? 'a placeholder' : 'placeholders'} from a template (for example an @example.com or test@ address, or a 555 / 123-456 number), found on ${listUrls(contacts.map((c) => c.p.url))}. Customers who use ${values.length === 1 ? 'it' : 'them'} will not reach you.`,
      impact: 'An enquiry sent to an example address or a dummy number is lost, and the customer may conclude you are unreachable.',
      recommendation: `Replace ${values.length === 1 ? 'it' : 'them'} with your real contact details, including in tap-to-call and email links. ${WHO.editor}.`,
      difficulty: 'easy', pageUrl: top.p.url, viewport: 'both',
      evidence: contacts.slice(0, 6).map((c): Evidence => (c.m.selector
        ? { kind: 'element', selector: c.m.selector, pageUrl: c.p.url, note: `Placeholder contact detail: ${clip(c.v, 60)}` }
        : { kind: 'text', label: 'Placeholder contact detail', value: clip(`${c.v} — ${clean(c.m.context)}`, 200), sourceUrl: c.p.url })),
      reproSteps: [`Open ${top.p.url}.`, `Look for ${q(top.v, 40)}.`],
      affectedCount: uniq(contacts.map((c) => c.p.url)).length,
    });
  }
  const details = { pagesSearched: ctx.loaded.length, placeholderKinds: findings.map((f) => f.fingerprintParts[1]) };
  return {
    check: findings.length
      ? mkCheck('consistency.placeholder_content', findings.some((f) => f.confidence === 'confirmed') ? 'failed' : 'suspected', `${plural(findings.length, 'kind')} of leftover placeholder content found.`, details)
      : mkCheck('consistency.placeholder_content', 'passed', `No known placeholder phrases or example contact details were found on ${plural(ctx.loaded.length, 'page')}.`, details),
    findings,
  };
}

/* ------------------------------------------------------------------ detector */

export const consistencyDetector: Detector = {
  id: 'consistency',
  run(snapshot) {
    const ctx = getCtx(snapshot);
    const parts = [phoneCheck(ctx), emailCheck(ctx), addressCheck(ctx), hoursCheck(ctx), priceCheck(ctx), copyrightCheck(ctx), placeholderCheck(ctx)];
    return { checks: parts.map((x) => x.check), findings: parts.flatMap((x) => x.findings) };
  },
};
