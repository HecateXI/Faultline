import type { PriceMention } from '../../types';
import { collapse } from './util';

const SYMBOL: Record<string, string> = { '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR', $: 'USD', usd: 'USD', us$: 'USD', '£': 'GBP', gbp: 'GBP' };
const NUM = '\\d{1,3}(?:[.,\\s\\u00a0\\u202f]\\d{3})*(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?';
// symbol before: "€ 12,50", "$1,250.00", "EUR 45", "€12,-"   |   symbol after: "12,50 €", "45 euro", "9.99 EUR"
const PRICE = new RegExp(`(?<![\\w€$£])(€|\\$|£|EUR|USD|GBP|US\\$)\\s?(${NUM})(?:[.,]-{1,2})?(?![\\d%])|(?<![\\w.,€$£])(${NUM})(?:[.,]-{1,2})?\\s?(€|\\$|£|EUR|USD|GBP|euros?)(?![\\w])`, 'gi');

/** "1.250,00" -> 1250, "1,250.00" -> 1250, "12,5" -> 12.5, "1.250" -> 1250, "12.50" -> 12.5 */
export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[\s  ]/g, '').replace(/[.,]-+$/, '');
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (lastSep >= 0) {
    const decimals = s.length - lastSep - 1;
    if (decimals === 3 && /^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, ''); // thousands only
    else s = `${s.slice(0, lastSep).replace(/[.,]/g, '')}.${s.slice(lastSep + 1)}`;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface PriceBlock {
  /** Text of the smallest row-like container holding the price (table row, list item, card), <= ~200 chars. */
  text: string;
  /** Nearest preceding heading, if any. */
  heading: string | null;
  /** Explicit item name for the block, e.g. the row header of a price table row. */
  label?: string;
}

function findPrices(text: string): Array<{ raw: string; amount: number; currency: string; index: number }> {
  const hits: Array<{ raw: string; amount: number; currency: string; index: number }> = [];
  for (const m of text.matchAll(PRICE)) {
    const symbol = (m[1] ?? m[4] ?? '').toLowerCase();
    const amount = parseAmount(m[2] ?? m[3] ?? '');
    const currency = SYMBOL[symbol];
    if (amount === null || !currency || amount > 10_000_000) continue;
    hits.push({ raw: collapse(m[0]), amount, currency, index: m.index ?? 0 });
  }
  return hits;
}

function labelFrom(text: string, heading: string | null): string {
  const stripped = collapse(text.replace(PRICE, ' ').replace(/(?<!\p{L})(?:from|vanaf|v\.a\.|à partir de|dès|ab|per|p\.p\.?|incl\.?|excl\.?|btw|vat|tva|mwst)(?!\p{L})\.?/giu, ' ').replace(/[\s:·•|–—\-.,/]+$/g, '').replace(/^[\s:·•|–—\-.,/]+/g, '')).replace(/[.·]{3,}/g, ' ').trim();
  if (stripped.length >= 2) return stripped.slice(0, 80);
  return (heading ?? '').slice(0, 80);
}

/** Prices from DOM-serialised blocks (preferred: label = the row / list item / card text around the price). */
export function extractPrices(blocks: PriceBlock[]): PriceMention[] {
  const out: PriceMention[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    const text = collapse(block.text);
    if (!text || text.length > 400) continue;
    const hits = findPrices(text);
    if (!hits.length) continue;
    const rowLabel = (block.label && collapse(block.label).slice(0, 80)) || labelFrom(text, block.heading);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      // Several prices in one row ("Small €5 Large €8"): label each with the text between it and the previous
      // price; a price with no text of its own ("Wash & cut | €30 | €25") takes the row's label.
      let label = rowLabel;
      if (hits.length > 1 && !block.label) {
        const prevEnd = i === 0 ? 0 : hits[i - 1].index + hits[i - 1].raw.length;
        label = labelFrom(text.slice(prevEnd, h.index), null) || rowLabel;
      }
      if (!label) label = block.heading ?? '';
      const key = `${label.toLowerCase()}|${h.amount}|${h.currency}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ raw: h.raw, amount: h.amount, currency: h.currency, label, context: text.slice(0, 200) });
      if (out.length >= 150) return out;
    }
  }
  return out;
}

/** Fallback when no DOM blocks are available: one block per line, heading = nearest preceding short line without a price. */
export function extractPricesFromText(lines: string[]): PriceMention[] {
  const blocks: PriceBlock[] = [];
  let heading: string | null = null;
  for (const line of lines) {
    if (findPrices(line).length) blocks.push({ text: line, heading });
    else if (line.length <= 80) heading = line;
  }
  return extractPrices(blocks);
}
