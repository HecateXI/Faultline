/**
 * Normalisation of discovered business records: website, dedupe keys, country (ISO 3166-1 alpha-2), language and
 * time zone. Pure functions, no I/O.
 */
import { normalizeTargetUrl, isFixtureAllowed } from '@/engine/safety/url';
import { recipientTimezone } from '../settings';
import { registrableDomain } from '../suppression';
import { fold } from '../contacts/classify';

export interface NormalizedWebsite {
  /** Normalised start URL as the scanner will open it (normalizeTargetUrl). */
  url: string;
  /** Dedupe key: host in lower case, without "www." and without a default port ("example.be", "127.0.0.1:4161"). */
  hostname: string;
  /** eTLD+1 (tldts) for domain-level suppression and touch limits. */
  registrableDomain: string | null;
}

/**
 * A website as the pipeline stores it, or null when it cannot be scanned (not http(s), private address, bad port).
 * Every URL goes through normalizeTargetUrl, the scanner's own guard.
 */
export function normalizeWebsite(raw: string | null | undefined): NormalizedWebsite | null {
  const v = String(raw ?? '').trim();
  if (!v || v.length > 2048) return null;
  const n = normalizeTargetUrl(v);
  if (!n.ok) return null;
  const u = new URL(n.url);
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  const bare = host.startsWith('www.') ? host.slice(4) : host;
  const hostname = u.port ? `${bare}:${u.port}` : bare;
  // Only the site root is kept: discovery sources often link a deep page; the scanner starts at the home page.
  const url = `${u.protocol}//${u.host}/`;
  return { url, hostname, registrableDomain: registrableDomain(bare) };
}

/** True for loopback fixture websites (development/test only: SCANNER_ALLOW_LOCAL_FIXTURES and ports 4100-4199). */
export function isFixtureHost(hostname: string | null | undefined): boolean {
  if (!hostname) return false;
  const [h, p] = hostname.split(':');
  return isFixtureAllowed(h, p ? Number(p) : null);
}

const LEGAL_FORM_TOKENS = new Set([
  'bv', 'bvba', 'nv', 'vof', 'commv', 'cv', 'cvba', 'vzw', 'ivzw', 'srl', 'sprl', 'sa', 'sc', 'scrl', 'snc', 'scomm', 'asbl', 'aisbl',
  'ltd', 'limited', 'plc', 'llp', 'llc', 'inc', 'corp', 'co', 'gmbh', 'ag', 'ug', 'kg', 'ohg', 'ek', 'sarl', 'sas', 'sasu', 'eurl',
  'sl', 'spa', 'se', 'dac', 'clg', 'uc', 'pc', 'stichting', 'vereniging', 'eenmanszaak',
]);

/** Business name reduced for fuzzy comparison: folded, punctuation and legal-form tokens removed. */
export function nameKey(name: string): string {
  return fold(name).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((t) => t && !LEGAL_FORM_TOKENS.has(t)).join(' ').trim();
}

/**
 * "name|place|country" for duplicate detection of records without a common website (name + city, or name + postal
 * code). Null when there is no place: a name alone is never enough to merge two businesses.
 */
export function dedupeKey(input: { name: string; city?: string | null; postalCode?: string | null; country?: string | null }): string | null {
  const n = nameKey(input.name);
  const place = input.city ? fold(input.city).replace(/[^a-z0-9]+/g, ' ').trim() : String(input.postalCode ?? '').replace(/\s+/g, '').toLowerCase();
  if (!n || !place) return null;
  return `${n}|${place}|${(input.country ?? '').toUpperCase()}`.slice(0, 300);
}

const COUNTRY_NAMES: Record<string, string> = {
  belgium: 'BE', belgie: 'BE', belgique: 'BE', belgien: 'BE', bel: 'BE',
  netherlands: 'NL', nederland: 'NL', 'the netherlands': 'NL', 'pays-bas': 'NL', niederlande: 'NL', holland: 'NL', nld: 'NL',
  luxembourg: 'LU', luxemburg: 'LU', lux: 'LU', france: 'FR', frankrijk: 'FR', frankreich: 'FR', fra: 'FR',
  germany: 'DE', deutschland: 'DE', duitsland: 'DE', allemagne: 'DE', deu: 'DE', ireland: 'IE', ierland: 'IE', irl: 'IE',
  spain: 'ES', espana: 'ES', spanje: 'ES', espagne: 'ES', esp: 'ES', italy: 'IT', italia: 'IT', italie: 'IT', ita: 'IT',
  'united kingdom': 'GB', uk: 'GB', 'great britain': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', gbr: 'GB',
  'united states': 'US', usa: 'US', 'united states of america': 'US', canada: 'CA', can: 'CA', australia: 'AU', aus: 'AU',
  'new zealand': 'NZ', nzl: 'NZ', switzerland: 'CH', schweiz: 'CH', suisse: 'CH', zwitserland: 'CH', che: 'CH',
  austria: 'AT', osterreich: 'AT', oostenrijk: 'AT', portugal: 'PT', denmark: 'DK', sweden: 'SE', finland: 'FI', poland: 'PL',
  'czech republic': 'CZ', czechia: 'CZ', greece: 'GR', liechtenstein: 'LI', norway: 'NO',
};
const ISO2 = /^[A-Z]{2}$/;
const KNOWN_ISO2 = new Set(['BE', 'NL', 'LU', 'FR', 'DE', 'IE', 'ES', 'IT', 'GB', 'US', 'CA', 'AU', 'NZ', 'CH', 'AT', 'PT', 'DK', 'SE', 'FI', 'PL', 'CZ', 'GR', 'LI', 'NO', 'BG', 'HR', 'CY', 'EE', 'HU', 'LV', 'LT', 'MT', 'RO', 'SK', 'SI', 'IS', 'JP', 'CN', 'IN', 'BR', 'MX', 'ZA']);

/** ISO 3166-1 alpha-2 country code from a code, an ISO alpha-3 code or a common name; null when unknown. "UK" -> "GB". */
export function normalizeCountry(raw: string | null | undefined): string | null {
  const v = String(raw ?? '').trim();
  if (!v) return null;
  const up = v.toUpperCase();
  if (up === 'UK') return 'GB';
  if (ISO2.test(up)) return KNOWN_ISO2.has(up) ? up : up; // any syntactically valid code is accepted as given
  return COUNTRY_NAMES[fold(v).replace(/\s+/g, ' ')] ?? null;
}

/**
 * Likely language of a business's public communication, from country and postal code. Belgium by postal code:
 * 1000-1299 Brussels (fr, bilingual), 1300-1499 Walloon Brabant (fr), 1500-3999 Flanders (nl), 4000-7999 Wallonia (fr)
 * except 4700-4799 (German-speaking Community: de), 8000-9999 Flanders (nl). Null when it cannot be told; the lead
 * scan's page language replaces it.
 */
export function languageFor(country: string | null | undefined, postalCode?: string | null): string | null {
  const c = (country ?? '').toUpperCase();
  if (c === 'BE') {
    const pc = Number.parseInt(String(postalCode ?? '').replace(/\D/g, '').slice(0, 4), 10);
    if (!Number.isFinite(pc) || pc < 1000 || pc > 9999) return null;
    if (pc >= 4700 && pc <= 4799) return 'de';
    if (pc < 1300) return 'fr';
    if (pc < 1500) return 'fr';
    if (pc < 4000) return 'nl';
    if (pc < 8000) return 'fr';
    return 'nl';
  }
  const map: Record<string, string> = { NL: 'nl', FR: 'fr', LU: 'fr', DE: 'de', AT: 'de', IE: 'en', GB: 'en', US: 'en', CA: 'en', AU: 'en', NZ: 'en', ES: 'es', IT: 'it' };
  return map[c] ?? null;
}

/** The IANA time zone used for a business (recipient-local send windows): from the registered-seat country. */
export function businessTimezone(country: string | null | undefined): string {
  return recipientTimezone(country);
}

/** Clip and collapse untrusted free text from a source before it is stored. */
export function cleanText(v: unknown, max: number): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
}
