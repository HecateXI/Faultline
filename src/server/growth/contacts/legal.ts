/**
 * Legal facts about a business from its OWN website (the lead scan's stored page facts): legal form, registered-seat
 * country, registration / VAT number, with evidence (page URL + short excerpt). Pure functions, no I/O.
 *
 * COMPLIANCE_MATRIX 2.3 / 3.1: the country is the registered seat taken from a registry or the site's legal notice,
 * never the top-level domain; the legal form needs evidence. Confidence below the rules' threshold (0.9) makes the
 * recipient type 'unknown_entity' (review_only). A registry lookup (KBO/BCE, Companies House ...) would be stronger
 * evidence; no registry adapter is configured yet, so the site's own legal notice is the best available source.
 *
 * Website text is untrusted: it is only matched against fixed patterns here, never interpreted.
 */
import type { EntityType } from '../types';
import { jurisdictionFor } from '../compliance/rules';
import { registrableDomain } from '../suppression';

export interface LegalPage { url: string; text: string; jsonLd: unknown[] }
export interface LegalEvidence { source: 'legal_notice' | 'structured_data' | 'vat_number'; url: string; excerpt: string; capturedAt: string }
export interface LegalFacts {
  /** Canonical form as in the rules' legalPersonForms where the jurisdiction lists them (e.g. "SRL/BV"), else the token. */
  legalForm: string | null;
  entityType: EntityType;
  /** 0..1; >= 0.9 only with a registration/VAT number or structured legal data next to the form. */
  entityConfidence: number;
  registryId: string | null;
  /** Registered-seat country from a VAT/enterprise number or structured legal data (never from the TLD). */
  seatCountry: string | null;
  legalFormEvidence: LegalEvidence | null;
  countryEvidence: LegalEvidence | null;
  /** registrable domain declared by the site's Organization structured data (used only for loopback test sites). */
  declaredDomain: string | null;
  reasons: string[];
}

type FormKind = 'legal_person' | 'no_legal_personality' | 'natural_person' | 'public_body';
interface FormDef { re: RegExp; canonical: Record<string, string> & { default: string }; kind: FormKind; countries: string[] }

/** Legal forms we can recognise in a legal notice. `canonical` maps a jurisdiction to the rules' spelling. */
const FORMS: ReadonlyArray<FormDef> = [
  { re: /\b(?:BV|BVBA|SRL|SPRL)\b/, canonical: { default: 'BV', BE: 'SRL/BV', NL: 'BV' }, kind: 'legal_person', countries: ['BE', 'NL'] },
  { re: /\b(?:NV)\b/, canonical: { default: 'NV', BE: 'SA/NV', NL: 'NV' }, kind: 'legal_person', countries: ['BE', 'NL'] },
  { re: /\bS\.?A\.?(?=\s|,|$)/, canonical: { default: 'SA', BE: 'SA/NV', FR: 'SA', LU: 'SA', CH: 'SA', ES: 'SA' }, kind: 'legal_person', countries: ['BE', 'FR', 'LU', 'CH', 'ES'] },
  { re: /\b(?:CVBA|SCRL|CV|SC)\b/, canonical: { default: 'CV', BE: 'SC/CV' }, kind: 'legal_person', countries: ['BE'] },
  { re: /\b(?:IVZW|AISBL)\b/, canonical: { default: 'AISBL/IVZW', BE: 'AISBL/IVZW' }, kind: 'legal_person', countries: ['BE'] },
  { re: /\b(?:VZW|ASBL)\b/, canonical: { default: 'ASBL/VZW', BE: 'ASBL/VZW' }, kind: 'legal_person', countries: ['BE'] },
  { re: /\b(?:Stichting|Fondation)\b/, canonical: { default: 'Fondation/Stichting', BE: 'Fondation/Stichting', NL: 'Stichting' }, kind: 'legal_person', countries: ['BE', 'NL'] },
  { re: /\b(?:VOF|SNC)\b/, canonical: { default: 'VOF', BE: 'SNC/VOF', NL: 'VOF', FR: 'SNC' }, kind: 'no_legal_personality', countries: ['BE', 'NL', 'FR'] },
  { re: /\b(?:CommV|SComm)\b/, canonical: { default: 'CommV', BE: 'SComm/CommV' }, kind: 'no_legal_personality', countries: ['BE'] },
  { re: /\b(?:eenmanszaak|onderneming natuurlijk persoon|entreprise individuelle|entreprise personne physique|personne physique|auto-?entrepreneur|micro-?entrepreneur|Einzelunternehmen|Einzelunternehmer|sole trader|sole proprietor(?:ship)?|ditta individuale|aut[oó]nomo)\b/i, canonical: { default: 'natural person' }, kind: 'natural_person', countries: [] },
  { re: /\b(?:maatschap|soci[ée]t[ée] simple|GbR)\b/, canonical: { default: 'partnership without legal personality' }, kind: 'no_legal_personality', countries: ['BE', 'NL', 'DE'] },
  { re: /\b(?:Ltd\.?|Limited)(?=\s|,|$|\.)/, canonical: { default: 'Ltd', UK: 'Ltd', IE: 'LTD' }, kind: 'legal_person', countries: ['GB', 'IE'] },
  { re: /\b(?:plc|PLC)\b/, canonical: { default: 'plc', UK: 'plc', IE: 'PLC' }, kind: 'legal_person', countries: ['GB', 'IE'] },
  { re: /\bLLP\b/, canonical: { default: 'LLP', UK: 'LLP', US: 'LLP' }, kind: 'legal_person', countries: ['GB', 'US'] },
  { re: /\b(?:DAC|CLG)\b/, canonical: { default: 'DAC', IE: 'DAC' }, kind: 'legal_person', countries: ['IE'] },
  { re: /\b(?:Inc\.?|Incorporated)(?=\s|,|$|\.)/, canonical: { default: 'Inc.', US: 'Inc.' }, kind: 'legal_person', countries: ['US', 'CA'] },
  { re: /\b(?:Corp\.?|Corporation)(?=\s|,|$|\.)/, canonical: { default: 'Corp.', US: 'Corp.' }, kind: 'legal_person', countries: ['US', 'CA'] },
  { re: /\bLLC\b/, canonical: { default: 'LLC', US: 'LLC' }, kind: 'legal_person', countries: ['US'] },
  { re: /\b(?:SAS|SASU|SARL|EURL|SCI)\b/, canonical: { default: 'SAS/SARL' }, kind: 'legal_person', countries: ['FR', 'LU'] },
  { re: /\b(?:GmbH|AG|UG|eG|e\.V\.)(?=\s|,|$|\.)/, canonical: { default: 'GmbH/AG' }, kind: 'legal_person', countries: ['DE', 'AT', 'CH'] },
  { re: /\b(?:KG|OHG)\b/, canonical: { default: 'KG/OHG' }, kind: 'no_legal_personality', countries: ['DE', 'AT'] },
  { re: /\bS\.?L\.?(?=\s|,|$)/, canonical: { default: 'SL' }, kind: 'legal_person', countries: ['ES'] },
  { re: /\bS\.?r\.?l\.?(?=\s|,|$)|\bS\.?p\.?A\.?(?=\s|,|$)/, canonical: { default: 'SRL/SPA' }, kind: 'legal_person', countries: ['IT'] },
  { re: /\bPty\.? Ltd\.?|\bLimited\b/, canonical: { default: 'Pty Ltd' }, kind: 'legal_person', countries: ['AU', 'NZ'] },
];

/** VAT numbers with their country prefix (EU VIES formats + GB), and national enterprise/company numbers. */
const VAT_RE = /\b(BE|NL|FR|DE|LU|IE|AT|ES|IT|GB|PT|DK|SE|FI|PL|CZ)\s?[-.]?\s?((?:[0-9A-Z][\s.]?){7,13}[0-9A-Z])\b/;
const NATIONAL_IDS: ReadonlyArray<{ country: string; re: RegExp }> = [
  { country: 'BE', re: /\b(?:ondernemingsnummer|KBO|BCE|num[ée]ro d['’]entreprise|n° d['’]entreprise|Unternehmensnummer)[\s:.-]*((?:BE\s?)?0?[0-9]{3}[\s.]?[0-9]{3}[\s.]?[0-9]{3})\b/i },
  { country: 'NL', re: /\b(?:KvK|Kamer van Koophandel)(?:[\s-]*(?:nummer|nr\.?))?[\s:.-]*([0-9]{8})\b/i },
  { country: 'FR', re: /\b(?:SIREN|SIRET|RCS [A-Za-z]+)[\s:.-]*([0-9]{3}\s?[0-9]{3}\s?[0-9]{3}(?:\s?[0-9]{5})?)\b/ },
  { country: 'DE', re: /\b(?:HRB|HRA)\s?([0-9]{3,7})\b/ },
  { country: 'GB', re: /\b(?:company (?:number|no\.?|registration number)|registered in (?:england|scotland|wales)[^0-9]{0,40})[\s:.-]*([0-9A-Z]{8})\b/i },
  { country: 'IE', re: /\b(?:CRO|company registration)(?:[\s-]*(?:number|no\.?))?[\s:.-]*([0-9]{5,6})\b/i },
];

const clip = (text: string, index: number, len: number) => text.slice(Math.max(0, index - 80), index + len + 80).replace(/\s+/g, ' ').trim().slice(0, 240);

interface JsonLdOrg { legalName?: string; name?: string; vatID?: string; taxID?: string; url?: string; addressCountry?: string }
function orgsFromJsonLd(blocks: unknown[]): JsonLdOrg[] {
  const out: JsonLdOrg[] = [];
  const visit = (n: unknown, depth: number) => {
    if (!n || typeof n !== 'object' || depth > 4) return;
    if (Array.isArray(n)) { n.slice(0, 20).forEach((x) => visit(x, depth + 1)); return; }
    const o = n as Record<string, unknown>;
    if (Array.isArray(o['@graph'])) visit(o['@graph'], depth + 1);
    const type = ([] as unknown[]).concat(o['@type'] ?? []).map(String);
    if (type.some((t) => /Organization|LocalBusiness|Dentist|MedicalBusiness|Hotel|Restaurant|Store|Corporation|ProfessionalService|LodgingBusiness|FoodEstablishment/i.test(t))) {
      const addr = o.address as Record<string, unknown> | undefined;
      const country = addr && typeof addr === 'object' ? (typeof addr.addressCountry === 'string' ? addr.addressCountry : (addr.addressCountry as Record<string, unknown> | undefined)?.name) : undefined;
      const s = (v: unknown) => (typeof v === 'string' ? v.slice(0, 300) : undefined);
      out.push({ legalName: s(o.legalName), name: s(o.name), vatID: s(o.vatID), taxID: s(o.taxID), url: s(o.url), addressCountry: s(country) });
    }
  };
  visit(blocks, 0);
  return out;
}

function vatCountry(v: string): { country: string; id: string } | null {
  const m = VAT_RE.exec(v.toUpperCase());
  if (!m) return null;
  const digits = m[2].replace(/[\s.]/g, '');
  if (m[1] === 'BE' && !/^[01]?[0-9]{9}$/.test(digits)) return null;
  return { country: m[1], id: `${m[1]}${digits}` };
}

function canonicalFor(def: FormDef, country: string | null): string {
  const code = country ? jurisdictionFor(country).code : null;
  return (code && def.canonical[code]) || def.canonical.default;
}

function entityTypeFor(def: FormDef, canonical: string, country: string | null): { type: EntityType; reviewOnlyForm: boolean } {
  if (def.kind === 'natural_person') return { type: 'sole_trader', reviewOnlyForm: false };
  if (def.kind === 'no_legal_personality') {
    // BE SNC/VOF and SComm/CommV are listed as review_only in the rules (legal personality unclear: lawyer Q2).
    const forms = country ? jurisdictionFor(country).legalPersonForms : undefined;
    if (forms?.reviewOnly?.includes(canonical)) return { type: 'legal_person', reviewOnlyForm: true };
    return { type: 'partnership_no_lp', reviewOnlyForm: false };
  }
  return { type: def.kind === 'public_body' ? 'public_body' : 'legal_person', reviewOnlyForm: false };
}

/**
 * Find the legal form, registration number and registered-seat country on the business's own pages.
 * `countryHint` (from the discovery source) only disambiguates form spellings; it is never used as the seat.
 */
export function extractLegalFacts(pages: LegalPage[], opts: { businessName: string; countryHint: string | null; capturedAt: Date }): LegalFacts {
  const capturedAt = opts.capturedAt.toISOString();
  const reasons: string[] = [];
  let seat: { country: string; ev: LegalEvidence; id: string | null } | null = null;
  let form: { def: FormDef; ev: LegalEvidence; strength: number } | null = null;
  let declaredDomain: string | null = null;

  // 1. Structured legal data published by the business (Organization.legalName / vatID / address).
  for (const p of pages) {
    for (const org of orgsFromJsonLd(p.jsonLd)) {
      if (!declaredDomain && org.url) { try { declaredDomain = registrableDomain(new URL(org.url).hostname); } catch { /* ignore */ } }
      const vat = vatCountry(org.vatID ?? org.taxID ?? '');
      if (vat && !seat) seat = { country: vat.country, id: vat.id, ev: { source: 'structured_data', url: p.url, excerpt: `vatID ${vat.id}`, capturedAt } };
      if (org.legalName && !form) {
        const def = FORMS.find((f) => f.re.test(org.legalName!));
        if (def) form = { def, strength: vat || org.addressCountry ? 0.95 : 0.9, ev: { source: 'structured_data', url: p.url, excerpt: `legalName "${org.legalName.slice(0, 120)}"`, capturedAt } };
      }
      if (!seat && org.legalName && org.addressCountry && /^[A-Za-z]{2}$/.test(org.addressCountry)) {
        seat = { country: org.addressCountry.toUpperCase() === 'UK' ? 'GB' : org.addressCountry.toUpperCase(), id: null, ev: { source: 'structured_data', url: p.url, excerpt: `legalName with addressCountry ${org.addressCountry}`, capturedAt } };
      }
    }
  }

  // 2. Legal notice text: a VAT / enterprise number, and a legal form next to the business name or that number.
  const nameRe = opts.businessName.trim() ? new RegExp(opts.businessName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').split(/\s+/).slice(0, 4).join('\\s+'), 'i') : null;
  for (const p of pages) {
    const text = p.text ?? '';
    if (!text) continue;
    let idHere: { country: string; id: string; index: number } | null = null;
    const vm = VAT_RE.exec(text);
    const vat = vm ? vatCountry(vm[0]) : null;
    if (vm && vat) idHere = { ...vat, index: vm.index };
    if (!idHere) {
      for (const n of NATIONAL_IDS) {
        const m = n.re.exec(text);
        if (m) { idHere = { country: n.country, id: m[1].replace(/\s+/g, ''), index: m.index }; break; }
      }
    }
    if (idHere && (!seat || seat.ev.source !== 'structured_data')) {
      seat = seat ?? { country: idHere.country, id: idHere.id, ev: { source: vat ? 'vat_number' : 'legal_notice', url: p.url, excerpt: clip(text, idHere.index, 30), capturedAt } };
    }
    if (!form || form.strength < 0.9) {
      for (const def of FORMS) {
        const m = def.re.exec(text);
        if (!m) continue;
        const near = (i: number) => Math.abs(m.index - i) < 160;
        const nameHit = nameRe ? nameRe.exec(text) : null;
        const byName = !!nameHit && near(nameHit.index);
        const byNumber = !!idHere && near(idHere.index);
        const strength = byNumber && (byName || def.kind === 'natural_person') ? 0.92 : byNumber ? 0.9 : byName ? 0.8 : 0.7;
        if (!form || strength > form.strength) form = { def, strength, ev: { source: 'legal_notice', url: p.url, excerpt: clip(text, m.index, m[0].length), capturedAt } };
        break;
      }
    }
  }

  const country = seat?.country ?? null;
  let legalForm: string | null = null;
  let entityType: EntityType = 'unknown';
  let entityConfidence = 0;
  if (form) {
    const ctry = country ?? opts.countryHint ?? (form.def.countries.length === 1 ? form.def.countries[0] : null);
    legalForm = canonicalFor(form.def, ctry);
    const t = entityTypeFor(form.def, legalForm, ctry);
    entityType = t.type;
    entityConfidence = form.strength;
    reasons.push(`legal form "${legalForm}" found (${form.ev.source}, confidence ${form.strength.toFixed(2)})${t.reviewOnlyForm ? '; the rules list this form as review only' : ''}`);
    // A form that does not exist in the seat country is a contradiction: keep it, but below the threshold.
    if (country && form.def.countries.length && !form.def.countries.includes(country)) {
      entityConfidence = Math.min(entityConfidence, 0.6);
      reasons.push(`legal form "${legalForm}" is not a ${country} form: confidence lowered`);
    }
  } else reasons.push('no legal form found on the scanned pages');
  if (seat) reasons.push(`registered seat ${seat.country} from ${seat.ev.source.replace('_', ' ')}${seat.id ? ` (${seat.id})` : ''}`);
  else reasons.push('no VAT/enterprise number or structured legal data found: registered seat unknown');

  return {
    legalForm, entityType, entityConfidence: Math.round(entityConfidence * 1000) / 1000, registryId: seat?.id ?? null, seatCountry: country,
    legalFormEvidence: form?.ev ?? null, countryEvidence: seat?.ev ?? null, declaredDomain, reasons,
  };
}

/** Evidence `source` values that establish a registered seat (COMPLIANCE_MATRIX 2.3). */
export const SEAT_EVIDENCE_SOURCES: ReadonlySet<string> = new Set(['legal_notice', 'vat_number', 'structured_data', 'registry', 'manual_registry']);
