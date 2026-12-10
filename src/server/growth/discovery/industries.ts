/**
 * Industry taxonomy of the growth pipeline and its mapping to OpenStreetMap tags.
 *
 * Each industry has the OSM tag filters used to discover it (Overpass) and the ICP rank of docs/SALES_PLAYBOOK.md
 * section 1 (used by qualification's plan-fit component). Values are matched exactly; `null` means "any value".
 */

export interface IndustryDef {
  slug: string;
  label: string;
  /** OSM tag filters: [key, exact value | null for any value]. An element matches when ANY filter matches. */
  osm: ReadonlyArray<readonly [string, string | null]>;
  /** SALES_PLAYBOOK ICP rank: 1 agencies, 2 shops, 3 appointment services, 4 hospitality, 5 other/micro. */
  icpRank: 1 | 2 | 3 | 4 | 5;
  /** Typical way the website earns money, for the revenue-dependence prior. */
  revenue: 'booking' | 'checkout' | 'quote' | 'enquiry' | 'clients';
}

export const INDUSTRIES: ReadonlyArray<IndustryDef> = [
  { slug: 'dentist', label: 'Dental practice', osm: [['amenity', 'dentist'], ['healthcare', 'dentist']], icpRank: 3, revenue: 'booking' },
  { slug: 'doctor', label: 'Doctor / GP practice', osm: [['amenity', 'doctors'], ['healthcare', 'doctor']], icpRank: 3, revenue: 'booking' },
  { slug: 'clinic', label: 'Clinic', osm: [['amenity', 'clinic'], ['healthcare', 'clinic']], icpRank: 3, revenue: 'booking' },
  { slug: 'physiotherapist', label: 'Physiotherapist', osm: [['healthcare', 'physiotherapist']], icpRank: 3, revenue: 'booking' },
  { slug: 'veterinary', label: 'Veterinary practice', osm: [['amenity', 'veterinary']], icpRank: 3, revenue: 'booking' },
  { slug: 'lawyer', label: 'Law firm', osm: [['office', 'lawyer']], icpRank: 3, revenue: 'enquiry' },
  { slug: 'accountant', label: 'Accountant', osm: [['office', 'accountant']], icpRank: 3, revenue: 'enquiry' },
  { slug: 'estate_agent', label: 'Estate agent', osm: [['office', 'estate_agent'], ['shop', 'estate_agent']], icpRank: 3, revenue: 'enquiry' },
  { slug: 'restaurant', label: 'Restaurant', osm: [['amenity', 'restaurant']], icpRank: 4, revenue: 'booking' },
  { slug: 'cafe', label: 'Café', osm: [['amenity', 'cafe']], icpRank: 5, revenue: 'enquiry' },
  { slug: 'hotel', label: 'Hotel', osm: [['tourism', 'hotel']], icpRank: 4, revenue: 'booking' },
  { slug: 'guest_house', label: 'Guest house / B&B', osm: [['tourism', 'guest_house']], icpRank: 4, revenue: 'booking' },
  { slug: 'hairdresser', label: 'Hairdresser', osm: [['shop', 'hairdresser']], icpRank: 3, revenue: 'booking' },
  { slug: 'beauty', label: 'Beauty salon', osm: [['shop', 'beauty']], icpRank: 3, revenue: 'booking' },
  { slug: 'shop', label: 'Shop (any)', osm: [['shop', null]], icpRank: 2, revenue: 'checkout' },
  { slug: 'it_services', label: 'IT services', osm: [['office', 'it']], icpRank: 1, revenue: 'clients' },
  { slug: 'advertising_agency', label: 'Advertising / web agency', osm: [['office', 'advertising_agency']], icpRank: 1, revenue: 'clients' },
  { slug: 'company', label: 'Company office', osm: [['office', 'company']], icpRank: 5, revenue: 'enquiry' },
  { slug: 'craft', label: 'Craft / trades (any)', osm: [['craft', null]], icpRank: 3, revenue: 'quote' },
];

export const INDUSTRY_SLUGS: ReadonlyArray<string> = INDUSTRIES.map((i) => i.slug);
const BY_SLUG = new Map(INDUSTRIES.map((i) => [i.slug, i]));

export function industryDef(slug: string | null | undefined): IndustryDef | null {
  if (!slug) return null;
  return BY_SLUG.get(slug) ?? BY_SLUG.get(slug.split(':')[0]) ?? null;
}

/**
 * Industry of an OSM element from its tags. Specific industries win over the generic "shop"/"craft" buckets, which
 * keep the tag value (e.g. "shop:bakery", "craft:plumber") so nothing is lost.
 */
export function industryFromOsmTags(tags: Record<string, string>): string | null {
  for (const def of INDUSTRIES) {
    if (def.osm.some(([k, v]) => v !== null && tags[k] === v)) return def.slug;
  }
  if (tags.shop && /^[a-z0-9_;-]{1,40}$/.test(tags.shop)) return `shop:${tags.shop.split(';')[0]}`;
  if (tags.craft && /^[a-z0-9_;-]{1,40}$/.test(tags.craft)) return `craft:${tags.craft.split(';')[0]}`;
  if (tags.office && /^[a-z0-9_;-]{1,40}$/.test(tags.office)) return `office:${tags.office.split(';')[0]}`;
  return null;
}

/** The OSM tag key/value that made an element match (for the source record's `fields`). */
export function osmCategoryTag(tags: Record<string, string>): [string, string] | null {
  for (const k of ['amenity', 'healthcare', 'tourism', 'shop', 'office', 'craft']) if (tags[k]) return [k, tags[k]];
  return null;
}

/** Free-text industry (CSV, manual) to a slug: exact slug, label, or a few common synonyms. Unknown = kept as text. */
export function normalizeIndustry(raw: string | null | undefined): string | null {
  const v = String(raw ?? '').trim().toLowerCase();
  if (!v) return null;
  if (BY_SLUG.has(v)) return v;
  const syn: Record<string, string> = {
    dental: 'dentist', 'dental practice': 'dentist', tandarts: 'dentist', dentiste: 'dentist', zahnarzt: 'dentist',
    doctors: 'doctor', gp: 'doctor', huisarts: 'doctor', médecin: 'doctor', medecin: 'doctor',
    hotels: 'hotel', 'b&b': 'guest_house', 'bed and breakfast': 'guest_house', restaurants: 'restaurant', 'web agency': 'advertising_agency',
    'marketing agency': 'advertising_agency', 'digital agency': 'advertising_agency', agency: 'advertising_agency', it: 'it_services',
    'estate agent': 'estate_agent', 'real estate': 'estate_agent', immo: 'estate_agent', vastgoed: 'estate_agent', kapper: 'hairdresser', coiffeur: 'hairdresser',
    lawyers: 'lawyer', advocaat: 'lawyer', avocat: 'lawyer', accountancy: 'accountant', boekhouder: 'accountant', comptable: 'accountant',
  };
  if (syn[v]) return syn[v];
  const byLabel = INDUSTRIES.find((i) => i.label.toLowerCase() === v);
  if (byLabel) return byLabel.slug;
  return /^[a-z0-9 _:&/-]{1,60}$/.test(v) ? v.replace(/\s+/g, '_') : null;
}
