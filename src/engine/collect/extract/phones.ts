import type { FactMention } from '../../types';
import { contextAround } from './util';

const TLD_CC: Record<string, string> = { be: '32', nl: '31', fr: '33', de: '49', uk: '44', gb: '44', us: '1', ca: '1', at: '43', ch: '41', lu: '352', ie: '353', es: '34', pt: '351', dk: '45', se: '46', no: '47' };
const REGION_CC: Record<string, string> = { ...TLD_CC, gb: '44' };
const LANG_CC: Record<string, string> = { fr: '33', de: '49' }; // 'nl' and 'en' are ambiguous (NL/BE, UK/US/...) -> no guess

/** Calling-code hint from the site's TLD, then the lang region (nl-BE -> 32), then unambiguous languages. */
export function countryCallingCode(hostname: string | null, lang: string | null): string | null {
  const tld = hostname?.toLowerCase().split('.').pop() ?? '';
  if (TLD_CC[tld]) return TLD_CC[tld];
  const m = /^([a-z]{2,3})(?:[-_]([a-z]{2}))?/i.exec(lang ?? '');
  if (m?.[2] && REGION_CC[m[2].toLowerCase()]) return REGION_CC[m[2].toLowerCase()];
  if (m && LANG_CC[m[1].toLowerCase()]) return LANG_CC[m[1].toLowerCase()];
  return null;
}

/**
 * Normalise to an E.164-like string: "+<country><number>" when the country is known (explicit +/00
 * prefix, or a national leading 0 plus a country hint), otherwise the bare national digits (still
 * starting with 0). Returns null when the digits cannot be a phone number.
 */
export function normalizePhone(raw: string, callingCode: string | null): string | null {
  let s = raw.trim().replace(/^tel:/i, '');
  try { s = decodeURIComponent(s); } catch { /* keep */ }
  s = s.replace(/(?:ext|x|toestel|poste|durchwahl)\.?\s*\d+\s*$/i, '');
  const plus = /^\s*(\+|00)/.test(s);
  if (plus) s = s.replace(/\(\s*0\s*\)/g, ''); // +32 (0)2 123 45 67
  let digits = s.replace(/\D/g, '');
  if (plus && /^\s*00/.test(s)) digits = digits.slice(2);
  if (digits.length < 7 || digits.length > 15) return null;
  if (plus) return `+${digits}`;
  if (callingCode === '1') {
    if (digits.length === 10 && !digits.startsWith('0')) return `+1${digits}`;
    if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
    return digits;
  }
  if (digits.startsWith('0') && callingCode && digits.length >= 9) return `+${callingCode}${digits.slice(1)}`;
  return digits;
}

// One line only (text is innerText lines joined by \n, so no \s here), and never starting on the minutes of
// a time ("17:00", "9h00").
const CANDIDATE = /(?<![\w.,/-])(?<!\d[:h])(?:\+|00)?\(?\d[\d \t\u00a0\u202f().\-/]{6,22}\d(?![\w-])/g;
const NOT_PHONE_BEFORE = /(btw|vat|tva|kvk|kbo|bce|ust\.?-?id(?:nr)?|ustid|steuernummer|siret|siren|rcs|iban|bic|rek(?:ening)?|account|ondernemingsnummer|company (?:no|number)|reg(?:istration)?\.? ?(?:no|nr|number)|order|ref(?:erence)?|invoice|factuur|fax|telefax|isbn|ean|sku|art(?:ikel)?\.? ?nr|n[°o]\.? ?(?:tva|siret))[\s:.#a-z0-9]{0,14}$/i; // "IBAN BE71 0961 ...", "BTW BE 0123.456.789"
const PHONE_LABEL = /(tel(?:efoon|ephone|efon|\.)?|phone|call|bel(?:len)?|gsm|mobile?|mobiel|handy|whatsapp|t|m|appelez|anruf(?:en)?)\s*[:.]?\s*$/i;

export interface PhoneInput { text: string; telLinks: Array<{ href: string; text: string; selector?: string }>; callingCode: string | null }

/** Calling codes we can recognise at the start of an international number (longest first). */
const KNOWN_CC = ['352', '353', '351', '32', '31', '33', '49', '44', '43', '41', '34', '45', '46', '47', '39', '1'];

/**
 * Country hint from the international numbers a page itself shows ("+32 9 ..." or "0032 ..."): the most
 * frequent known calling code. Lets "09 123 45 67" and "tel:+3291234567" normalise to the same value on
 * sites whose TLD and lang say nothing about the country.
 */
export function inferCallingCode(rawNumbers: string[]): string | null {
  const counts = new Map<string, number>();
  for (const raw of rawNumbers) {
    let s = raw.trim().replace(/^tel:/i, '');
    try { s = decodeURIComponent(s); } catch { /* keep */ }
    const m = /^\s*(?:\+|00)\s*([\d\s().-]{6,})/.exec(s);
    if (!m) continue;
    const digits = m[1].replace(/\D/g, '');
    const cc = KNOWN_CC.find((c) => digits.startsWith(c));
    if (cc) counts.set(cc, (counts.get(cc) ?? 0) + 1);
  }
  let best: string | null = null; let n = 0;
  for (const [cc, c] of counts) if (c > n) { best = cc; n = c; }
  return best;
}

/** Phones from tel: links (authoritative) and visible text (conservative: must look like a phone). */
export function extractPhones(input: PhoneInput): FactMention[] {
  const out: FactMention[] = [];
  const seen = new Set<string>();
  const callingCode = input.callingCode ?? inferCallingCode([...input.telLinks.map((l) => l.href), ...Array.from(input.text.matchAll(CANDIDATE), (m) => m[0])]);
  input = { ...input, callingCode };
  for (const link of input.telLinks) {
    const normalized = normalizePhone(link.href, input.callingCode);
    if (!normalized || seen.has(`link:${normalized}`)) continue;
    seen.add(`link:${normalized}`); seen.add(normalized);
    out.push({ raw: link.href.replace(/^tel:/i, '').trim(), normalized, context: (link.text || link.href).slice(0, 120), selector: link.selector, source: 'link' });
  }
  const text = input.text;
  for (const m of text.matchAll(CANDIDATE)) {
    const raw = m[0].trim();
    const start = m.index ?? 0;
    const before = text.slice(Math.max(0, start - 28), start);
    if (NOT_PHONE_BEFORE.test(before)) continue;
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(raw) || /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(\s|$)/.test(raw)) continue; // dates
    if (/\d{1,2}[:.]\d{2}\s*[-–]\s*\d{1,2}[:.]\d{2}/.test(raw)) continue; // time ranges
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) continue;
    const international = /^(\+|00)/.test(raw);
    const national0 = /^\(?0\d/.test(raw);
    const usShape = /^\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}$/.test(raw);
    const labelled = PHONE_LABEL.test(before);
    if (!international && !national0 && !usShape && !labelled) continue;
    // Bare digit runs without any separator need a label or + prefix (order numbers, ids ...).
    if (!/[\s().\-/]/.test(raw) && !international && !labelled && !national0) continue;
    const normalized = normalizePhone(raw, input.callingCode);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push({ raw, normalized, context: contextAround(text, start, start + raw.length), source: 'text' });
    if (out.length >= 40) break;
  }
  return out;
}
