import { str, typesOf, walkJsonLd } from './jsonld';

/**
 * Copyright years as shown to visitors. For a range ("© 2015–2024") only the END year is returned,
 * because that is the year that tells whether the notice is stale.
 */
export function extractCopyrightYears(text: string): number[] {
  const years = new Set<number>();
  const re = /(?:©|\(c\)|&copy;|copyright)\s*(?:©|\(c\))?\s*(?:[\p{L}\s.,'&-]{0,40}?\s)?((?:19|20)\d{2})(?:\s*[-–—/]\s*((?:19|20)?\d{2,4}))?/giu;
  for (const m of text.matchAll(re)) {
    let year = Number(m[1]);
    if (m[2]) { const end = Number(m[2].length === 2 ? `${m[1].slice(0, 2)}${m[2]}` : m[2]); if (end >= year && end <= 2100) year = end; }
    if (year >= 1990 && year <= 2100) years.add(year);
  }
  // "2019 © Business" (year before the sign)
  for (const m of text.matchAll(/((?:19|20)\d{2})\s*(?:©|\(c\))/gi)) { const y = Number(m[1]); if (y >= 1990 && y <= 2100) years.add(y); }
  return [...years].sort((a, b) => a - b);
}

const SOCIAL_HOST = /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|twitter\.com|x\.com|linkedin\.com|youtube\.com|youtu\.be|tiktok\.com|pinterest\.[a-z.]+|wa\.me|threads\.net|bsky\.app|snapchat\.com|vimeo\.com)$/i;
const SHARE_PATH = /\/(sharer(\.php)?|share|intent\/(tweet|post)|shareArticle|pin\/create|dialog\/|plugins\/|tr$|embed\/|watch$)/i;

/** Profile links on social networks (share/intents/embeds excluded), de-duplicated. */
export function extractSocialLinks(hrefs: string[]): string[] {
  const out = new Set<string>();
  for (const href of hrefs) {
    let u: URL;
    try { u = new URL(href); } catch { continue; }
    if (!/^https?:$/.test(u.protocol) || !SOCIAL_HOST.test(u.hostname)) continue;
    if (SHARE_PATH.test(u.pathname) || u.pathname === '/' || u.pathname === '') continue;
    u.hash = ''; u.search = /youtube\.com$/i.test(u.hostname) ? u.search : '';
    out.add(u.href.replace(/\/$/, ''));
    if (out.size >= 20) break;
  }
  return [...out];
}

const BUSINESS_TYPE = /Organization|Business|Corporation|Restaurant|Store|Shop|Salon|Dentist|Physician|Clinic|Hotel|Bakery|Cafe|Bar|Gym|Club|Agency|Service|Plumber|Electrician|Contractor|Place|Brand|NGO|Company/;

export function extractBusinessNames(input: { ogSiteName: string | null; jsonLd: unknown[] }): string[] {
  const names = new Set<string>();
  const add = (n: string | null) => { const v = n?.replace(/\s+/g, ' ').trim(); if (v && v.length >= 2 && v.length <= 120) names.add(v); };
  add(input.ogSiteName);
  for (const block of input.jsonLd) {
    walkJsonLd(block, (node) => {
      const types = typesOf(node);
      if (types.some((t) => BUSINESS_TYPE.test(t)) || (types.length && (node.telephone || node.address) && !types.includes('PostalAddress') && !types.includes('Person'))) {
        add(str(node.name)); add(str(node.legalName));
      }
    });
  }
  return [...names].slice(0, 10);
}
