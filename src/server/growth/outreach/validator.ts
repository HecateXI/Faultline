/**
 * Draft validator: the last line of defence between any generator (template, AI, a person editing) and a message.
 *
 * A draft is rejected when it:
 *   - cites a finding that is not one of the verified findings it was given (or cites none);
 *   - contains a number that does not appear in the source data, or a URL/domain that is not the business's own
 *     site, the private report link or our own site, or any email address (the recipient is fixed in code);
 *   - uses a banned phrase (false urgency or scarcity, fake familiarity, guarantees, statistics, loss claims,
 *     "your website is broken", ...) in any of EN/NL/FR/DE;
 *   - is longer than MAX_BODY_WORDS, contains markup, control characters or unfilled placeholders;
 *   - lacks a required element: who we are (brand), that it is commercial, the business domain, the cited problem's
 *     page, the report link (initial), new value (follow-up), the requested language.
 * The legal footer is NOT part of what is validated here: it is appended afterwards, in code (./footer.ts).
 */
import { BRAND } from '@/lib/brand';
import type { Language } from '../types';
import type { DraftFacts } from './facts';
import { MAX_BODY_WORDS, countWords } from './templates';

export interface ValidationIssue { code: string; message: string }
export interface ValidationResult { ok: boolean; issues: ValidationIssue[]; wordCount: number }

/** Lower-case substrings. Kept in one place so tests and the admin UI can show them. */
export const BANNED_PHRASES: readonly string[] = [
  // fake familiarity / openers
  'quick question', 'i noticed you', 'i noticed that you', 'hope this finds you well', 'hope you are well', 'hope you\'re well', 'as promised',
  'as discussed', 'as we discussed', 'following our call', 'following our conversation', 'per our conversation', 'great to connect',
  'nice to meet you', 'we met', 'we spoke', 'big fan', 'huge fan', 'i love your', 'dear friend', 'hey there', 'congratulations',
  'snelle vraag', 'korte vraag', 'ik zag dat u', 'ik merkte dat u', 'hoop dat alles goed', 'zoals beloofd', 'zoals besproken', 'naar aanleiding van ons gesprek',
  'petite question', 'question rapide', 'j\'ai remarqué que vous', 'j\'espère que vous allez bien', 'comme promis', 'comme convenu', 'suite à notre conversation', 'suite à notre appel',
  'kurze frage', 'mir ist aufgefallen, dass sie', 'ich hoffe, es geht ihnen gut', 'wie versprochen', 'wie besprochen', 'wie telefonisch besprochen',
  // urgency, scarcity, pressure
  'act now', 'urgent', 'limited time', 'last chance', 'only today', 'today only', 'don\'t miss', 'do not miss', 'expires soon', 'hurry', 'asap',
  'before it\'s too late', 'before it is too late', 'exclusive offer', 'special offer', 'click here', 'act immediately', 'final notice', 'deadline',
  'dringend', 'beperkte tijd', 'laatste kans', 'alleen vandaag', 'mis het niet', 'snel zijn', 'exclusief aanbod',
  'durée limitée', 'dernière chance', 'aujourd\'hui seulement', 'ne manquez pas', 'offre exclusive', 'offre limitée',
  'begrenzte zeit', 'letzte chance', 'nur heute', 'verpassen sie nicht', 'exklusives angebot', 'sofort handeln',
  // guarantees, absolutes, statistics, loss claims
  'guarantee', 'guaranteed', '100%', 'risk-free', 'risk free', 'studies show', 'research shows', 'statistics show', 'on average',
  'you are losing', 'you\'re losing', 'losing customers', 'lost revenue', 'lost sales', 'revenue loss', 'costing you',
  'gegarandeerd', 'garantie', 'u verliest', 'omzetverlies', 'klanten verliezen', 'kost u klanten', 'onderzoek toont',
  'garanti', 'vous perdez', 'perte de chiffre', 'perdre des clients', 'les études montrent',
  'garantiert', 'sie verlieren', 'umsatzverlust', 'kunden verlieren', 'studien zeigen',
  // forbidden characterisations (playbook section 4)
  'your website is broken', 'your site is broken', 'broken website', 'website is broken', 'site is broken', 'unprofessional',
  'website is insecure', 'site is insecure', 'insecure website', 'gdpr compliant', 'gdpr-compliant', 'wcag compliant', 'fully compliant',
  'kapotte website', 'website is kapot', 'onprofessioneel', 'onveilige website',
  'site cassé', 'site est cassé', 'peu professionnel', 'site non sécurisé',
  'kaputte website', 'website ist kaputt', 'unprofessionell', 'unsichere website',
  // claims we never make
  'we were asked', 'on behalf of your', 'your competitor', 'your competitors',
];

const STOPWORDS: Record<Language, string[]> = {
  en: ['the', 'and', 'is', 'of', 'to', 'on', 'a', 'your', 'we', 'this', 'our', 'it', 'if', 'in'],
  nl: ['de', 'het', 'een', 'en', 'van', 'op', 'uw', 'wij', 'we', 'dit', 'is', 'niet', 'naar', 'dan', 'u'],
  fr: ['le', 'la', 'les', 'des', 'et', 'de', 'sur', 'votre', 'nous', 'est', 'une', 'pas', 'vous', 'un', 'ce'],
  de: ['der', 'die', 'das', 'und', 'auf', 'ist', 'ein', 'eine', 'nicht', 'wir', 'ihre', 'sie', 'von', 'zu', 'einem'],
};
const COMMERCIAL: Record<Language, RegExp> = {
  en: /commercial message/i, nl: /commercieel bericht/i, fr: /message commercial/i, de: /werbenachricht/i,
};

const URL_RE = /\bhttps?:\/\/[^\s<>()"']+/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const DOMAIN_RE = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}\b/gi;
const NUMBER_RE = /\d+(?:[.,]\d+)?/g;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏ -‮⁠-⁯﻿]/;
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

export function detectLanguage(text: string): { best: Language; scores: Record<Language, number> } {
  const words = text.toLowerCase().replace(URL_RE, ' ').match(/[a-zà-ÿäöüß']+/g) ?? [];
  const scores = { en: 0, nl: 0, fr: 0, de: 0 } as Record<Language, number>;
  for (const w of words) for (const l of Object.keys(STOPWORDS) as Language[]) if (STOPWORDS[l].includes(w)) scores[l]++;
  const best = (Object.keys(scores) as Language[]).reduce((a, b) => (scores[b] > scores[a] ? b : a), 'en');
  return { best, scores };
}

const trimUrl = (u: string) => u.replace(/[.,;:!?)\]]+$/, '');
function urlAllowed(u: string, facts: DraftFacts): boolean {
  const url = trimUrl(u);
  if (facts.allowedUrls.includes(url)) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    // A page of the business's own site is fine (it is what the email is about); anything else is not.
    return host === facts.siteHost || host === facts.domain || host.endsWith(`.${facts.domain}`);
  } catch { return false; }
}

export interface ValidateInput {
  subject: string;
  bodyCore: string;
  facts: DraftFacts;
  citedFindingIds: string[];
  language?: Language;
}

export function validateDraft(input: ValidateInput): ValidationResult {
  const { facts } = input;
  const issues: ValidationIssue[] = [];
  const add = (code: string, message: string) => { if (!issues.some((i) => i.code === code && i.message === message)) issues.push({ code, message }); };
  const lang = input.language ?? facts.language;
  const subject = String(input.subject ?? '');
  const body = String(input.bodyCore ?? '');
  const all = `${subject}\n${body}`;
  const lower = all.toLowerCase();
  const wordCount = countWords(body);

  // Findings: only verified findings we were given, at least one.
  const known = new Set(facts.findings.map((f) => f.id));
  if (!input.citedFindingIds.length) add('no_finding', 'The message must cite at least one verified finding.');
  for (const id of input.citedFindingIds) if (!known.has(id)) add('unknown_finding', `It cites a finding that is not among the verified findings (${id.slice(0, 8)}).`);

  // Subject.
  if (!subject.trim()) add('subject_missing', 'The subject is empty.');
  if (subject.length > 120) add('subject_too_long', 'The subject is longer than 120 characters.');
  if (/^\s*(re|fwd?|tr|aw|wg|antw)\s*:/i.test(subject)) add('subject_fake_reply', 'The subject may not pretend to be a reply or forward.');
  if (/!{2,}|\?{2,}/.test(subject) || (subject.match(/\b[A-Z]{4,}\b/g) ?? []).length > 1) add('subject_shouting', 'The subject uses capitals or punctuation to grab attention.');

  // Form.
  if (wordCount > MAX_BODY_WORDS) add('too_long', `The body has ${wordCount} words; the limit is ${MAX_BODY_WORDS}.`);
  if (CONTROL_RE.test(all)) add('control_characters', 'The text contains invisible control characters.');
  if (/<\/?[a-z][^>]*>/i.test(all)) add('markup', 'The text contains HTML or markup.');
  if (/\{\{?\s*[a-z_]+\s*\}?\}/i.test(all)) add('placeholder', 'The text still contains an unfilled placeholder.');
  if (EMOJI_RE.test(all)) add('emoji', 'The text contains emoji.');
  if (/%/.test(all)) add('statistic', 'Percentages are not allowed: we never quote statistics in outreach.');

  // Banned phrases.
  for (const p of BANNED_PHRASES) if (lower.includes(p)) add('banned_phrase', `Banned phrase: "${p}".`);

  // Email addresses: never in the text (the recipient and reply-to are fixed in code).
  if ((all.match(EMAIL_RE) ?? []).length) add('email_address', 'The text contains an email address.');

  // URLs and bare domains.
  let rest = all.replace(EMAIL_RE, ' ');
  for (const u of rest.match(URL_RE) ?? []) if (!urlAllowed(u, facts)) add('foreign_url', `Link not allowed: ${trimUrl(u).slice(0, 80)}`);
  rest = rest.replace(URL_RE, ' ');
  for (const d of rest.match(DOMAIN_RE) ?? []) {
    const dl = d.toLowerCase();
    if (/^\d+(\.\d+)+$/.test(dl)) continue; // a number such as 3.5 is checked below
    const ok = facts.allowedDomains.some((a) => dl === a || dl.endsWith(`.${a}`)) || dl === facts.siteHost;
    if (!ok) add('foreign_domain', `Domain not allowed: ${dl.slice(0, 80)}`);
  }
  rest = rest.replace(DOMAIN_RE, (d) => (/^\d+(\.\d+)+$/.test(d) ? d : ' '));

  // Numbers: each must appear in the source data.
  const allowed = new Set(facts.allowedNumbers.flatMap((n) => [n, n.replace(',', '.'), n.replace('.', ',')]));
  for (const n of rest.match(NUMBER_RE) ?? []) {
    if (!allowed.has(n) && !allowed.has(n.replace(/^0+(?=\d)/, ''))) add('unsupported_number', `The number ${n} does not appear in the verified data.`);
  }

  // Required elements.
  if (!all.includes(BRAND.name)) add('missing_identity', `The message must say it comes from ${BRAND.name}.`);
  if (!COMMERCIAL[lang].test(body)) add('missing_commercial', 'The message must say plainly that it is a commercial message.');
  if (!lower.includes(facts.domain.toLowerCase())) add('missing_domain', 'The message must name the website it is about.');
  for (const f of facts.findings.filter((x) => input.citedFindingIds.includes(x.id))) {
    const pageToken = /\/[A-Za-z0-9/_.-]+$/.exec(f.pageRef)?.[0] ?? f.pageRef;
    if (!body.includes(pageToken) && !(f.label && body.includes(f.label))) add('missing_page', `The message must name the page of each cited problem (${pageToken}).`);
  }
  if (facts.kind === 'initial' && facts.reportUrl && !body.includes(facts.reportUrl)) add('missing_report_link', 'The message must offer the private report link.');
  if (facts.kind === 'followup') {
    const hasNewFinding = input.citedFindingIds.some((id) => !facts.previousFindingIds.includes(id));
    const hasReport = !!facts.reportUrl && body.includes(facts.reportUrl);
    if (!hasNewFinding && !hasReport) add('followup_no_new_value', 'A follow-up must add something new: a second verified finding or the report link.');
  }

  // Language.
  const det = detectLanguage(body);
  if (det.scores[lang] < det.scores[det.best] && det.scores[det.best] >= 3) add('wrong_language', `The text reads as ${det.best}, not ${lang}.`);

  return { ok: issues.length === 0, issues, wordCount };
}
