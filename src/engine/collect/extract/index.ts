import type { ExtractedFacts } from '../../types';
import { extractAddresses } from './addresses';
import { extractEmails } from './emails';
import { extractOpeningHoursFromJsonLd, extractOpeningHoursFromText } from './hours';
import { extractBusinessNames, extractCopyrightYears, extractSocialLinks } from './misc';
import { countryCallingCode, extractPhones } from './phones';
import { extractPrices, extractPricesFromText, type PriceBlock } from './prices';
import { toLines } from './util';

export * from './addresses';
export * from './emails';
export * from './errors';
export * from './hours';
export * from './jsonld';
export * from './misc';
export * from './phones';
export * from './prices';
export * from './util';

/** DOM-serialised input for fact extraction: plain strings and arrays only, so this stays unit-testable. */
export interface FactsInput {
  /** Visible text with line breaks preserved (innerText). */
  text: string;
  hostname: string | null;
  lang: string | null;
  links: Array<{ href: string; rawHref: string | null; text: string; selector?: string }>;
  jsonLd: unknown[];
  ogSiteName: string | null;
  addressElements: Array<{ text: string; selector?: string }>;
  /** When omitted, prices are extracted line-by-line from text. */
  priceBlocks?: PriceBlock[];
  /** Site-level calling-code hint (e.g. learned on the start page), used when TLD and lang say nothing. */
  callingCodeHint?: string | null;
}

export function extractFacts(input: FactsInput): ExtractedFacts {
  const lines = toLines(input.text);
  const raw = (l: { href: string; rawHref: string | null }) => (l.rawHref ?? l.href).trim();
  const telLinks = input.links.filter((l) => /^tel:/i.test(raw(l))).map((l) => ({ href: raw(l), text: l.text, selector: l.selector }));
  const mailtoLinks = input.links.filter((l) => /^mailto:/i.test(raw(l))).map((l) => ({ href: raw(l), text: l.text, selector: l.selector }));
  const lineText = lines.join('\n');
  return {
    phones: extractPhones({ text: lineText, telLinks, callingCode: countryCallingCode(input.hostname, input.lang) ?? input.callingCodeHint ?? null }),
    emails: extractEmails({ text: lineText, mailtoLinks }),
    addresses: extractAddresses({ text: lineText, jsonLd: input.jsonLd, addressElements: input.addressElements }),
    openingHours: [...extractOpeningHoursFromJsonLd(input.jsonLd), ...extractOpeningHoursFromText(lines)],
    prices: input.priceBlocks && input.priceBlocks.length ? extractPrices(input.priceBlocks) : extractPricesFromText(lines),
    copyrightYears: extractCopyrightYears(lineText),
    socialLinks: extractSocialLinks(input.links.map((l) => l.href)),
    businessNames: extractBusinessNames({ ogSiteName: input.ogSiteName, jsonLd: input.jsonLd }),
  };
}
