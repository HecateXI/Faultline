import type { FactMention } from '../../types';
import { str, typesOf, walkJsonLd } from './jsonld';
import { collapse } from './util';

/** Comparable form: lowercase, no diacritics/punctuation, single spaces, postcode spacing removed for NL/UK. */
export function normalizeAddress(raw: string): string {
  return collapse(raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    .replace(/\b(\d{4})\s+([a-z]{2})\b/g, '$1$2')
    .replace(/str\.(?=[\s,]|$)/g, 'strasse').replace(/[.,;:|()\n]+/g, ' '));
}

const STREET_WORD = '(?:straat|laan|weg|plein|dreef|steenweg|lei|kaai|gracht|singel|baan|dijk|kade|markt|hof|pad|vest|straße|strasse|str\\.|gasse|platz|allee|ring|damm|ufer|chaussee)';
const CITY = "[A-ZÀ-Ý][\\p{L}'’]+(?:[ -](?:[\\p{L}'’]+)){0,3}";
// Street-first (NL/BE/DE): "Kerkstraat 12, 9000 Gent", "Hauptstraße 5 · 10115 Berlin", "Dorpsstraat 1a\n1234 AB Utrecht"
// The street part stays on one line; street and postcode may be separated by a comma or a line break.
const STREET_FIRST = new RegExp(`((?:[A-ZÀ-Ý0-9][\\p{L}0-9.'’-]*[ \\t]){0,3}[A-ZÀ-Ý][\\p{L}.'’-]*[ \\t]\\d{1,4}(?:[ \\t]?[a-zA-Z])?(?:[ \\t]?(?:bus|bte|box)[ \\t]?\\d{1,4})?)([ \\t]*[,\\n·|•-][ \\t]*|[ \\t]+)((?:[A-Z]{1,2}-)?(?:\\d{4}[ \\t]?[A-Z]{2}|\\d{4,5}))[ \\t]+(${CITY})`, 'gu');
// Number-first French/Belgian: "12 rue de la Paix, 75002 Paris"
const FR_STREET = new RegExp(`(\\d{1,4}(?:\\s?(?:bis|ter))?,?\\s+(?:rue|avenue|av\\.|boulevard|bd\\.?|place|chemin|allée|allee|impasse|quai|route|cours|square|chaussée|chaussee|voie|passage)\\s[\\p{L}0-9'’. -]{2,50}?)\\s*[,\\n·|•-]?\\s*((?:F-|B-|L-)?\\d{4,5})\\s+(${CITY})`, 'giu');
// UK: "221B Baker Street, London NW1 6XE"
const UK = new RegExp(`(\\d{1,4}[a-zA-Z]?\\s+[\\p{L}' ]{2,40}?\\b(?:Street|St|Road|Rd|Lane|Ln|Avenue|Ave|Drive|Dr|Close|Way|Place|Square|Court|Terrace|Gardens|Crescent|Hill|Row|Parade|Mews|Walk|Grove)\\b\\.?[^\\n]{0,60}?)[,\\s]\\s*([A-Z]{1,2}\\d[A-Z\\d]?\\s?\\d[A-Z]{2})\\b`, 'gu');
// US: "123 Main St, Suite 4, Springfield, IL 62704"
const US = new RegExp(`(\\d{1,6}\\s+[\\p{L}0-9.' ]{2,40}?\\b(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Court|Ct|Place|Pl|Highway|Hwy|Parkway|Pkwy|Circle|Cir|Trail|Trl)\\b\\.?(?:,?\\s*(?:Suite|Ste|Unit|Apt|#)\\.?\\s*[\\w-]+)?),?\\s+([A-Z][\\p{L} .]{1,30}),\\s*([A-Z]{2})\\s+(\\d{5}(?:-\\d{4})?)\\b`, 'gu');

function addressFromNode(node: Record<string, unknown>): string | null {
  const parts = [str(node.streetAddress), [str(node.postalCode), str(node.addressLocality)].filter(Boolean).join(' '), str(node.addressRegion), str(node.addressCountry)];
  const joined = parts.filter((p) => p && p.length).join(', ');
  return str(node.streetAddress) || str(node.postalCode) ? joined : null;
}

export interface AddressInput { text: string; jsonLd: unknown[]; addressElements: Array<{ text: string; selector?: string }> }

/**
 * Addresses from (1) schema.org PostalAddress in JSON-LD, (2) <address> elements, (3) street+postcode
 * patterns in visible text for BE/NL/FR/DE/UK/US. `text` should keep line breaks (innerText).
 */
export function extractAddresses(input: AddressInput): FactMention[] {
  const out: FactMention[] = [];
  const seen = new Set<string>();
  const push = (raw: string, context: string, source: FactMention['source'], selector?: string) => {
    const cleanRaw = collapse(raw.replace(/\n+/g, ', ')).replace(/(,\s*){2,}/g, ', ').slice(0, 200);
    const normalized = normalizeAddress(cleanRaw);
    if (normalized.length < 8 || seen.has(normalized) || out.length >= 20) return;
    // Skip when an already-found address contains this one (pattern hit inside an <address> block).
    for (const s of seen) if (s.includes(normalized)) return;
    seen.add(normalized);
    out.push({ raw: cleanRaw, normalized, context: collapse(context).slice(0, 200), source, ...(selector ? { selector } : {}) });
  };

  for (const block of input.jsonLd) {
    walkJsonLd(block, (node) => {
      if (typesOf(node).includes('PostalAddress')) { const a = addressFromNode(node); if (a) push(a, a, 'jsonld'); }
      else if (typeof node.address === 'string' && node.address.trim().length >= 8 && /\d/.test(node.address)) push(node.address, node.address, 'jsonld');
      else if (node.address && typeof node.address === 'object' && !Array.isArray(node.address) && !typesOf(node.address as Record<string, unknown>).length) {
        const a = addressFromNode(node.address as Record<string, unknown>); if (a) push(a, a, 'jsonld');
      }
    });
  }

  const patternHits = (text: string): Array<{ raw: string; index: number }> => {
    const hits: Array<{ raw: string; index: number }> = [];
    for (const m of text.matchAll(STREET_FIRST)) {
      const street = m[1]; const sep = m[2];
      // Needs either an explicit separator between street and postcode, or a street-type word.
      if (!/[,\n·|•-]/.test(sep) && !new RegExp(STREET_WORD, 'i').test(street)) continue;
      if (/^(?:19|20)\d{2}$/.test(m[3]) && !new RegExp(STREET_WORD, 'i').test(street)) continue; // "... 12, 2024 Something" is usually a date
      hits.push({ raw: `${street}, ${m[3]} ${m[4]}`, index: m.index ?? 0 });
    }
    for (const m of text.matchAll(FR_STREET)) hits.push({ raw: `${m[1]}, ${m[2]} ${m[3]}`, index: m.index ?? 0 });
    for (const m of text.matchAll(UK)) hits.push({ raw: `${m[1].replace(/[,\s]+$/, '')}, ${m[2]}`, index: m.index ?? 0 });
    for (const m of text.matchAll(US)) hits.push({ raw: `${m[1]}, ${m[2]}, ${m[3]} ${m[4]}`, index: m.index ?? 0 });
    return hits;
  };

  for (const el of input.addressElements.slice(0, 10)) {
    const t = el.text.trim();
    if (t.length < 8 || t.length > 400) continue;
    const hits = patternHits(t);
    if (hits.length) for (const h of hits) push(h.raw, t, 'text', el.selector);
    else if (/\d/.test(t) && !/@/.test(t.replace(/\S+@\S+/g, '')) ) {
      // No recognised pattern: keep the postal-looking lines of the block (drop phone / e-mail / label lines).
      const lines = t.split(/\n+/).map((l) => l.trim()).filter((l) => l && !/@|^(tel|phone|fax|t|m|e|gsm|e-?mail|btw|vat|kvk)\b[\s.:]/i.test(l) && !/^[+\d][\d\s()./-]{7,}$/.test(l));
      if (lines.length && lines.some((l) => /\d/.test(l))) push(lines.slice(0, 4).join(', '), t, 'text', el.selector);
    }
  }
  const text = input.text.slice(0, 60_000);
  for (const h of patternHits(text)) push(h.raw, text.slice(Math.max(0, h.index - 30), h.index + h.raw.length + 40), 'text');
  return out;
}
