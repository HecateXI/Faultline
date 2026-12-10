/**
 * Deterministic draft generator (used whenever AI is off, over budget, refused, or its output fails validation).
 *
 * Builds subject + plain-text body core (WITHOUT the legal footer, which ./footer.ts appends in code) from
 * DraftFacts only. Founder-approved campaign variants (growth_campaigns.template_variants of an APPROVED campaign)
 * may replace the fixed layout for A/B tests of wording; they use the same building blocks and pass the same
 * validator. Nothing here randomises text to evade filters: a variant is chosen deterministically per message.
 */
import { createHash } from 'node:crypto';
import type { Language, TemplateVariant } from '../types';
import type { CitedFinding, DraftFacts } from './facts';
import { COPY, fill, findingPhrases, formatDate, genericEnglish } from './i18n';

export const TEMPLATE_VERSION = 'tpl-2026-12-10.1';
export const MAX_BODY_WORDS = 130;

export interface FindingSentence { findingId: string; observed: string; why: string | null }
export interface DraftContent {
  subject: string;
  bodyCore: string;
  findingIds: string[];
  templateId: string;
  variant: string | null;
  language: Language;
}

export function countWords(text: string): number {
  return (text.match(/\S+/g) ?? []).length;
}

function phraseFor(lang: Language, f: CitedFinding): { short: string; observed: string; why: string } | null {
  const p = findingPhrases(lang, f.checkKey);
  const params = { page: f.pageRef, label: f.label, status: f.status, view: f.viewport };
  if (p) return { short: p.short(params), observed: p.observed(params), why: p.why };
  return lang === 'en' ? genericEnglish(f.title, f.pageRef) : null;
}

/** Template finding sentences for the chosen findings; null when a finding cannot be worded in this language. */
export function templateFindingSentences(facts: DraftFacts, lang: Language = facts.language): FindingSentence[] | null {
  const out: FindingSentence[] = [];
  for (const [i, f] of facts.findings.entries()) {
    const p = phraseFor(lang, f);
    if (!p) return null;
    out.push({ findingId: f.id, observed: p.observed, why: i === 0 ? p.why : null });
  }
  return out;
}

export function shortFinding(facts: DraftFacts, lang: Language = facts.language): string {
  const f = facts.findings[0];
  const p = f ? phraseFor(lang, f) : null;
  return (p?.short ?? '').slice(0, 70);
}

interface Blocks { greeting: string; intro: string; findings: string; report: string; closing: string; signoff: string; subject: string }

function blocks(facts: DraftFacts, sentences: FindingSentence[], lang: Language): Blocks {
  const c = COPY[lang];
  const v = { name: facts.senderName, brand: facts.brand, domain: facts.domain };
  const findingLines = sentences.map((s) => `- ${s.observed}${s.why ? ` ${s.why}` : ''}`).join('\n');
  if (facts.kind === 'followup') {
    const [first, ...rest] = sentences;
    const parts = [
      fill(c.followupWho, v),
      `${fill(c.followupIntro, { ...v, date: facts.parentSentOn ? formatDate(lang, facts.parentSentOn) : null })} ${fill(c.recheckStill, { date: facts.recheckOn ? formatDate(lang, facts.recheckOn) : null })}`,
      first ? `- ${first.observed}` : '',
      rest.length ? `${c.newFinding}\n${rest.map((s) => `- ${s.observed}${s.why ? ` ${s.why}` : ''}`).join('\n')}` : '',
    ].filter(Boolean);
    return {
      greeting: c.greeting,
      intro: parts.join('\n\n'),
      findings: '',
      report: facts.reportUrl && facts.reportExpiresOn ? fill(c.reportReminder, { url: facts.reportUrl, date: formatDate(lang, facts.reportExpiresOn) }) : '',
      closing: c.followupClosing,
      signoff: `${c.signoff}\n${facts.senderName}`,
      subject: fill(c.followupSubject, v),
    };
  }
  return {
    greeting: c.greeting,
    intro: `${fill(c.intro, v)}\n\n${fill(c.passive, { ...v, date: formatDate(lang, facts.scanDate) })}`,
    findings: findingLines,
    report: facts.reportUrl && facts.reportExpiresOn ? fill(c.report, { url: facts.reportUrl, date: formatDate(lang, facts.reportExpiresOn) }) : '',
    closing: facts.followupsAllowed ? c.closingWithFollowup : c.closingNoFollowup,
    signoff: `${c.signoff}\n${facts.senderName}`,
    subject: fill(c.subject, { ...v, short: shortFinding(facts, lang) }),
  };
}

const join = (parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join('\n\n');

/** Assemble subject + body core from finding sentences (template or AI-written), optionally through a variant. */
export function assembleDraft(facts: DraftFacts, sentences: FindingSentence[], opts: { language?: Language; variant?: TemplateVariant | null; subjectOverride?: string | null; generator: 'template' | 'ai' }): DraftContent {
  const lang = opts.language ?? facts.language;
  const b = blocks(facts, sentences, lang);
  const variant = opts.variant ?? null;
  let subject = opts.subjectOverride?.trim() || b.subject;
  let bodyCore: string;
  if (variant) {
    const values: Record<string, string> = {
      greeting: b.greeting, intro: b.intro, findings: b.findings, report: b.report, closing: b.closing, signoff: b.signoff,
      sender_name: facts.senderName, brand: facts.brand, domain: facts.domain, short_finding: shortFinding(facts, lang), scan_date: formatDate(lang, facts.scanDate),
    };
    const sub = (t: string) => t.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k: string) => (k in values ? values[k] : m));
    subject = opts.subjectOverride?.trim() || sub(variant.subject);
    bodyCore = sub(variant.body).replace(/\n{3,}/g, '\n\n').trim();
  } else {
    bodyCore = join([b.greeting, b.intro, b.findings, b.report, b.closing, b.signoff]);
  }
  return {
    subject: subject.replace(/\s+/g, ' ').trim(),
    bodyCore,
    findingIds: sentences.map((s) => s.findingId),
    templateId: `${opts.generator === 'ai' ? 'ai' : 'tpl'}:${facts.kind}:${lang}:${TEMPLATE_VERSION}`,
    variant: variant?.id ?? null,
    language: lang,
  };
}

/** Deterministic A/B choice among founder-approved variants for this language and kind (stable per message). */
export function chooseVariant(variants: TemplateVariant[] | null | undefined, lang: Language, kind: 'initial' | 'followup', seed: string): TemplateVariant | null {
  const pool = (variants ?? []).filter((v) => v.language === lang && v.kind === kind);
  if (!pool.length) return null;
  const h = createHash('sha256').update(seed).digest();
  return pool[h.readUInt32BE(0) % pool.length];
}

/**
 * The template draft. Falls back to English when a finding cannot be worded in the recipient's language, and drops
 * the second finding when the body would exceed MAX_BODY_WORDS.
 */
export function renderTemplateDraft(facts: DraftFacts, opts: { variant?: TemplateVariant | null } = {}): DraftContent | null {
  for (const lang of facts.language === 'en' ? (['en'] as const) : ([facts.language, 'en'] as const)) {
    const sentences = templateFindingSentences(facts, lang);
    if (!sentences) continue;
    for (let n = sentences.length; n >= 1; n--) {
      const draft = assembleDraft({ ...facts, findings: facts.findings.slice(0, n) }, sentences.slice(0, n), { language: lang, variant: lang === facts.language ? opts.variant : null, generator: 'template' });
      if (countWords(draft.bodyCore) <= MAX_BODY_WORDS || n === 1) return draft;
    }
  }
  return null;
}
